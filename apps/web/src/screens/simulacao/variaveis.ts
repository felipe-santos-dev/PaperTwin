import type { WhatIfVariable } from '@mp1/shared/simulation';
import {
  scenarioInput,
  scenarioOutput,
  SCENARIO_INPUTS,
  SCENARIO_LOOPS,
  SCENARIO_OUTPUTS,
  type LoopsMode,
  type ScenarioMove,
  type ScenarioResult,
} from '@mp1/shared/simulation/scenario';

import type { SecaoId } from './cenario';

/**
 * O resultado do cenário, na forma que as seções de baixo já sabem ler.
 *
 * ## Por que traduzir em vez de manter as duas fontes
 *
 * "Resposta no tempo" e "Efeitos" foram escritas contra a forma que a API
 * devolvia. Manter a chamada da API viva ao lado do motor do navegador daria
 * duas previsões para o mesmo cenário na mesma tela, e elas discordariam: a
 * API integra do tick do historiador, o motor integra do ponto de operação do
 * catálogo. Duas respostas diferentes para a mesma pergunta, e a errada seria
 * a que ninguém está olhando.
 *
 * Então há uma fonte só — o motor — e esta função é a ponte até a Fase 7, que
 * refaz as duas seções como `Lanes` e a apaga.
 *
 * ## O que a tradução não inventa
 *
 * `crossings` sai vazio e `limits` sai com os limites da **especificação** do
 * cenário, não com os limites de alarme do historiador: o recorte do cenário
 * não tem limites de alarme, e preenchê-los com a especificação faria a tela
 * desenhar uma linha vermelha de "cruzou o alarme" onde o que houve foi sair
 * da faixa de qualidade. São coisas diferentes, e a de baixo não as distingue
 * — então ela recebe o que é verdade e nada mais.
 */

/** O intervalo de gravação do motor, que vira o `stepS` das séries. */
const PASSO_S = 5;

export function variaveisDoCenario(
  result: ScenarioResult,
  moves: readonly ScenarioMove[],
  mode: LoopsMode,
  secao: SecaoId | null,
): readonly WhatIfVariable[] {
  const mexidas = new Set(moves.map((move) => move.tag));
  const mvsDeMalha = new Set(SCENARIO_LOOPS.map((loop) => loop.mv));
  const quantos = result.timesS.length;

  const variaveis: WhatIfVariable[] = [];

  for (const entrada of SCENARIO_INPUTS) {
    if (secao !== null && entrada.section !== secao) continue;
    const serie = result.inputs[entrada.tag];
    if (!serie) continue;

    const mexida = mexidas.has(entrada.tag);
    const daMalha = !mexida && mvsDeMalha.has(entrada.tag) && mode === 'automático';
    // uma entrada parada não é notícia: ela seria uma faixa reta entre as que mexeram
    if (!mexida && !daMalha) continue;
    if (!mexida && !seMexeu(serie, entrada.base)) continue;

    variaveis.push(
      montar({
        tag: entrada.tag,
        name: entrada.name,
        unit: entrada.unit,
        base: entrada.base,
        serie,
        quantos,
        manipulated: mexida,
        lo: entrada.min,
        hi: entrada.max,
      }),
    );
  }

  for (const saida of SCENARIO_OUTPUTS) {
    if (secao !== null && saida.section !== secao) continue;
    const serie = result.outputs[saida.tag];
    const analise = result.analysis[saida.tag];
    if (!serie || !analise?.moved) continue;

    variaveis.push(
      montar({
        tag: saida.tag,
        name: saida.name,
        unit: saida.unit,
        base: saida.base,
        serie,
        quantos,
        manipulated: false,
        lo: saida.lo,
        hi: saida.hi,
        peak: analise.peak,
        peakAtS: analise.peakAtS,
        deadTimeS: analise.arrivalS,
        t63S: analise.settledAtS,
        finalDelta: analise.finalDelta,
        path: caminho(saida.tag, moves),
      }),
    );
  }

  return variaveis;
}

function seMexeu(serie: readonly number[], base: number): boolean {
  return serie.some((valor) => Math.abs(valor - base) > 1e-9);
}

function montar(dados: {
  tag: string;
  name: string;
  unit: string;
  base: number;
  serie: readonly number[];
  quantos: number;
  manipulated: boolean;
  lo: number;
  hi: number;
  peak?: number;
  peakAtS?: number;
  deadTimeS?: number | null;
  t63S?: number | null;
  finalDelta?: number;
  path?: readonly string[];
}): WhatIfVariable {
  const { serie, base, quantos } = dados;
  // a linha "sem mexer" é o ponto de operação: no cenário, nada se move sozinho
  const semMexer = new Array<number>(quantos).fill(base);
  const proposta = serie.slice(0, quantos);

  let pico = dados.peak ?? 0;
  let picoEm = dados.peakAtS ?? 0;
  if (dados.peak === undefined) {
    proposta.forEach((valor, index) => {
      const desvio = valor - base;
      if (Math.abs(desvio) > Math.abs(pico)) {
        pico = desvio;
        picoEm = index * PASSO_S;
      }
    });
  }

  return {
    tag: dados.tag,
    name: dados.name,
    unit: dados.unit,
    base: semMexer,
    proposed: proposta,
    finalDelta: dados.finalDelta ?? (proposta[proposta.length - 1] ?? base) - base,
    peakDelta: pico,
    peakAtS: picoEm,
    deadTimeS: dados.deadTimeS ?? 0,
    t63S: dados.t63S ?? null,
    crossings: [],
    saturated: false,
    path: dados.path ?? [],
    limits: { ll: null, l: dados.lo, h: dados.hi, hh: null },
    target: null,
    manipulated: dados.manipulated,
  };
}

/**
 * Por onde o efeito chegou: da mudança até esta saída.
 *
 * É o caminho de uma aresta só, porque é o que o recorte do cenário tem — as
 * relações dele ligam uma entrada a uma saída diretamente. Encadeamentos de
 * duas pernas existem no motor (uma saída que também é entrada de outra
 * relação), e a Fase 7 desenha o grafo inteiro em "Causa e efeito"; aqui o
 * caminho fica curto e verdadeiro em vez de longo e inventado.
 */
function caminho(tag: string, moves: readonly ScenarioMove[]): readonly string[] {
  const origem = moves[0];
  if (!origem) return [];
  const entrada = scenarioInput(origem.tag);
  const saida = scenarioOutput(tag);
  if (!entrada || !saida) return [];
  return [entrada.tag, saida.tag];
}
