import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  HORIZONS_S,
  RECORD_EVERY_S,
  runScenario,
  scenarioInput,
  scenarioOutput,
  SCENARIO_INPUTS,
  SCENARIO_LOOPS,
  SCENARIO_OUTPUTS,
  valueAtS,
  type LoopsMode,
  type ScenarioMove,
  type ScenarioResult,
} from '@mp1/shared/simulation/scenario';

/**
 * O cenário e o relógio dele.
 *
 * A Fase 5 tirou a conta da API e a pôs no navegador, e é aqui que isso passa a
 * valer: `runScenario` roda **sem rede**, dentro de um `useMemo`, e o resultado
 * inteiro — 721 instantes de cada série — já está na memória antes de a barra
 * de reprodução andar o primeiro quadro.
 *
 * ## Por que isso muda o desenho da tela
 *
 * A tela anterior pedia a previsão à API e esperava 320 ms desde a última
 * mexida para não mandar trinta pedidos enquanto alguém arrastava um controle.
 * Com o motor aqui dentro não há pedido nenhum para debouncear: a conta inteira
 * custa menos que um quadro, então arrastar o controle recalcula a cada pixel e
 * arrastar o cursor do tempo é só ler um índice de um vetor que já existe.
 *
 * É isso que torna a barra de reprodução possível. Um cursor que precisasse de
 * uma ida à rede por posição não seria uma barra de reprodução, seria uma fila.
 *
 * ## O relógio
 *
 * O relógio anda em **segundos do cenário**, não em quadros: cada quadro
 * pergunta quanto tempo de verdade passou e multiplica pela velocidade (10×,
 * 30× ou 90×). Assim a reprodução dura o mesmo em qualquer máquina, e uma
 * engasgada na renderização atrasa o desenho sem atrasar o relógio.
 */

/** As velocidades da barra: quantos segundos de cenário por segundo de relógio. */
export const SPEEDS = [10, 30, 90] as const;
export type Speed = (typeof SPEEDS)[number];

export type { LoopsMode, ScenarioMove, ScenarioResult };

export interface Cenario {
  readonly moves: readonly ScenarioMove[];
  readonly mode: LoopsMode;
  readonly horizonS: number;
  readonly result: ScenarioResult;
  /** Onde o cursor está, em segundos do cenário. */
  readonly cursorS: number;
  readonly playing: boolean;
  readonly speed: Speed;
  /**
   * O cenário fixado para comparar, ou `null`.
   *
   * É um resultado inteiro, congelado: a pessoa fixa o que está vendo, muda o
   * cenário e compara as duas curvas na mesma faixa. Guardar as mudanças em vez
   * do resultado obrigaria a rodar o motor duas vezes a cada quadro para
   * mostrar a mesma coisa — e o resultado já está pronto na mão.
   */
  readonly b: ScenarioResult | null;
  readonly setMoves: (next: readonly ScenarioMove[]) => void;
  readonly setMode: (next: LoopsMode) => void;
  readonly setHorizonS: (next: number) => void;
  readonly setCursorS: (next: number) => void;
  readonly setSpeed: (next: Speed) => void;
  readonly toggle: () => void;
  /** Fixa o resultado de agora como B, ou o apaga quando já há um. */
  readonly alternarB: () => void;
}

/** O horizonte com que a tela abre: 30 min, o do meio. */
export const HORIZONTE_INICIAL = HORIZONS_S[1];

/**
 * A mudança com que a tela abre.
 *
 * A tela nunca abre vazia — uma tela de simulação em branco pede que a pessoa
 * adivinhe o que digitar antes de descobrir o que a tela faz. A velocidade da
 * máquina é a escolha certa para essa primeira mudança porque ela é a única
 * entrada que chega a **todas** as seções: num cenário de abertura, o mapa de
 * propagação acende de ponta a ponta e a tela explica a si mesma.
 */
export function aberturaDoCenario(pedida: string | null = null): ScenarioMove[] {
  /*
    Quem chega por "Simular esta malha" abre com aquela malha.

    A TAG vem da outra tela, então ela pode não estar no recorte do cenário —
    são 16 entradas de 90 e tantas variáveis do processo. Quando não estiver,
    a tela cai na abertura de sempre em vez de abrir vazia: chegar aqui com um
    pedido e encontrar o nada é pior do que chegar e encontrar outra coisa
    funcionando, que ainda ensina o que a tela faz.
  */
  const escolhida = pedida === null ? null : scenarioInput(pedida);
  if (escolhida) {
    return [
      {
        tag: escolhida.tag,
        to: naGrade(escolhida, escolhida.base + (escolhida.max - escolhida.min) / 20),
        atS: 0,
      },
    ];
  }

  const velocidade = scenarioInput('SIC-1104');
  if (!velocidade) return [];
  return [{ tag: velocidade.tag, to: naGrade(velocidade, velocidade.base + 50), atS: 0 }];
}

