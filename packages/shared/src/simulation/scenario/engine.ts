import { PROCESS_RELATIONS } from '../../process/relations';
import type { FopdtRelation } from '../../process/relation-types';
import {
  SCENARIO_INPUTS,
  SCENARIO_LOOPS,
  SCENARIO_OUTPUTS,
  scenarioInput,
  scenarioOutput,
  type ScenarioLoop,
  type ScenarioOutput,
} from './catalog';

/**
 * O motor do simulador de cenários: FOPDT encadeado, com as duas malhas PI.
 *
 * Módulo puro — sem React, sem rede, sem relógio. Entra um cenário (as mudanças
 * e o modo das malhas), sai a trajetória de cada entrada e de cada saída ao
 * longo do horizonte, mais a análise de cada saída. Ele roda no navegador
 * porque no GitHub Pages não há API: é esta função que responde quando alguém
 * arrasta um controle, e é por isso que ela precisa custar menos que um quadro
 * de animação.
 *
 * ## Por que simular passo a passo, e não resolver a FOPDT
 *
 * A resposta analítica de uma primeira ordem com tempo morto é uma linha de
 * fórmula. A de **quatro relações somadas na mesma saída, com encadeamento e um
 * PI saturando no meio**, não é — e escrevê-la seria uma segunda implementação
 * da física, que divergiria da primeira na terceira casa e depois na primeira.
 * O passo de 1 s resolve tudo isso com uma recorrência de uma linha:
 *
 *     x += (K · u(t − θ) − x) / τ
 *
 * onde `u` é o **desvio** da entrada em relação à base. A saída é a soma dos
 * estados das relações que terminam nela, somada à base dela.
 *
 * ## O histórico existe por causa do tempo morto
 *
 * `u(t − θ)` pede o valor da entrada há θ segundos. Guardar só o valor de agora
 * não serve, e θ chega a 270 s na relação do refino: o motor guarda a série
 * inteira de cada TAG, num `Float32Array` por TAG, e lê para trás. É também
 * esse histórico que faz o encadeamento funcionar — uma saída que é entrada de
 * outra relação é lida do mesmo jeito, com o atraso dela.
 */

/** Passo de integração, em segundos. */
export const DT_S = 1;

/** De quantos em quantos segundos a trajetória é gravada. */
export const RECORD_EVERY_S = 5;

/** Os horizontes que a tela oferece, em segundos. */
export const HORIZONS_S = [600, 1800, 3600] as const;

/** Os instantes em que uma mudança pode ser agendada, em segundos. */
export const SCHEDULE_AT_S = [0, 60, 120, 300, 600] as const;

export type LoopsMode = 'automático' | 'manual';

/** Uma mudança do cenário: uma TAG vai para um valor, num instante. */
export interface ScenarioMove {
  readonly tag: string;
  /** Valor absoluto de destino, na unidade da entrada. */
  readonly to: number;
  /** Instante do degrau, em segundos desde o início. */
  readonly atS: number;
}

export interface ScenarioOptions {
  readonly moves: readonly ScenarioMove[];
  readonly mode: LoopsMode;
  /** Horizonte em segundos; um dos {@link HORIZONS_S}. */
  readonly horizonS: number;
}

/** O que aconteceu com uma saída ao longo do cenário. */
export interface OutputAnalysis {
  /** Maior desvio em relação à base, com sinal. */
  readonly peak: number;
  /** Instante do pico, em segundos. */
  readonly peakAtS: number;
  /**
   * Primeiro instante em que a saída se afasta mais de 1 % da faixa de
   * especificação; `null` se nunca se afasta tanto.
   */
  readonly arrivalS: number | null;
  /** Quanto tempo a saída passou fora da especificação, em segundos. */
  readonly outOfSpecS: number;
  /** Desvio no fim do horizonte. */
  readonly finalDelta: number;
  /**
   * Último instante em que a saída se afastou mais de 5 % do pico do valor
   * final; `null` quando ela nem se mexeu.
   */
  readonly settledAtS: number | null;
  /** Se a saída se mexeu o bastante para a análise querer dizer algo. */
  readonly moved: boolean;
}

