import { processVariable } from '../../process/catalog';

/**
 * O catálogo do simulador de cenários: o que se mexe e o que se olha.
 *
 * Não é o catálogo do processo — aquele tem 147 variáveis e serve ao gêmeo que
 * roda sozinho. Este é o recorte do simulador: as dezesseis entradas que alguém
 * move num cenário e as doze saídas em que o efeito aparece. Um recorte, e não
 * um catálogo paralelo: nome, unidade e faixa vêm do catálogo do processo
 * sempre que ele tem a variável, e o que está escrito aqui é só o que ele não
 * tem — o tipo da entrada, o passo do controle, o ponto de operação e os
 * limites de especificação da saída.
 *
 * ## Por que o tipo da entrada importa
 *
 * - `sp` é setpoint de malha: mexer nele é pedir à malha que leve a variável
 *   para outro lugar, e só tem efeito com as malhas em automático.
 * - `mv` é atuador: a válvula, o vapor, a carga. Em automático, a MV de uma
 *   malha fechada não aceita mudança do usuário — quem manda nela é a malha.
 * - `dist` é perturbação: o que muda sem ninguém pedir, como a consistência da
 *   massa grossa. Ela não tem malha e vale nos dois modos.
 *
 * Sem essa distinção a tela não consegue dizer por que uma mudança não fez
 * nada, e "não fez nada" sem motivo é a pior resposta que um simulador dá.
 *
 * ## O ponto de operação
 *
 * As bases são a LISTA-BASE: 8 m de folha, 1.250 m/min, 75 g/m², umidade final
 * 4,8 %. Elas são o zero de tudo — as relações FOPDT trabalham em desvio, e uma
 * base errada desloca todas as curvas de uma vez.
 */

/** O que a entrada é, para o motor e para a tela. */
export type ScenarioInputKind = 'sp' | 'mv' | 'dist';

/** De onde vem a faixa declarada: da pesquisa/catálogo, ou estimada por nós. */
export type RangeSource = 'catálogo' | 'estimado';

export interface ScenarioInput {
  readonly tag: string;
  readonly name: string;
  readonly unit: string;
  /** Valor no ponto de operação; o zero dos desvios. */
  readonly base: number;
  readonly min: number;
  readonly max: number;
  /** Passo do controle na tela. */
  readonly step: number;
  /** Casas decimais ao mostrar o valor. */
  readonly decimals: number;
  readonly kind: ScenarioInputKind;
  /** Seção da máquina, para o mapa de propagação. */
  readonly section: string;
  /**
   * A malha que manda nesta entrada, quando ela é a MV de uma.
   *
   * Em automático o usuário não move uma MV de malha fechada: quem move é a
   * malha. A tela usa este campo para dizer isso em vez de aceitar a mudança e
   * descartá-la em silêncio.
   */
  readonly loop: ScenarioLoopId | null;
  /** A malha de que esta entrada é o setpoint, quando ela é um `sp`. */
  readonly setpointOf: ScenarioLoopId | null;
  readonly range: RangeSource;
}

export interface ScenarioOutput {
  readonly tag: string;
  readonly name: string;
  readonly unit: string;
  readonly base: number;
  /** Limite inferior de especificação (LIC). */
  readonly lo: number;
  /** Limite superior de especificação (LSC). */
  readonly hi: number;
  readonly decimals: number;
  readonly section: string;
  /** Se é propriedade final do papel — o que o cliente recebe. */
  readonly finalProperty: boolean;
}

export type ScenarioLoopId = 'gramatura' | 'umidade';

export interface ScenarioLoop {
  readonly id: ScenarioLoopId;
  readonly name: string;
  /** Variável de processo: o que a malha controla. */
  readonly pv: string;
  /** TAG do setpoint, que é uma entrada do catálogo. */
  readonly sp: string;
  /** Variável manipulada: o que a malha move. */
  readonly mv: string;
  /** λ da sintonia lambda, em segundos. */
  readonly lambdaS: number;
}