/**
 * O valor na grade do controle deslizante da entrada.
 *
 * Sem isto a tela mostra dois números para a mesma mudança. A abertura de
 * "Simular esta malha" era `base + (max − min) / 20` arredondada nos decimais,
 * e isso ignora o `step`: para a FIC-106 (150 a 260, passo 5) ela dava **216**,
 * que não está na grade. O cartão escrevia "210 → 216" e o Δ dizia +6, o motor
 * simulava 216 e "Levar ao Processo" levava 216 — mas o `<input type="range">`
 * com `step={5}` desenha o cursor em **215**, porque o navegador encaixa o valor
 * na grade dele. Quem arrastasse um pixel para a direita e voltasse mudava o
 * cenário sem querer.
 *
 * O e2e da ida e volta foi quem pegou: ele lê o valor do controle e cobra que o
 * "Novo SP" do Processo seja o mesmo, e recebeu 215 contra 216. A conta é a do
 * navegador — a grade começa no `min`, não no `base` —, e o valor fica preso à
 * faixa, porque um passo inteiro pode passar do `max`.
 */
function naGrade(
  entrada: {
    readonly min: number;
    readonly max: number;
    readonly step: number;
    readonly decimals: number;
  },
  valor: number,
): number {
  const passos = Math.round((valor - entrada.min) / entrada.step);
  const naFaixa = Math.min(entrada.max, Math.max(entrada.min, entrada.min + passos * entrada.step));
  return Number(naFaixa.toFixed(entrada.decimals));
}

export function useCenario(loop: string | null = null): Cenario {
  const [moves, setMovesState] = useState<readonly ScenarioMove[]>(() => aberturaDoCenario(loop));
  const [mode, setModeState] = useState<LoopsMode>('automático');
  const [horizonS, setHorizonState] = useState<number>(HORIZONTE_INICIAL);
  const [cursorS, setCursorState] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<Speed>(30);
  const [b, setB] = useState<ScenarioResult | null>(null);

  /*
    A conta inteira, sem rede e sem espera.

    `runScenario` integra 1.800 passos de 1 s e devolve as 28 séries gravadas de
    5 em 5 s. O orçamento que a Fase 5 cobra em teste é de 30 ms para 60 min, e
    é por isso que isto pode morar num `useMemo` comum em vez de um efeito com
    estado de carregamento: a conta acaba dentro do mesmo quadro em que a pessoa
    soltou o controle.
  */
  const result = useMemo(() => runScenario({ moves, mode, horizonS }), [moves, mode, horizonS]);

  /*
    O resultado de agora, para o "Fixar como B" não depender da ordem do React.

    Se `alternarB` lesse `result` direto, ele teria `result` na lista de
    dependências e seria recriado a cada recálculo — e o botão, que é um
    comando e não um dado, mudaria de identidade a cada pixel de arrasto do
    controle. A referência guarda o último resultado sem entrar nessa conta.

    A escrita é num efeito, e não no corpo da função: escrever numa referência
    durante a renderização é o que o React proíbe (e o lint cobra), porque numa
    renderização descartada a referência ficaria apontando para um resultado que
    a tela nunca mostrou. O efeito roda depois de a tela existir, e isso é cedo
    o bastante — o clique no botão é um evento, e eventos vêm depois dos efeitos.
  */
  const resultRef = useRef(result);
  useEffect(() => {
    resultRef.current = result;
  }, [result]);

  const setMoves = useCallback((next: readonly ScenarioMove[]) => {
    setMovesState(next);
  }, []);

  const setMode = useCallback((next: LoopsMode) => {
    setModeState(next);
  }, []);

  /*
    Encurtar o horizonte não pode deixar o cursor fora do cenário.

    Quem está em 28:00 e troca para 10 min ficaria apontando para um instante
    que o resultado novo não tem, e toda leitura "no cursor" cairia no último
    ponto sem dizer por quê.
  */
  const setHorizonS = useCallback((next: number) => {
    setHorizonState(next);
    setCursorState((atual) => Math.min(atual, next));
    /*
      Trocar o horizonte apaga o B, como no protótipo.

      As duas séries passariam a ter comprimentos diferentes, e desenhar a B de
      30 min num eixo de 10 min a espicharia três vezes: a comparação diria que
      o cenário fixado é mais lento do que ele é. Apagar é o honesto — e é
      visível, porque o botão volta a dizer "Fixar como B".
    */
    setB(null);
  }, []);

  const setCursorS = useCallback((next: number) => {
    setCursorState((atual) => (Number.isFinite(next) ? next : atual));
  }, []);

  const alternarB = useCallback(() => {
    setB((atual) => (atual === null ? resultRef.current : null));
  }, []);

  const toggle = useCallback(() => {
    setPlaying((atual) => {
      // dar play no fim recomeça: parar no fim e não fazer nada é um botão morto
      if (!atual) setCursorState((c) => (c >= horizonS ? 0 : c));
      return !atual;
    });
  }, [horizonS]);

  /*
    O relógio anda em tempo de verdade, e não de quadro em quadro.

    Somar um passo fixo por quadro amarraria a duração da reprodução à taxa de
    quadros da máquina: a mesma simulação de 30 min levaria o dobro do tempo num
    monitor de 30 Hz. Aqui cada quadro mede quanto passou desde o anterior.
  */
  const quadro = useRef<number | null>(null);
  useEffect(() => {
    if (!playing) return;

    let anterior = performance.now();
    const passo = (agora: number) => {
      const dt = (agora - anterior) / 1000;
      anterior = agora;
      setCursorState((atual) => {
        const proximo = atual + dt * speed;
        if (proximo >= horizonS) {
          setPlaying(false);
          return horizonS;
        }
        return proximo;
      });
      quadro.current = requestAnimationFrame(passo);
    };

    quadro.current = requestAnimationFrame(passo);
    return () => {
      if (quadro.current !== null) cancelAnimationFrame(quadro.current);
      quadro.current = null;
    };
  }, [playing, speed, horizonS]);

  return {
    moves,
    mode,
    horizonS,
    result,
    cursorS,
    playing,
    speed,
    b,
    setMoves,
    setMode,
    setHorizonS,
    setCursorS,
    setSpeed,
    toggle,
    alternarB,
  };
}