export interface ScenarioResult {
  /** Os instantes gravados, em segundos. */
  readonly timesS: readonly number[];
  /** Trajetória absoluta de cada saída, por TAG. */
  readonly outputs: Readonly<Record<string, readonly number[]>>;
  /** Trajetória absoluta de cada entrada, por TAG — inclui a ação das malhas. */
  readonly inputs: Readonly<Record<string, readonly number[]>>;
  /** A análise de cada saída, por TAG. */
  readonly analysis: Readonly<Record<string, OutputAnalysis>>;
  /** Produção em t/h a cada instante gravado, calculada e não simulada. */
  readonly productionTh: readonly number[];
}

/**
 * As relações do cenário: as do processo que ligam uma TAG daqui a outra.
 *
 * O catálogo do processo tem relações para variáveis que o simulador não
 * oferece (as zonas do controle CD, por exemplo). Filtrar aqui, uma vez, é o
 * que mantém o laço do motor sem um `if` por passo.
 */
const SCENARIO_RELATIONS: readonly FopdtRelation[] = Object.freeze(
  PROCESS_RELATIONS.filter(
    (relation) =>
      !relation.zoned &&
      SCENARIO_OUTPUTS.some((output) => output.tag === relation.output) &&
      (SCENARIO_INPUTS.some((input) => input.tag === relation.input) ||
        SCENARIO_OUTPUTS.some((output) => output.tag === relation.input)),
  ),
);

/** As relações que o motor usa, para quem quiser conferi-las. */
export function scenarioRelations(): readonly FopdtRelation[] {
  return SCENARIO_RELATIONS;
}

/**
 * Quantas relações o modelo carrega, que não é quantas este recorte usa.
 *
 * São dois números, e confundi-los foi um defeito de tela: o cabeçalho dizia
 * "modelo FOPDT com 23 relações", e 23 é o tamanho do **recorte**, não do
 * modelo. O modelo carrega 28.
 *
 * A decisão 5.1 da Fase 0 (`docs/fase-0-levantamento.md`) pedia exatamente o
 * que está aqui: "carregar as 27 e deixar o filtro de cenário esconder as que
 * não participam". As 27 dela são as 26 do CSV da pesquisa mais a estimada
 * `AIC-901 → AIC-903`; a 28ª é a herdada `5d` (`PIC-712 → AIC-903`), que
 * nasceu depois daquela decisão, na Fase 1. Nenhuma relação falta — o que
 * faltava era a tela dizer de qual dos dois números estava falando.
 *
 * Das cinco que o recorte deixa de fora, uma é a zonada `ZIC-205 → AIC-902`,
 * que a própria decisão manda guardar só no motor porque a tela não mostra
 * perfil CD; as outras quatro são as 16, 17 e 18 do CSV e a herdada, e ficam
 * fora porque uma ponta delas não está no catálogo do cenário.
 */
export const MODEL_RELATIONS = PROCESS_RELATIONS.length;

/**
 * Sintonia lambda de uma malha, a partir da relação MV → PV.
 *
 * `Kc = τ / (K · (λ + θ))` e `Ti = τ`. É a sintonia que o protótipo usa e a que
 * a literatura chama SIMC/lambda para primeira ordem com tempo morto: λ é a
 * constante de tempo que se **quer** em malha fechada, e escolhê-la é escolher
 * o compromisso entre rapidez e robustez. Os 90 s da gramatura e os 45 s da
 * umidade saem do prompt.
 */
export interface LoopTuning {
  readonly kc: number;
  readonly tiS: number;
}

export function tuningOf(loop: ScenarioLoop): LoopTuning {
  const relation = SCENARIO_RELATIONS.find((r) => r.input === loop.mv && r.output === loop.pv);
  if (!relation) {
    throw new Error(
      `A malha ${loop.id} não tem relação ${loop.mv} → ${loop.pv}: sem ela não há como sintonizar.`,
    );
  }
  return {
    kc: relation.tauS / (relation.kp * (loop.lambdaS + relation.deadTimeS)),
    tiS: relation.tauS,
  };
}

/** Produção em t/h: largura × velocidade × gramatura. Conta, não relação. */
export function productionTh(speedMMin: number, basisWeightGsm: number): number {
  return (8 * speedMMin * basisWeightGsm * 60) / 1e6;
}

