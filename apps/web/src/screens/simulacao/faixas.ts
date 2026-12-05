import {
  scenarioInput,
  scenarioOutput,
  scenarioRelations,
  SCENARIO_INPUTS,
  SCENARIO_LOOPS,
  SCENARIO_OUTPUTS,
  type LoopsMode,
  type ScenarioMove,
  type ScenarioResult,
} from '@mp1/shared/simulation/scenario';

import { signedNum } from '../../ui/format';
import { noCursor, relogio, type SecaoId } from './cenario';

/**
 * As faixas da "Resposta no tempo", montadas fora do React.
 *
 * O que entra na pilha, e em que ordem, é uma decisão de conteúdo — não de
 * desenho —, e por isso ela mora aqui, onde um teste consegue olhar: as
 * entradas que a pessoa mexeu, depois o que as malhas fizeram, depois as saídas
 * que se moveram. É a ordem da causa, de cima para baixo, e ela é o que faz a
 * pilha se ler como uma frase: o vapor subiu, a malha abriu a válvula, a
 * umidade voltou.
 *
 * ## Uma faixa só aparece se tiver notícia
 *
 * Uma entrada parada seria uma reta no meio de curvas, e uma saída que não se
 * mexeu também. Com dezesseis entradas e doze saídas no recorte, mostrar tudo
 * seria esconder as quatro que importam atrás de vinte e quatro retas.
 */

/** Uma faixa da pilha, antes de virar `LaneDef`. */
export interface FaixaDoTempo {
  readonly tag: string;
  readonly name: string;
  readonly unit: string;
  readonly decimals: number;
  readonly papel: 'entrada' | 'malha' | 'saída';
  readonly valores: readonly number[];
  /** O que teria acontecido sem mexer: no cenário, a base do catálogo. */
  readonly base: number;
  /** A mesma série no cenário fixado como B, quando há um. */
  readonly serieB: readonly number[] | null;
  /** A banda de especificação, só nas saídas. */
  readonly banda: readonly [number, number] | null;
  /** O valor no instante do cursor. */
  readonly noCursor: number;
  /** O pico e o instante dele, só nas saídas. */
  readonly pico: { readonly delta: number; readonly atS: number } | null;
  /** O valor está fora da especificação no instante do cursor. */
  readonly fora: boolean;
  /** Alguma relação estimada participa do que chegou nesta saída. */
  readonly estimada: boolean;
}

/** O limiar de "esta entrada se mexeu": um décimo do passo do controle. */
function mexeu(serie: readonly number[], base: number, passo: number): boolean {
  const limiar = Math.max(passo / 10, 1e-9);
  return serie.some((valor) => Math.abs(valor - base) > limiar);
}

export function faixasDoTempo({
  result,
  b,
  moves,
  mode,
  secao,
  cursorS,
}: {
  readonly result: ScenarioResult;
  readonly b: ScenarioResult | null;
  readonly moves: readonly ScenarioMove[];
  readonly mode: LoopsMode;
  readonly secao: SecaoId | null;
  readonly cursorS: number;
}): readonly FaixaDoTempo[] {
  const pedidas = new Set(moves.map((move) => move.tag));
  const mvsDeMalha = new Set(SCENARIO_LOOPS.map((loop) => loop.mv));
  const auto = mode === 'automático';
  const faixas: FaixaDoTempo[] = [];

  for (const entrada of SCENARIO_INPUTS) {
    if (secao !== null && entrada.section !== secao) continue;
    const serie = result.inputs[entrada.tag];
    if (!serie) continue;

    // em automático a MV é do controle: a mudança pedida nela não foi honrada
    const daPessoa = pedidas.has(entrada.tag) && !(auto && entrada.loop !== null);
    const daMalha = auto && mvsDeMalha.has(entrada.tag) && !daPessoa;
    if (!daPessoa && !daMalha) continue;
    if (!daPessoa && !mexeu(serie, entrada.base, entrada.step)) continue;

    faixas.push({
      tag: entrada.tag,
      name: entrada.name,
      unit: entrada.unit,
      decimals: entrada.decimals,
      papel: daMalha ? 'malha' : 'entrada',
      valores: serie,
      base: entrada.base,
      serieB: b?.inputs[entrada.tag] ?? null,
      banda: null,
      noCursor: noCursor(serie, cursorS),
      pico: null,
      fora: false,
      estimada: false,
    });
  }

  // as entradas primeiro, e entre elas o que a pessoa fez antes do que a malha fez
  faixas.sort((a, b2) => (a.papel === b2.papel ? 0 : a.papel === 'entrada' ? -1 : 1));

  for (const saida of SCENARIO_OUTPUTS) {
    if (secao !== null && saida.section !== secao) continue;
    const serie = result.outputs[saida.tag];
    const analise = result.analysis[saida.tag];
    if (!serie || !analise) continue;

    const serieB = b?.outputs[saida.tag] ?? null;
    const bMexeu = b?.analysis[saida.tag]?.moved === true;
    if (!analise.moved && !bMexeu) continue;

    const agora = noCursor(serie, cursorS);
    faixas.push({
      tag: saida.tag,
      name: saida.name,
      unit: saida.unit,
      decimals: saida.decimals,
      papel: 'saída',
      valores: serie,
      base: saida.base,
      serieB,
      banda: [saida.lo, saida.hi],
      noCursor: agora,
      pico: { delta: analise.peak, atS: analise.peakAtS },
      fora: agora < saida.lo || agora > saida.hi,
      estimada: chegouPorEstimada(saida.tag, result, moves),
    });
  }

  return faixas;
}