/** Lê uma série no instante do cursor, interpolando entre dois pontos gravados. */
export function noCursor(series: readonly number[] | undefined, cursorS: number): number {
  if (!series || series.length === 0) return 0;
  return valueAtS(series, cursorS);
}

/** "12:30" a partir de segundos. */
export function relogio(segundos: number): string {
  const inteiro = Math.max(0, Math.round(segundos));
  const min = Math.floor(inteiro / 60);
  const seg = inteiro % 60;
  return `${String(min).padStart(2, '0')}:${String(seg).padStart(2, '0')}`;
}

/**
 * As seções da máquina, na ordem em que o papel passa por elas.
 *
 * A ordem não é enfeite: o mapa de propagação só conta a história certa se as
 * caixas estiverem na ordem do processo, porque é isso que faz o tempo de
 * chegada crescer da esquerda para a direita e a frente de propagação andar num
 * sentido só. Os identificadores são os mesmos que o catálogo do cenário usa em
 * `section`, e `acionamentos` fica de fora porque ele atravessa a máquina
 * inteira em vez de ser um lugar dela.
 */
/**
 * As nove seções do mapa, na ordem em que a folha as atravessa.
 *
 * `titulo` é o nome partido em duas linhas inteiras, para a caixa da fila, que
 * tem ~52 px de dentro a 1.280. Partir à mão, e não com `hyphens-auto`, porque
 * a hifenização automática quebra no meio da palavra — "Pre-paro",
 * "Pré-seca-gem" — e um nome assim não se lê de relance, que é o único jeito
 * de ler um mapa de nove caixas. Onde o nome já tem hífen de composição
 * ("Pré-secagem"), a quebra usa esse hífen, que é parte da palavra e não uma
 * hifenização.
 *
 * `Laboratório` é o único que não cabe nem numa linha nem em duas: são 49 px a
 * 9 px de corpo, contra os ~44 px úteis da caixa, e não há onde parti-lo sem
 * hifenizar. Vai como **"Lab."**, que é como a trilha lateral já chama aquela
 * tela — abreviatura que esta casa já usa, e não uma inventada aqui. O nome
 * inteiro continua no `aria-label` e no `title` do botão, então quem usa leitor
 * de tela e quem passa o mouse ouvem e veem "Laboratório".
 */