/*
  ## O plano: o cenário traduzido para números inteiros, uma vez só

  O laço roda 3.601 vezes e, dentro dele, 23 relações e 2 malhas. Escrito com
  `Map<string, number>` por TAG — que é como ele nasceu, e como se lê melhor —
  uma simulação de 60 min custava 88 ms nesta máquina: três vezes o alvo de
  30 ms, e tarde demais para responder ao arrasto de um controle.

  O que custava não era a física, eram os nomes: dois `Map` novos por passo e
  uma busca por string a cada leitura. O plano abaixo resolve as TAGS em
  índices **na carga do módulo**, e o laço passa a mexer só em `Float64Array`
  com índice inteiro. A física é a mesma, linha por linha.

  As TAGS vivem num espaço só, entradas primeiro e saídas depois, porque uma
  saída pode ser entrada de outra relação (o encadeamento) e assim ela é lida
  do histórico pelo mesmo caminho das entradas.
*/

const INPUT_COUNT = SCENARIO_INPUTS.length;
const TAGS: readonly string[] = [
  ...SCENARIO_INPUTS.map((input) => input.tag),
  ...SCENARIO_OUTPUTS.map((output) => output.tag),
];
const TAG_SLOT = new Map(TAGS.map((tag, index) => [tag, index]));

/** Uma relação pronta para o laço: índices, ganho, atraso em passos e 1/τ. */
interface PlannedRelation {
  readonly driverSlot: number;
  readonly outputSlot: number;
  readonly kp: number;
  readonly delaySteps: number;
  readonly invTau: number;
}

const PLANNED_RELATIONS: readonly PlannedRelation[] = SCENARIO_RELATIONS.map((relation) => ({
  driverSlot: TAG_SLOT.get(relation.input) ?? -1,
  outputSlot: (TAG_SLOT.get(relation.output) ?? -1) - INPUT_COUNT,
  kp: relation.kp,
  delaySteps: Math.round(relation.deadTimeS / DT_S),
  invTau: 1 / relation.tauS,
}));

/** Uma malha pronta para o laço: índices, ganhos e os limites da MV em desvio. */
interface PlannedLoop {
  readonly spSlot: number;
  readonly pvSlot: number;
  readonly mvSlot: number;
  readonly kc: number;
  readonly invTi: number;
  readonly lo: number;
  readonly hi: number;
}

const PLANNED_LOOPS: readonly PlannedLoop[] = SCENARIO_LOOPS.map((loop) => {
  const mv = scenarioInput(loop.mv);
  if (!mv) throw new Error(`A malha ${loop.id} aponta para a MV ${loop.mv}, que não é do cenário.`);
  const { kc, tiS } = tuningOf(loop);
  return {
    spSlot: TAG_SLOT.get(loop.sp) ?? -1,
    pvSlot: (TAG_SLOT.get(loop.pv) ?? -1) - INPUT_COUNT,
    mvSlot: TAG_SLOT.get(loop.mv) ?? -1,
    kc,
    invTi: 1 / tiS,
    lo: mv.min - mv.base,
    hi: mv.max - mv.base,
  };
});

/** O índice da velocidade e da gramatura, que a conta da produção usa. */
const SPEED_SLOT = TAG_SLOT.get('SIC-1104') ?? -1;
const GSM_SLOT = (TAG_SLOT.get('AIC-902') ?? -1) - INPUT_COUNT;
const SPEED_BASE = scenarioInput('SIC-1104')?.base ?? 0;
const GSM_BASE = scenarioOutput('AIC-902')?.base ?? 0;

/**
 * Roda um cenário e devolve as trajetórias e a análise.
 *
 * O laço é o mesmo do protótipo, com os nomes escritos: a cada segundo lê as
 * saídas (soma dos estados das relações), monta os desvios das entradas (as
 * mudanças já disparadas, mais a ação das malhas em automático), grava de cinco
 * em cinco e integra as relações com o atraso de cada uma.
 */