/**
 * As faixas que a pesquisa não dá, e que foram estimadas.
 *
 * Três entradas do protótipo não têm faixa no catálogo nem na LISTA-BASE: a
 * carga da prensa de sapata, a pressão da barra dosadora e o diferencial de
 * vapor entre faces. Os valores vêm do prompt da Fase 5, e ficam marcados
 * `estimado` para a tela poder dizer isso ao lado do controle — um cenário
 * montado sobre uma faixa inventada precisa dizer que a faixa é inventada.
 */
const ESTIMADAS = new Set(['WIC-401', 'PIC-604A', 'PDIC-702']);

interface InputSeed {
  readonly tag: string;
  readonly name: string;
  readonly unit: string;
  readonly base: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly decimals: number;
  readonly kind: ScenarioInputKind;
  readonly section: string;
  readonly loop?: ScenarioLoopId;
  readonly setpointOf?: ScenarioLoopId;
}

const INPUT_SEEDS: readonly InputSeed[] = [
  {
    tag: 'AIC-902-SP',
    name: 'Setpoint de gramatura',
    unit: 'g/m²',
    base: 75,
    min: 70,
    max: 82,
    step: 0.5,
    decimals: 1,
    kind: 'sp',
    section: 'qcs',
    setpointOf: 'gramatura',
  },
  {
    tag: 'AIC-903-SP',
    name: 'Setpoint de umidade final',
    unit: '%',
    base: 4.8,
    min: 4.0,
    max: 6.0,
    step: 0.05,
    decimals: 2,
    kind: 'sp',
    section: 'qcs',
    setpointOf: 'umidade',
  },
  {
    tag: 'SIC-1104',
    name: 'Velocidade da máquina',
    unit: 'm/min',
    base: 1250,
    min: 1200,
    max: 1300,
    step: 5,
    decimals: 0,
    kind: 'mv',
    section: 'acionamentos',
  },
  {
    tag: 'FIC-105',
    name: 'Vazão de massa grossa',
    unit: 'm³/h',
    base: 920,
    min: 650,
    max: 1250,
    step: 5,
    decimals: 0,
    kind: 'mv',
    section: 'preparo',
    loop: 'gramatura',
  },
  {
    tag: 'AIC-104',
    name: 'Consistência da massa grossa',
    unit: '%',
    base: 3.5,
    min: 3.0,
    max: 4.2,
    step: 0.01,
    decimals: 2,
    kind: 'dist',
    section: 'preparo',
  },
  {
    tag: 'FIC-106',
    name: 'Dosagem de PCC',
    unit: 'kg/t',
    base: 210,
    min: 150,
    max: 260,
    step: 5,
    decimals: 0,
    kind: 'mv',
    section: 'preparo',
  },
  {
    tag: 'FIC-109',
    name: 'Dosagem de polímero de retenção',
    unit: 'g/t',
    base: 250,
    min: 150,
    max: 450,
    step: 10,
    decimals: 0,
    kind: 'mv',
    section: 'preparo',
  },
  {
    tag: 'JIC-101',
    name: 'Energia específica de refino',
    unit: 'kWh/t',
    base: 55,
    min: 35,
    max: 85,
    step: 1,
    decimals: 0,
    kind: 'mv',
    section: 'preparo',
  },
  {
    tag: 'XHIC-202',
    name: 'Relação jato/tela',
    unit: '',
    base: 1.015,
    min: 0.96,
    max: 1.05,
    step: 0.005,
    decimals: 3,
    kind: 'mv',
    section: 'formação',
  },
  {
    tag: 'WIC-401',
    name: 'Carga da prensa de sapata',
    unit: 'kN/m',
    base: 1000,
    min: 700,
    max: 1300,
    step: 10,
    decimals: 0,
    kind: 'mv',
    section: 'prensas',
  },
  {
    tag: 'PIC-514',
    name: 'Vapor do grupo principal (G4)',
    unit: 'kPa',
    base: 230,
    min: 120,
    max: 350,
    step: 5,
    decimals: 0,
    kind: 'mv',
    section: 'pré-secagem',
  },
  {
    tag: 'AIC-601',
    name: 'Sólidos do amido',
    unit: '%',
    base: 9.5,
    min: 7,
    max: 12,
    step: 0.1,
    decimals: 1,
    kind: 'mv',
    section: 'speed sizer',
  },
  {
    tag: 'PIC-604A',
    name: 'Pressão da barra dosadora (topo)',
    unit: 'bar',
    base: 2.0,
    min: 1,
    max: 3,
    step: 0.05,
    decimals: 2,
    kind: 'mv',
    section: 'speed sizer',
  },
  {
    tag: 'PIC-711',
    name: 'Vapor da pós-secagem',
    unit: 'kPa',
    base: 130,
    min: 40,
    max: 250,
    step: 5,
    decimals: 0,
    kind: 'mv',
    section: 'pós-secagem',
    loop: 'umidade',
  },
  {
    tag: 'PDIC-702',
    name: 'Diferencial de vapor entre faces',
    unit: 'kPa',
    base: 20,
    min: 0,
    max: 60,
    step: 1,
    decimals: 0,
    kind: 'mv',
    section: 'pós-secagem',
  },
  {
    tag: 'WIC-801',
    name: 'Carga da calandra',
    unit: 'kN/m',
    base: 110,
    min: 40,
    max: 160,
    step: 2,
    decimals: 0,
    kind: 'mv',
    section: 'calandra',
  },
];