export const SECOES_DO_MAPA = [
  { id: 'preparo', label: 'Preparo', titulo: ['Preparo', ''] },
  { id: 'formação', label: 'Caixa e formação', titulo: ['Caixa e', 'formação'] },
  { id: 'prensas', label: 'Prensas', titulo: ['Prensas', ''] },
  { id: 'pré-secagem', label: 'Pré-secagem', titulo: ['Pré-', 'secagem'] },
  { id: 'speed sizer', label: 'Speed Sizer', titulo: ['Speed', 'Sizer'] },
  { id: 'pós-secagem', label: 'Pós-secagem', titulo: ['Pós-', 'secagem'] },
  { id: 'calandra', label: 'Calandra', titulo: ['Calandra', ''] },
  { id: 'qcs', label: 'QCS · enroladeira', titulo: ['QCS', 'enroladeira'] },
  { id: 'laboratório', label: 'Laboratório', titulo: ['Lab.', ''] },
] as const;

export type SecaoId = (typeof SECOES_DO_MAPA)[number]['id'];

/**
 * As seções do mapa que não têm variável medida no recorte do cenário.
 *
 * Sai do catálogo, e não de uma lista escrita à mão: o recorte mede o papel no
 * QCS, na calandra, no Speed Sizer e no laboratório, e mede o processo no fim da
 * formação (AIC-306), depois das prensas (AI-407) e no fim da pré-secagem
 * (AIC-901, o scanner 1). Essas sete seções têm quando o efeito chega. As que
 * sobram só acendem quando se mexe nelas, porque ali não há medidor para dizer
 * a hora — e **é só sobre elas** que a nota do mapa fala.
 *
 * A lista nasce do catálogo para não envelhecer: uma saída nova numa seção
 * calada a tira daqui sozinha, e a nota deixa de mentir sem ninguém lembrar.
 */
export const SECOES_SEM_MEDICAO: readonly SecaoId[] = Object.freeze(
  SECOES_DO_MAPA.map((secao) => secao.id).filter(
    (id) => !SCENARIO_OUTPUTS.some((output) => output.section === id),
  ),
);

/** O que uma caixa do mapa mostra de uma TAG, no instante do cursor. */
export interface LinhaDaSecao {
  readonly tag: string;
  readonly name: string;
  readonly unit: string;
  readonly decimals: number;
  /** Quanto está acima ou abaixo da base, agora. */
  readonly delta: number;
  /** Azul para o que entrou, violeta para o que a malha mexeu. */
  readonly papel: 'entrada' | 'malha' | 'saída';
}

export interface EstadoDaSecao {
  readonly id: SecaoId;
  /** O nome inteiro, para o `aria-label` e o `title` do botão. */
  readonly label: string;
  /** O nome partido em duas linhas inteiras, para caber na caixa da fila. */
  readonly titulo: readonly [string, string];
  /** Alguém mexeu numa variável desta seção. */
  readonly mexeu: boolean;
  /** O efeito já chegou aqui, em algum instante do cenário. */
  readonly chegou: boolean;
  /** Quando o efeito chegou nesta seção, em segundos; `null` se não chegou. */
  readonly chegadaS: number | null;
  /**
   * Alguma saída desta seção está fora da especificação **no instante do cursor**.
   *
   * No cursor, e não "em algum instante do cenário": a borda vermelha é uma
   * leitura do mesmo relógio que os números das linhas, e uma seção pintada de
   * vermelho no instante 00:15 por causa do que vai acontecer em 01:40 diz que o
   * papel já está ruim quando ele ainda está bom. O que vai acontecer, o mapa
   * conta no tempo de chegada e a frase conta no pico.
   */
  readonly foraDeEspec: boolean;
  /** Alguma saída desta seção sai da especificação em algum instante do cenário. */
  readonly foraNoHorizonte: boolean;
  /** Até 6 variáveis, as de maior efeito primeiro. */
  readonly linhas: readonly LinhaDaSecao[];
}

/** Quantas variáveis cabem numa caixa sem virar tabela. */
const LINHAS_POR_SECAO = 6;