export function runScenario(options: ScenarioOptions): ScenarioResult {
  const { moves, mode, horizonS } = options;
  const steps = Math.round(horizonS / DT_S);
  const auto = mode === 'automático';

  /*
    Uma série por TAG, do início ao fim, em desvio.

    É o que o tempo morto exige: a relação do refino pede o valor de 270 s atrás,
    e a da gramatura o de 75 s atrás. `Float32Array` porque são 28 séries de até
    3.601 pontos e isso é lido a cada passo — a precisão de 32 bits sobra para
    desvios de processo, e a de 64 custaria o dobro de memória sem mudar nada no
    terceiro decimal.
  */
  const history: Float32Array[] = TAGS.map(() => new Float32Array(steps + 1));

  const relationState = new Float64Array(PLANNED_RELATIONS.length);
  const loopIntegral = new Float64Array(PLANNED_LOOPS.length);

  // reaproveitados a cada passo, para o laço não alocar nada
  const y = new Float64Array(SCENARIO_OUTPUTS.length);
  const u = new Float64Array(INPUT_COUNT);

  /*
    As mudanças do cenário, traduzidas para índice, desvio e passo.

    É aqui que mora a regra "em automático a MV não aceita mudança do usuário":
    quem a move é a malha, e aceitar o degrau para a malha desfazê-lo no mesmo
    passo daria uma curva que sobe e volta — um transitório que a máquina não
    tem, porque lá o operador não consegue mexer na válvula com a malha em
    automático. A tela diz isso ao lado da mudança.
  */
  const planned: { slot: number; delta: number; atStep: number }[] = [];
  for (const move of moves) {
    const input = scenarioInput(move.tag);
    if (!input) continue;
    if (auto && input.loop !== null) continue;
    planned.push({
      slot: TAG_SLOT.get(move.tag) ?? -1,
      delta: move.to - input.base,
      atStep: Math.round(move.atS / DT_S),
    });
  }
  /*
    Em ordem de tempo, porque cada mudança é um destino absoluto.

    Duas mudanças na mesma TAG não se somam — a segunda é para onde a TAG vai
    agora, e a primeira já aconteceu. O laço aplica as disparadas por cima umas
    das outras, então quem escreve por último tem de ser a mais recente, e não a
    que por acaso foi montada primeiro na tela. (Mudanças em TAGs diferentes se
    somam, essas sim, porque cada uma escreve no seu lugar.)
  */
  planned.sort((a, b) => a.atStep - b.atStep);

  const timesS: number[] = [];
  const outputs: Record<string, number[]> = {};
  const inputs: Record<string, number[]> = {};
  for (const output of SCENARIO_OUTPUTS) outputs[output.tag] = [];
  for (const input of SCENARIO_INPUTS) inputs[input.tag] = [];
  const production: number[] = [];

  const recordEvery = Math.round(RECORD_EVERY_S / DT_S);

  for (let k = 0; k <= steps; k += 1) {
    // as saídas de agora: a soma dos estados das relações que terminam nelas
    y.fill(0);
    for (let i = 0; i < PLANNED_RELATIONS.length; i += 1) {
      const r = PLANNED_RELATIONS[i];
      if (!r) continue;
      y[r.outputSlot] = (y[r.outputSlot] ?? 0) + (relationState[i] ?? 0);
    }
    for (let s = 0; s < y.length; s += 1) {
      const serie = history[INPUT_COUNT + s];
      if (serie) serie[k] = y[s] ?? 0;
    }

    // os desvios das entradas: as mudanças já disparadas
    u.fill(0);
    for (const move of planned) {
      if (k >= move.atStep) u[move.slot] = move.delta;
    }

    // a ação das malhas, em automático
    if (auto) {
      for (let i = 0; i < PLANNED_LOOPS.length; i += 1) {
        const loop = PLANNED_LOOPS[i];
        if (!loop) continue;

        const error = (u[loop.spSlot] ?? 0) - (y[loop.pvSlot] ?? 0);
        let out = loop.kc * (error + (loopIntegral[i] ?? 0) * loop.invTi);
        /*
          Anti-windup: com a saída na trava, o integrador para.

          Sem isto, um degrau que a malha não consegue compensar faz o
          integrador crescer enquanto a válvula está no fim de curso — e quando
          o erro muda de sinal a malha leva minutos presa, desfazendo integral
          acumulada em vez de responder. É o erro clássico, e ele aparece aqui
          porque a faixa da MV é estreita de propósito.
        */
        if (out > loop.hi) out = loop.hi;
        else if (out < loop.lo) out = loop.lo;
        else loopIntegral[i] = (loopIntegral[i] ?? 0) + error * DT_S;

        u[loop.mvSlot] = (u[loop.mvSlot] ?? 0) + out;
      }
    }

    for (let s = 0; s < INPUT_COUNT; s += 1) {
      const serie = history[s];
      if (serie) serie[k] = u[s] ?? 0;
    }

    if (k % recordEvery === 0) {
      timesS.push(k * DT_S);
      SCENARIO_OUTPUTS.forEach((output, s) => {
        outputs[output.tag]?.push(output.base + (y[s] ?? 0));
      });
      SCENARIO_INPUTS.forEach((input, s) => {
        inputs[input.tag]?.push(input.base + (u[s] ?? 0));
      });
      production.push(
        productionTh(SPEED_BASE + (u[SPEED_SLOT] ?? 0), GSM_BASE + (y[GSM_SLOT] ?? 0)),
      );
    }

    // integra cada relação com o atraso dela
    for (let i = 0; i < PLANNED_RELATIONS.length; i += 1) {
      const r = PLANNED_RELATIONS[i];
      if (!r) continue;
      const delayed = k - r.delaySteps;
      const driver = delayed >= 0 ? (history[r.driverSlot]?.[delayed] ?? 0) : 0;
      const current = relationState[i] ?? 0;
      relationState[i] = current + (r.kp * driver - current) * DT_S * r.invTau;
    }
  }

  const analysis: Record<string, OutputAnalysis> = {};
  for (const output of SCENARIO_OUTPUTS) {
    analysis[output.tag] = analyse(output, outputs[output.tag] ?? [], timesS);
  }

  return { timesS, outputs, inputs, analysis, productionTh: production };
}

