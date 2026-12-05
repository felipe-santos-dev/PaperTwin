import type { FopdtRelation } from '@mp1/shared';
import {
  scenarioInput,
  scenarioOutput,
  scenarioRelations,
  SCENARIO_LOOPS,
  type LoopsMode,
  type ScenarioMove,
  type ScenarioResult,
} from '@mp1/shared/simulation/scenario';

import { noCursor } from './cenario';

/**
 * Causa e efeito: quais relações o cenário usou, e em que ordem.
 *
 * O grafo não é o modelo inteiro. São 23 relações no recorte, e desenhar as 23
 * para um cenário que usa três seria pedir que alguém procurasse o caminho no
 * meio do que não aconteceu. O que se desenha é o que o degrau **percorreu**,
 * achado como o motor acha: começa nas entradas que se mexeram e anda relação
 * por relação, porque uma saída pode ser entrada de outra (a umidade antes da
 * colagem é o caso, e é ela que leva o vapor do G4 até a umidade final).
 *
 * ## O que conta como entrada mexida
 *
 * As mudanças da pessoa, **menos** as que o motor ignora: em automático a MV de
 * uma malha é escrita pelo controle, e um cenário que a mexesse não seria
 * honrado. E mais as MVs que a malha moveu sozinha, que são mudança de verdade
 * no processo embora ninguém as tenha pedido — é o que faz o laço violeta
 * aparecer no desenho.
 */

/** O papel de um nó no desenho, que é o que lhe dá a cor. */
export type PapelNoGrafo = 'entrada' | 'malha' | 'intermediária' | 'final';

export interface NoDoGrafo {
  readonly tag: string;
  readonly name: string;
  readonly papel: PapelNoGrafo;
  /** Uma linha curta embaixo do nome: o Δ no fim, para as saídas. */
  readonly detalhe: string | null;
  /** A saída está fora da especificação no fim do horizonte. */
  readonly fora: boolean;
}

export interface LacoDoGrafo {
  readonly id: string;
  readonly pv: string;
  readonly mv: string;
  readonly texto: string;
}

/**
 * Uma coluna do desenho, com o título junto.
 *
 * O título vem daqui, e não de uma lista de três nomes que o desenho indexa
 * pela posição. A diferença não é de arrumação: as colunas vazias saem, então
 * num cenário sem variável do meio — a maioria deles — a coluna das propriedades
 * finais cai para a posição 1 e ganharia o nome "Pelo caminho". Foi o que a
 * conferência das capturas da Fase 7 pegou: duas propriedades finais sob o
 * título da coluna do meio.
 */
export interface ColunaDoGrafo {
  readonly titulo: string;
  readonly nos: readonly NoDoGrafo[];
}

export interface CausaDoCenario {
  /** As relações percorridas, na ordem em que o efeito as percorreu. */
  readonly relacoes: readonly FopdtRelation[];
  /** Entradas, intermediárias e propriedades finais — nesta ordem, sem vazias. */
  readonly colunas: readonly ColunaDoGrafo[];
  readonly lacos: readonly LacoDoGrafo[];
  /** Quantas relações o recorte tem, para o "n de total". */
  readonly total: number;
  /** Quantas das usadas têm fonte na pesquisa B. */
  readonly comFonte: number;
  /** Alguma das usadas é estimada. */
  readonly temEstimada: boolean;
}

/** O limiar para dizer que a malha mexeu a MV: o passo do controle da entrada. */
function malhaMexeu(result: ScenarioResult, mv: string): boolean {
  const entrada = scenarioInput(mv);
  const serie = result.inputs[mv];
  if (!entrada || !serie) return false;
  const limiar = Math.max(entrada.step / 10, 1e-9);
  return serie.some((valor) => Math.abs(valor - entrada.base) > limiar);
}

/** As entradas que se mexeram: as da pessoa que o motor honra, mais as das malhas. */
export function entradasAtivas(
  result: ScenarioResult,
  moves: readonly ScenarioMove[],
  mode: LoopsMode,
): readonly string[] {
  const auto = mode === 'automático';
  const ativas = new Set<string>();

  for (const move of moves) {
    const entrada = scenarioInput(move.tag);
    if (!entrada) continue;
    // em automático a MV da malha é do controle: o motor descarta essa mudança
    if (auto && entrada.loop !== null) continue;
    ativas.add(move.tag);
  }

  if (auto) {
    for (const loop of SCENARIO_LOOPS) {
      if (malhaMexeu(result, loop.mv)) ativas.add(loop.mv);
    }
  }

  return [...ativas];
}

