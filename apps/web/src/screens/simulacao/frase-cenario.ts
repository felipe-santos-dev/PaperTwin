import {
  scenarioInput,
  scenarioOutput,
  SCENARIO_OUTPUTS,
  type OutputAnalysis,
  type ScenarioMove,
  type ScenarioResult,
} from '@mp1/shared/simulation/scenario';

import { num } from '../../ui/format';
import { relogio } from './cenario';

/**
 * A leitura em palavras do que o cenário calculou.
 *
 * Ela fica fora do componente porque é a parte que um teste consegue cobrar
 * sem montar nada, e porque diz a **mesma coisa** que o mapa ao lado: se as
 * duas discordarem, uma das duas está errada, e é melhor descobrir num teste
 * do que num turno.
 *
 * ## O que a frase escolhe contar
 *
 * Duas saídas, não todas. O cenário alcança doze, e uma frase com doze números
 * não é uma frase — é a tabela que já está logo abaixo, escrita pior. As duas
 * escolhidas são as de maior desvio **medido na faixa de especificação de cada
 * uma**, que é a única régua em que 0,3 g/m² de gramatura e 0,2 % de umidade
 * são comparáveis.
 *
 * ## Por que o pico, e não o valor final
 *
 * Em automático a malha devolve quase tudo, e o desvio final de uma variável
 * controlada tende a zero. Uma frase que lesse só o fim diria "não muda nada"
 * sobre uma perturbação que jogou a umidade para fora da faixa por três
 * minutos — que é exatamente o papel que vira refugo. Então a frase conta o
 * pico, quando ele foi, e se a malha trouxe de volta.
 *
 * ## Uma saída detalhada, a outra em resumo
 *
 * A primeira versão contava as duas saídas com o mesmo nível de detalhe —
 * pico, instante, malha, minutos fora e o valor no cursor entre parênteses —,
 * e o resultado tinha setenta palavras e quatro números por saída. Ninguém lê
 * uma frase assim; lê-se o primeiro terço e salta-se para a tabela.
 *
 * Agora a saída que mais se desviou leva a história inteira e a segunda vem
 * como coda: nome, direção, tamanho e se voltou. Quem quiser o instante e os
 * minutos fora da segunda tem o mapa ao lado e a pilha de curvas abaixo, que
 * é onde esses números se comparam em vez de se enfileirarem.
 *
 * O valor no cursor saiu de vez. Ele repetia, em texto e entre parênteses, o
 * número que a barra da enroladeira mostra em posição — e repetido assim, num
 * parêntese dentro de uma oração, ele parecia um segundo desvio em vez do
 * mesmo visto noutro instante.
 */

/** O desvio de uma saída medido na faixa de especificação dela. */
export function relativoNaEspecificacao(tag: string, analise: OutputAnalysis): number {
  const saida = scenarioOutput(tag);
  if (!saida) return 0;
  const faixa = Math.abs(saida.hi - saida.lo) || 1;
  return Math.max(Math.abs(analise.peak), Math.abs(analise.finalDelta)) / faixa;
}

/** As saídas que se mexeram, da que mais se desviou da especificação para a que menos. */
export function maisAfetadas(result: ScenarioResult): readonly string[] {
  return SCENARIO_OUTPUTS.map((saida) => saida.tag)
    .filter((tag) => result.analysis[tag]?.moved === true)
    .sort((a, b) => {
      const analiseA = result.analysis[a];
      const analiseB = result.analysis[b];
      if (!analiseA || !analiseB) return 0;
      return relativoNaEspecificacao(b, analiseB) - relativoNaEspecificacao(a, analiseA);
    });
}

/** Quantas saídas a frase conta antes de mandar ler o resto no mapa. */
const QUANTAS = 2;

export function fraseDoCenario(result: ScenarioResult, moves: readonly ScenarioMove[]): string {
  if (moves.length === 0) {
    return 'Sem mudanças no cenário: a máquina segue no ponto de operação.';
  }

  const alcançadas = maisAfetadas(result);
  const inicio = comeco(moves);

  if (alcançadas.length === 0) {
    return `${inicio}, nenhuma propriedade do papel se mexe de forma mensurável neste horizonte.`;
  }

  const [primeira, segunda] = alcançadas;
  const partes = [
    primeira === undefined ? '' : trecho(primeira, result),
    segunda === undefined ? '' : coda(segunda, result),
  ].filter((parte) => parte !== '');

  const resto = alcançadas.length - QUANTAS;
  const fim = resto > 0 ? `; e mais ${String(resto)} no mapa.` : '.';

  return `${inicio}, ${partes.join('; ')}${fim}`;
}