/**
 * A leitura de uma trajetória: pico, chegada, tempo fora, fim e estabilização.
 *
 * O limiar de "se mexeu" é 1 % da faixa de especificação, e não um número fixo:
 * 0,01 é muito para o curl (faixa de 10 mm) e pouco para a consistência da água
 * branca (faixa de 0,23 %). Com a faixa como régua, as doze saídas usam o mesmo
 * critério apesar de medirem coisas de ordens diferentes.
 */
function analyse(
  output: ScenarioOutput,
  series: readonly number[],
  timesS: readonly number[],
): OutputAnalysis {
  const base = output.base;
  const threshold = Math.max((output.hi - output.lo) * 0.01, 1e-6);

  let peak = 0;
  let peakAtS = 0;
  let arrivalS: number | null = null;
  let outOfSpecS = 0;

  series.forEach((value, index) => {
    const delta = value - base;
    if (Math.abs(delta) > Math.abs(peak)) {
      peak = delta;
      peakAtS = timesS[index] ?? 0;
    }
    if (arrivalS === null && Math.abs(delta) > threshold) arrivalS = timesS[index] ?? 0;
    /*
      Cada ponto gravado vale os 5 s dele, inclusive o último.

      Então um cenário fora de especificação de ponta a ponta soma horizonte +
      5 s, e não o horizonte redondo. É a resolução da gravação aparecendo na
      conta; arredondar para baixo esconderia justamente o caso em que a saída
      ainda está fora quando o horizonte acaba.
    */
    if (value < output.lo || value > output.hi) outOfSpecS += RECORD_EVERY_S;
  });

  const last = series.at(-1) ?? base;
  const finalDelta = last - base;
  const moved = Math.abs(peak) > threshold;

  /*
    Estabilização: de trás para a frente, o último ponto que ainda estava longe.

    A banda é 5 % do pico, com o limiar de "se mexeu" como piso — num cenário em
    que a saída mal se move, 5 % do pico é ruído de arredondamento e a conta
    devolveria um instante aleatório. Varrer de trás é o que responde a pergunta
    certa: não "quando entrou na banda pela primeira vez", que uma oscilação
    satisfaz cedo demais, e sim "a partir de quando ficou".
  */
  let settledAtS: number | null = null;
  if (moved) {
    const band = Math.max(Math.abs(peak) * 0.05, threshold);
    settledAtS = 0;
    for (let i = series.length - 1; i >= 0; i -= 1) {
      if (Math.abs((series[i] ?? base) - last) > band) {
        settledAtS = timesS[Math.min(i + 1, series.length - 1)] ?? 0;
        break;
      }
    }
  }

  return { peak, peakAtS, arrivalS, outOfSpecS, finalDelta, settledAtS, moved };
}

/** O valor de uma série gravada no instante `t`, em segundos. */
export function valueAtS(series: readonly number[], t: number): number {
  const index = Math.min(series.length - 1, Math.max(0, Math.round(t / RECORD_EVERY_S)));
  return series[index] ?? 0;
}