/**
 * O nome sai do catálogo do processo quando ele tem a TAG.
 *
 * Duas listas com o mesmo nome escrito à mão divergem — uma renomeia a variável
 * e a outra não, e aí a mesma TAG tem dois nomes em duas telas. O catálogo é a
 * fonte; o nome escrito aqui é só o que sobra para as TAGs que não estão nele
 * (os dois setpoints, que são entrada do simulador e não variável medida).
 */
function nameOf(seed: InputSeed): string {
  return processVariable(seed.tag)?.name ?? seed.name;
}

/**
 * A unidade, pela mesma regra do nome.
 *
 * Vale o mesmo argumento, e a `XHIC-202` é a prova de que ele não é teórico: o
 * catálogo diz `adim.` e a semente aqui tinha ficado com unidade vazia, o que
 * mostraria "1,015" sem dizer que é uma relação. Resolver pelo catálogo é o que
 * mantém as duas listas dizendo a mesma coisa.
 */
function unitOf(seed: InputSeed): string {
  return processVariable(seed.tag)?.unit ?? seed.unit;
}

export const SCENARIO_INPUTS: readonly ScenarioInput[] = Object.freeze(
  INPUT_SEEDS.map((seed) => ({
    tag: seed.tag,
    name: nameOf(seed),
    unit: unitOf(seed),
    base: seed.base,
    min: seed.min,
    max: seed.max,
    step: seed.step,
    decimals: seed.decimals,
    kind: seed.kind,
    section: seed.section,
    loop: seed.loop ?? null,
    setpointOf: seed.setpointOf ?? null,
    range: ESTIMADAS.has(seed.tag) ? ('estimado' as const) : ('catálogo' as const),
  })),
);

