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

export function fraseDoCenario(
  result: ScenarioResult,
  moves: readonly ScenarioMove[],
  cursorS: number,
): string {
  if (moves.length === 0) {
    return 'Sem mudanças no cenário: a máquina segue no ponto de operação.';
  }

  const alcançadas = maisAfetadas(result);
  const inicio = comeco(moves);

  if (alcançadas.length === 0) {
    return `${inicio}, nenhuma propriedade do papel se mexe de forma mensurável neste horizonte.`;
  }

  const partes = alcançadas.slice(0, QUANTAS).map((tag) => trecho(tag, result, cursorS));
  const resto = alcançadas.length - QUANTAS;
  const fim = resto > 0 ? `; e mais ${String(resto)} no mapa.` : '.';

  return `${inicio}, ${partes.join(', e ')}${fim}`;
}

/** "Com a velocidade da máquina em 1.300 m/min" — a causa, em palavras. */
function comeco(moves: readonly ScenarioMove[]): string {
  const ditas = moves.slice(0, 2).map((move) => {
    const entrada = scenarioInput(move.tag);
    if (!entrada) return move.tag;
    const quando = move.atS > 0 ? ` a partir de ${relogio(move.atS)}` : '';
    return `${entrada.name} em ${num(move.to, entrada.decimals)} ${entrada.unit}${quando}`;
  });

  const sobra = moves.length - ditas.length;
  const extra = sobra > 0 ? ` e mais ${String(sobra)} ${sobra === 1 ? 'mudança' : 'mudanças'}` : '';
  return `Com ${ditas.join(' e ')}${extra}`;
}

/** "a gramatura cai 2,78 g/m² no pico (em 01:40) e a malha traz de volta". */
function trecho(tag: string, result: ScenarioResult, cursorS: number): string {
  const saida = scenarioOutput(tag);
  const analise = result.analysis[tag];
  if (!saida || !analise) return tag;

  const verbo = analise.peak < 0 ? 'cai' : 'sobe';
  const tamanho = `${num(Math.abs(analise.peak), saida.decimals)} ${saida.unit}`;
  const quando = `em ${relogio(analise.peakAtS)}`;

  /*
    "A malha traz de volta" é uma afirmação, e por isso tem um critério.

    Ela vale quando o desvio no fim do horizonte é pequeno perto do pico: o que
    sobrou é menos de um quinto do que chegou a ser. Sem um limiar, qualquer
    recuo de um por cento viraria "traz de volta", e a frase estaria dizendo
    que a malha resolveu o que ela mal começou a corrigir.
  */
  const voltou = Math.abs(analise.finalDelta) < Math.abs(analise.peak) / 5;
  const malha = voltou ? ' e a malha traz de volta' : '';

  const fora =
    analise.outOfSpecS > 0
      ? `, e passa ${num(analise.outOfSpecS / 60, 0)} min fora de especificação`
      : '';

  const agora =
    cursorS > 0
      ? ` (no cursor, ${num(leitura(result, tag, cursorS) - saida.base, saida.decimals)})`
      : '';

  return `${artigo(saida.name)} ${verbo} ${tamanho} no pico (${quando})${malha}${fora}${agora}`;
}

function leitura(result: ScenarioResult, tag: string, cursorS: number): number {
  const serie = result.outputs[tag];
  if (!serie || serie.length === 0) return 0;
  const passo = 5;
  const indice = Math.min(serie.length - 1, Math.max(0, Math.round(cursorS / passo)));
  return serie[indice] ?? 0;
}

/**
 * O artigo certo, porque "a gramatura" e "o refugo" não se escrevem igual.
 *
 * A lista é curta de propósito: ela cobre os nomes do catálogo do cenário, e o
 * que não estiver nela sai sem artigo em vez de sair errado. Uma regra
 * automática por terminação erraria em "a umidade" e "o índice", que é
 * justamente onde a frase seria lida.
 */
const FEMININOS = ['gramatura', 'umidade', 'cinza', 'alvura', 'opacidade', 'massa', 'fibra'];

function artigo(nome: string): string {
  const primeira = nome.toLocaleLowerCase('pt-BR').split(/[\s·]/)[0] ?? '';
  return FEMININOS.includes(primeira)
    ? `a ${nome.toLocaleLowerCase('pt-BR')}`
    : `o ${nome.toLocaleLowerCase('pt-BR')}`;
}