/**
 * O selo "inclui relação estimada", e o que ele promete.
 *
 * Ele não diz que a saída tem uma relação estimada no catálogo: diz que o
 * **caminho que chegou nela neste cenário** passou por uma. A diferença
 * importa — a umidade final tem seis relações, cinco com fonte e uma estimada,
 * e o selo aceso em todo cenário que a mova seria ruído. Ele acende quando a
 * entrada da relação estimada se mexeu de verdade.
 */
function chegouPorEstimada(
  tag: string,
  result: ScenarioResult,
  moves: readonly ScenarioMove[],
): boolean {
  const pedidas = new Set(moves.map((move) => move.tag));

  return scenarioRelations().some((relacao) => {
    if (relacao.output !== tag || relacao.source === 'B') return false;
    if (pedidas.has(relacao.input)) return true;
    if (result.analysis[relacao.input]?.moved === true) return true;
    const entrada = scenarioInput(relacao.input);
    const serie = result.inputs[relacao.input];
    return entrada !== null && serie !== undefined && mexeu(serie, entrada.base, entrada.step);
  });
}

/** As marcas do eixo do tempo: seis, da primeira à última. */
export function marcasDoTempo(horizonS: number): readonly string[] {
  return [0, 0.2, 0.4, 0.6, 0.8, 1].map((fracao) => relogio(fracao * horizonS));
}

/** "pico −2,78 em 01:40", a segunda linha da coluna da direita. */
export function textoDoPico(faixa: FaixaDoTempo): string | undefined {
  if (!faixa.pico) {
    return `${signedNum(faixa.noCursor - faixa.base, faixa.decimals)} ${faixa.unit}`;
  }
  return `pico ${signedNum(faixa.pico.delta, faixa.decimals)} em ${relogio(faixa.pico.atS)}`;
}

/**
 * Onde o marcador fica na régua da enroladeira, de 0 a 100.
 *
 * A régua é mais larga que a especificação de propósito: meia faixa de folga
 * de cada lado. Uma barra que terminasse nos limites não teria onde desenhar
 * um valor que saiu — ele encostaria na ponta e todo desvio fora pareceria do
 * mesmo tamanho. Com a folga, a banda ocupa o meio, que é onde o olho a
 * procura, e o que saiu tem para onde ir.
 *
 * Fora da folga, o marcador **encosta na ponta e para ali**. Isto é escolha, e
 * é a escolha certa: um marcador que saísse da barra viraria um ponto solto no
 * painel, e a tela pareceria quebrada justamente no cenário que ela existe
 * para mostrar. Quem precisa do número exato tem-no escrito ao lado; a barra
 * responde "saiu, e saiu muito", e para isso a ponta basta.
 *
 * Está aqui, e não dentro do componente, porque é a única parte da barra que
 * um teste consegue cobrar sem montar nada.
 */
export function naRegua(valor: number, lo: number, hi: number): number {
  const faixa = hi - lo || 1;
  const min = lo - faixa / 2;
  const max = hi + faixa / 2;
  return ((Math.min(max, Math.max(min, valor)) - min) / (max - min)) * 100;
}

/** O rótulo da saída que o cenário não alcança, mas o B alcançava. */
export function vaziaPorque(secao: SecaoId | null): string {
  return secao === null
    ? 'Nenhuma variável do modelo se moveu neste cenário.'
    : `Nada se moveu em ${secao} neste cenário.`;
}

export { scenarioOutput };