/**
 * O estado de cada seção no instante do cursor.
 *
 * As três cores da legenda saem daqui, e cada uma responde a uma pergunta
 * diferente: "mexeu" é o que a pessoa fez, "chegou" é o que o modelo propagou e
 * "fora de especificação" é o que isso custa. Elas não são níveis de uma mesma
 * escala — uma seção pode ter sido mexida e estar fora de especificação ao
 * mesmo tempo —, então quem desenha escolhe a borda na ordem em que a legenda
 * as lista, da mais grave para a menos.
 *
 * **Tudo aqui é lido no instante do cursor**, inclusive o fora de especificação.
 * Era o que faltava: `outOfSpecS` conta o cenário inteiro, e a borda tirada dele
 * acendia vermelho no instante 00:15 por causa de um pico de 01:40 — a figura
 * contando o futuro como se fosse o presente, ao lado de um Δ que era o presente.
 * O que vai acontecer está no tempo de chegada, na frase e em `foraNoHorizonte`.
 */
export function estadoDasSecoes(
  result: ScenarioResult,
  moves: readonly ScenarioMove[],
  cursorS: number,
): readonly EstadoDaSecao[] {
  const mexidas = new Set(moves.map((move) => move.tag));
  const mvsDeMalha = new Set(SCENARIO_LOOPS.map((loop) => loop.mv));

  return SECOES_DO_MAPA.map(({ id, label, titulo }) => {
    const linhas: LinhaDaSecao[] = [];
    let chegadaS: number | null = null;
    let foraDeEspec = false;
    let foraNoHorizonte = false;
    let mexeu = false;

    for (const input of SCENARIO_INPUTS) {
      if (input.section !== id) continue;
      const serie = result.inputs[input.tag];
      if (!serie) continue;
      const delta = noCursor(serie, cursorS) - input.base;
      const foiMexida = mexidas.has(input.tag);
      if (foiMexida) mexeu = true;
      // uma MV que a malha move sozinha é ação de controle, e por isso violeta
      const papel = foiMexida || !mvsDeMalha.has(input.tag) ? 'entrada' : 'malha';
      if (foiMexida || Math.abs(delta) > 1e-9) linhas.push({ ...dados(input), delta, papel });
    }

    for (const output of SCENARIO_OUTPUTS) {
      if (output.section !== id) continue;
      const analise = result.analysis[output.tag];
      const serie = result.outputs[output.tag];
      if (!analise || !serie) continue;
      if (analise.moved) {
        const quando = analise.arrivalS;
        if (quando !== null && (chegadaS === null || quando < chegadaS)) chegadaS = quando;
      }
      if (analise.outOfSpecS > 0) foraNoHorizonte = true;
      const agora = noCursor(serie, cursorS);
      // a mesma leitura que vai para a linha: a borda não pode discordar do número
      if (agora < output.lo || agora > output.hi) foraDeEspec = true;
      const delta = agora - output.base;
      if (analise.moved) linhas.push({ ...dados(output), delta, papel: 'saída' });
    }

    linhas.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));

    return {
      id,
      label,
      titulo,
      mexeu,
      chegou: chegadaS !== null && cursorS >= chegadaS,
      chegadaS,
      foraDeEspec,
      foraNoHorizonte,
      linhas: linhas.slice(0, LINHAS_POR_SECAO),
    };
  });
}

function dados(item: {
  readonly tag: string;
  readonly name: string;
  readonly unit: string;
  readonly decimals: number;
}): { tag: string; name: string; unit: string; decimals: number } {
  return { tag: item.tag, name: item.name, unit: item.unit, decimals: item.decimals };
}

/**
 * A frente de propagação: até onde o efeito já chegou, no instante do cursor.
 *
 * Devolve o índice da última seção alcançada, ou −1 enquanto nada chegou. É o
 * que desenha a linha do papel andando durante a reprodução.
 */
export function frenteDaPropagacao(secoes: readonly EstadoDaSecao[], cursorS: number): number {
  let ultima = -1;
  secoes.forEach((secao, index) => {
    if (secao.chegadaS !== null && cursorS >= secao.chegadaS) ultima = index;
    if (secao.mexeu && ultima < index) ultima = index;
  });
  return ultima;
}

/** O intervalo de gravação, para quem precisa alinhar o cursor à grade. */
export { RECORD_EVERY_S, SCENARIO_INPUTS, SCENARIO_OUTPUTS, SCENARIO_LOOPS, scenarioOutput };