export const SCENARIO_OUTPUTS: readonly ScenarioOutput[] = Object.freeze([
  {
    tag: 'AIC-902',
    name: 'Gramatura · scanner final',
    unit: 'g/m²',
    base: 75,
    lo: 73.5,
    hi: 76.5,
    decimals: 2,
    section: 'qcs',
    finalProperty: true,
  },
  {
    tag: 'AIC-903',
    name: 'Umidade final',
    unit: '%',
    base: 4.8,
    lo: 4.3,
    hi: 5.3,
    decimals: 2,
    section: 'qcs',
    finalProperty: true,
  },
  {
    tag: 'AIC-905',
    name: 'Espessura',
    unit: 'µm',
    base: 102,
    lo: 98,
    hi: 106,
    decimals: 1,
    section: 'calandra',
    finalProperty: true,
  },
  {
    tag: 'AIC-904',
    name: 'Cinzas',
    unit: '%',
    base: 21,
    lo: 20,
    hi: 22,
    decimals: 2,
    section: 'qcs',
    finalProperty: true,
  },
  {
    tag: 'AI-907',
    name: 'Opacidade',
    unit: '%',
    base: 92,
    lo: 90,
    hi: 95,
    decimals: 2,
    section: 'qcs',
    finalProperty: true,
  },
  {
    tag: 'XI-606A',
    name: 'Pickup de amido (topo)',
    unit: 'g/m²',
    base: 1.8,
    lo: 1.5,
    hi: 2.1,
    decimals: 2,
    section: 'speed sizer',
    finalProperty: true,
  },
  {
    tag: 'LAB-1206',
    name: 'Tração MD',
    unit: 'kN/m',
    base: 5.2,
    lo: 4.8,
    hi: 5.8,
    decimals: 2,
    section: 'laboratório',
    finalProperty: true,
  },
  {
    tag: 'LAB-1206R',
    name: 'Razão de tração MD/CD',
    unit: '',
    base: 2.4,
    lo: 2.0,
    hi: 2.8,
    decimals: 2,
    section: 'laboratório',
    finalProperty: true,
  },
  {
    tag: 'LAB-1212',
    name: 'Curl',
    unit: 'mm',
    base: 0,
    lo: -5,
    hi: 5,
    decimals: 1,
    section: 'laboratório',
    finalProperty: true,
  },
  {
    tag: 'AIC-901',
    name: 'Umidade antes da colagem',
    unit: '%',
    base: 5.2,
    lo: 4.6,
    hi: 5.8,
    decimals: 2,
    section: 'pré-secagem',
    finalProperty: false,
  },
  {
    tag: 'AI-407',
    name: 'Teor seco após prensas',
    unit: '%',
    base: 50,
    lo: 47,
    hi: 53,
    decimals: 1,
    section: 'prensas',
    finalProperty: false,
  },
  {
    tag: 'AIC-306',
    name: 'Consistência da água branca',
    unit: '%',
    base: 0.22,
    lo: 0.12,
    hi: 0.35,
    decimals: 3,
    section: 'formação',
    finalProperty: false,
  },
]);

/**
 * As duas malhas que o simulador fecha.
 *
 * São as que têm scanner: gramatura e umidade final. As outras malhas da
 * máquina existem no catálogo, mas sem uma relação MV → PV medida não há como
 * sintonizar um PI honesto para elas — e um PI com ganho inventado produziria
 * uma resposta que parece medida e não é.
 */
export const SCENARIO_LOOPS: readonly ScenarioLoop[] = Object.freeze([
  {
    id: 'gramatura',
    name: 'Gramatura MD',
    pv: 'AIC-902',
    sp: 'AIC-902-SP',
    mv: 'FIC-105',
    lambdaS: 90,
  },
  {
    id: 'umidade',
    name: 'Umidade final',
    pv: 'AIC-903',
    sp: 'AIC-903-SP',
    mv: 'PIC-711',
    lambdaS: 45,
  },
]);

const INPUT_BY_TAG = new Map(SCENARIO_INPUTS.map((input) => [input.tag, input]));
const OUTPUT_BY_TAG = new Map(SCENARIO_OUTPUTS.map((output) => [output.tag, output]));
const LOOP_BY_ID = new Map(SCENARIO_LOOPS.map((loop) => [loop.id, loop]));

export function scenarioInput(tag: string): ScenarioInput | null {
  return INPUT_BY_TAG.get(tag) ?? null;
}

export function scenarioOutput(tag: string): ScenarioOutput | null {
  return OUTPUT_BY_TAG.get(tag) ?? null;
}

export function scenarioLoop(id: ScenarioLoopId): ScenarioLoop {
  const loop = LOOP_BY_ID.get(id);
  if (!loop) throw new Error(`Malha desconhecida: ${id}`);
  return loop;
}

/** A base de uma TAG, seja ela entrada ou saída. */
export function scenarioBase(tag: string): number | null {
  return INPUT_BY_TAG.get(tag)?.base ?? OUTPUT_BY_TAG.get(tag)?.base ?? null;
}