/** "Com a velocidade da máquina em 1.300 m/min" — a causa, em palavras. */
function comeco(moves: readonly ScenarioMove[]): string {
  const ditas = moves.slice(0, 2).map((move) => {
    const entrada = scenarioInput(move.tag);
    if (!entrada) return move.tag;
    const quando = move.atS > 0 ? ` a partir de ${relogio(move.atS)}` : '';
    return `${comArtigo(entrada.name)} em ${num(move.to, entrada.decimals)} ${entrada.unit}${quando}`;
  });

  const sobra = moves.length - ditas.length;
  const extra = sobra > 0 ? ` e mais ${String(sobra)} ${sobra === 1 ? 'mudança' : 'mudanças'}` : '';
  return `Com ${ditas.join(' e ')}${extra}`;
}

/**
 * "A malha traz de volta" é uma afirmação, e por isso tem um critério.
 *
 * Ela vale quando o desvio no fim do horizonte é pequeno perto do pico: o que
 * sobrou é menos de um quinto do que chegou a ser. Sem um limiar, qualquer
 * recuo de um por cento viraria "traz de volta", e a frase estaria dizendo que
 * a malha resolveu o que ela mal começou a corrigir.
 */
function voltou(analise: OutputAnalysis): boolean {
  return Math.abs(analise.finalDelta) < Math.abs(analise.peak) / 5;
}

/** "a gramatura cai 2,78 g/m² no pico (em 01:40) e a malha traz de volta, com 3 min fora de especificação". */
function trecho(tag: string, result: ScenarioResult): string {
  const saida = scenarioOutput(tag);
  const analise = result.analysis[tag];
  if (!saida || !analise) return tag;

  const verbo = analise.peak < 0 ? 'cai' : 'sobe';
  const tamanho = `${num(Math.abs(analise.peak), saida.decimals)} ${saida.unit}`;
  const quando = `em ${relogio(analise.peakAtS)}`;
  const malha = voltou(analise) ? ' e a malha traz de volta' : '';

  const fora =
    analise.outOfSpecS > 0
      ? `, com ${num(analise.outOfSpecS / 60, 0)} min fora de especificação`
      : '';

  return `${comArtigo(curto(saida.name))} ${verbo} ${tamanho} no pico (${quando})${malha}${fora}`;
}

/** "a umidade final sobe 0,73 % e volta" — a segunda saída, sem os detalhes da primeira. */
function coda(tag: string, result: ScenarioResult): string {
  const saida = scenarioOutput(tag);
  const analise = result.analysis[tag];
  if (!saida || !analise) return tag;

  const verbo = analise.peak < 0 ? 'cai' : 'sobe';
  const tamanho = `${num(Math.abs(analise.peak), saida.decimals)} ${saida.unit}`;
  const desfecho = voltou(analise)
    ? 'e volta'
    : `e estabiliza em ${num(saida.base + analise.finalDelta, saida.decimals)} ${saida.unit}`;

  return `${comArtigo(curto(saida.name))} ${verbo} ${tamanho} ${desfecho}`;
}

/**
 * O nome sem a qualificação depois do ponto médio.
 *
 * "Gramatura · scanner final" é o rótulo certo numa tabela, onde a coluna ao
 * lado traz a TAG e o leitor compara linhas. No meio de uma frase ele vira
 * tropeço: lê-se "a gramatura · scanner final cai", e o ponto médio não tem
 * som. A qualificação não se perde — ela está na tabela, no mapa e na curva.
 */
function curto(nome: string): string {
  return (nome.split('·')[0] ?? nome).trim();
}

/**
 * O artigo certo, porque "a gramatura", "o curl" e "os sólidos" não se
 * escrevem igual.
 *
 * A lista é explícita de propósito: ela cobre as primeiras palavras dos nomes
 * do catálogo do cenário, e o que não estiver nela sai **sem** artigo em vez
 * de sair errado. Uma regra por terminação erraria logo no primeiro caso —
 * "umidade" e "diferencial" terminam em consoante e letra tônica parecidas e
 * têm géneros diferentes —, e um artigo errado numa frase em português chama
 * mais atenção do que um artigo ausente.
 */
const ARTIGOS: Readonly<Record<string, string>> = {
  alvura: 'a',
  carga: 'a',
  cinza: 'a',
  cinzas: 'as',
  consistência: 'a',
  curl: 'o',
  diferencial: 'o',
  dosagem: 'a',
  espessura: 'a',
  fibra: 'a',
  gramatura: 'a',
  massa: 'a',
  opacidade: 'a',
  pickup: 'o',
  potência: 'a',
  pressão: 'a',
  razão: 'a',
  relação: 'a',
  setpoint: 'o',
  sólidos: 'os',
  teor: 'o',
  tração: 'a',
  umidade: 'a',
  vazão: 'a',
  velocidade: 'a',
};

/** O nome em minúscula, com o artigo que ele pede, para o meio de uma frase. */
export function comArtigo(nome: string): string {
  const minusculo = nome.toLocaleLowerCase('pt-BR');
  const primeira = minusculo.split(/[\s·]/)[0] ?? '';
  const artigo = ARTIGOS[primeira];
  return artigo === undefined ? minusculo : `${artigo} ${minusculo}`;
}