export function causaDoCenario(
  result: ScenarioResult,
  moves: readonly ScenarioMove[],
  mode: LoopsMode,
  horizonS: number,
): CausaDoCenario {
  const todas = scenarioRelations();
  const ativas = entradasAtivas(result, moves, mode);

  /*
    A varredura é por camadas, e não por relação.

    Uma relação só entra depois que a entrada dela se mexeu, e uma saída
    alcançada vira entrada da camada seguinte. É isso que põe
    PIC-514 → AIC-901 → AIC-903 no desenho como duas setas em sequência, em vez
    de duas setas soltas saindo do mesmo lugar.
  */
  const usadas: FopdtRelation[] = [];
  const alcancadas = new Set<string>();
  let fronteira = [...ativas];

  while (fronteira.length > 0) {
    const proxima: string[] = [];
    for (const relacao of todas) {
      if (!fronteira.includes(relacao.input)) continue;
      if (usadas.includes(relacao)) continue;
      usadas.push(relacao);
      if (!alcancadas.has(relacao.output)) {
        alcancadas.add(relacao.output);
        proxima.push(relacao.output);
      }
    }
    fronteira = proxima;
  }

  const mvsDeMalha = new Set(SCENARIO_LOOPS.map((loop) => loop.mv));
  const pedidas = new Set(moves.map((move) => move.tag));

  const auto = mode === 'automático';

  const entradas: NoDoGrafo[] = ativas.map((tag) => {
    const entrada = scenarioInput(tag);
    /*
      Em automático, a MV é da malha mesmo quando alguém a pediu.

      O motor descarta esse pedido — o controle escreve na vazão no primeiro
      passo —, então o que a série mostra é a ação da malha e não a mudança
      pedida. Olhar só para `pedidas` daria azul a uma mudança que não houve, e
      a tela creditaria à pessoa o trabalho do controle. Em manual não há
      controle escrevendo, e aí a MV é dela mesmo.
    */
    const daMalha = mvsDeMalha.has(tag) && (auto || !pedidas.has(tag));
    const papel: PapelNoGrafo = daMalha ? 'malha' : 'entrada';
    return {
      tag,
      name: entrada?.name ?? tag,
      papel,
      detalhe: papel === 'malha' ? 'ação da malha' : null,
      fora: false,
    };
  });

  const saidas = [...alcancadas].map((tag) => noDeSaida(tag, result, horizonS));
  const intermediarias = saidas.filter((no) => no.papel === 'intermediária');
  const finais = saidas.filter((no) => no.papel === 'final');

  const lacos =
    mode === 'automático'
      ? SCENARIO_LOOPS.filter(
          (loop) => ativas.includes(loop.mv) && alcancadas.has(loop.pv),
        ).map<LacoDoGrafo>((loop) => ({
          id: loop.id,
          pv: loop.pv,
          mv: loop.mv,
          texto: `malha ${loop.pv} corrige com ${loop.mv}`,
        }))
      : [];

  return {
    relacoes: usadas,
    colunas: [
      { titulo: 'O que você mexeu', nos: entradas },
      { titulo: 'Pelo caminho', nos: intermediarias },
      { titulo: 'No papel', nos: finais },
    ].filter((coluna) => coluna.nos.length > 0),
    lacos,
    total: todas.length,
    comFonte: usadas.filter((relacao) => relacao.source === 'B').length,
    temEstimada: usadas.some((relacao) => relacao.source !== 'B'),
  };
}

function noDeSaida(tag: string, result: ScenarioResult, horizonS: number): NoDoGrafo {
  const saida = scenarioOutput(tag);
  const serie = result.outputs[tag];
  if (!saida) return { tag, name: tag, papel: 'intermediária', detalhe: null, fora: false };

  const fim = serie ? noCursor(serie, horizonS) : saida.base;
  const delta = fim - saida.base;
  const sinal = delta > 0 ? '+' : '';

  return {
    tag,
    name: saida.name,
    papel: saida.finalProperty ? 'final' : 'intermediária',
    detalhe: `${sinal}${delta.toFixed(saida.decimals)} ${saida.unit} no fim`,
    fora: fim < saida.lo || fim > saida.hi,
  };
}

/** "pesquisa B" ou "estimado": como a tabela e o selo chamam a origem. */
export function origemDaRelacao(relacao: FopdtRelation): 'pesquisa B' | 'estimado' {
  return relacao.source === 'B' ? 'pesquisa B' : 'estimado';
}

/**
 * Quantas casas o ganho pede para não virar "0,00".
 *
 * Os ganhos do recorte vão de −0,00065 (polímero → água branca) a 21,5
 * (consistência → gramatura). Com duas casas para todos, metade da tabela
 * mostraria zero; com cinco, a outra metade viraria uma fileira de zeros à
 * direita.
 */
export function casasDoGanho(kp: number): number {
  const grandeza = Math.abs(kp);
  if (grandeza >= 1) return 2;
  if (grandeza >= 0.01) return 3;
  return 5;
}
