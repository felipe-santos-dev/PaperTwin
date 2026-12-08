import type { Alarm, GradeChange, Round, SetpointChange, WebBreak } from '@mp1/shared';
import { processVariable } from '@mp1/shared';

import type { ReelHold } from '../../api/fixtures';
import { hhmm, num } from '../../ui/format';
import { tagScale } from '../../ui/tagScale';
import type { ReelView, ShiftDetail, ShiftView } from '../../api/process';
import { valueAt, type Point } from '../../ui/chart/series';
import type { EventKind } from '../../ui/EventMarker';

/**
 * As contas da tela de Turno, separadas do desenho para poderem ser testadas.
 *
 * Tudo aqui sai de resposta real da API, menos o que vem marcado `illustrative`
 * — as bobinas paradas e o alarme da cola, que são o cenário fixo.
 */

export { seriesOf, valueAt, type Point } from '../../ui/chart/series';

export const SHIFT_MS = 8 * 3_600_000;
export const PRODUCTION_TAG = 'XI-0001';
export const SPEED_TAG = 'SIC-1104';

/** Meta de refugo do placar, em %. Meta do design, não medição. */
export const SCRAP_TARGET_PCT = 5;
/** Faixa de referência da eficiência de tempo, em %. Meta do design, não medição. */
export const EFFICIENCY_BAND: readonly [number, number] = [91, 95];

export interface Window {
  readonly from: number;
  readonly to: number;
}

/** A janela do turno: do início ao fim previsto, que é o início + 8 h. */
export function shiftWindow(shift: ShiftView): Window {
  const from = Date.parse(shift.startedAt);
  return { from, to: shift.endedAt ? Date.parse(shift.endedAt) : from + SHIFT_MS };
}

/**
 * Integra uma vazão em t/h no tempo: a produção acumulada em toneladas.
 *
 * Trapézios entre os pontos da série, a partir de `from` e até `to`. A curva
 * sai com um ponto por amostra, e por isso anda durante a bobina em curso — não
 * espera a bobina fechar para subir, como a soma dos pesos faria.
 */
export function accumulate(series: readonly Point[], from: number, to: number): Point[] {
  const inside = series.filter((p) => p.t > from && p.t < to);
  const start = valueAt(series, from);
  const end = valueAt(series, to);
  const points: Point[] = [
    ...(start === null ? [] : [{ t: from, v: start }]),
    ...inside,
    ...(end === null ? [] : [{ t: to, v: end }]),
  ];

  const out: Point[] = [];
  let total = 0;
  points.forEach((p, i) => {
    const prev = points[i - 1];
    if (prev) total += ((prev.v + p.v) / 2) * ((p.t - prev.t) / 3_600_000);
    out.push({ t: p.t, v: total });
  });
  return out;
}

export interface FaixaDeBobina {
  readonly reel: ReelView;
  /** O começo visível, já recortado na janela. */
  readonly from: number;
  readonly to: number;
  /** Em formação de verdade: sem fim registrado **e** sem bobina depois dela. */
  readonly aberta: boolean;
}

/**
 * As pastilhas de bobina da linha do tempo, uma por bobina e sem sobreposição.
 *
 * ## O que estava errado
 *
 * A faixa desenhava cada bobina de `startedAt` a `endedAt`, presos à janela.
 * Quem começou antes do início da janela vai parar no mesmo lugar — a borda
 * esquerda —, e o rótulo de cada pastilha fica no começo dela: três bobinas
 * presas na borda escreviam três rótulos no mesmo ponto. A captura do Turno
 * mostrava "44785 · rebaixada", que é "4478", "4485" e o rótulo de uma
 * terceira, impressos um por cima do outro.
 *
 * Três bobinas chegam à borda porque uma delas **não tem fim**: o instantâneo
 * tem a 4478, aberta no turno A, e a 4489, aberta no turno B. Uma bobina sem
 * `endedAt` era desenhada até agora, e a do turno A atravessava o turno
 * inteiro por baixo de todas as outras.
 *
 * ## A regra
 *
 * Uma bobina termina onde a seguinte começa. É o que a enroladeira faz: o
 * papel não para entre uma e outra, a troca é o fim de uma e o começo da
 * próxima. Só a última da fila fica em formação até agora — e aí "aberta"
 * quer dizer aberta mesmo. Com isso duas pastilhas nunca ocupam o mesmo
 * instante, e nenhum rótulo cai em cima de outro.
 *
 * Uma bobina que acabou antes da janela, ou que começa depois dela, não rende
 * pastilha nenhuma.
 */
export function faixasDeBobina(
  reels: readonly ReelView[],
  window: Window,
  now: number,
): FaixaDeBobina[] {
  const ordenadas = [...reels].sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt));

  return ordenadas
    .map((reel, index) => {
      const comeco = Date.parse(reel.startedAt);
      const seguinte = ordenadas[index + 1];
      const fim = reel.endedAt
        ? Date.parse(reel.endedAt)
        : seguinte
          ? Date.parse(seguinte.startedAt)
          : now;

      return {
        reel,
        from: Math.max(window.from, comeco),
        to: Math.min(window.to, now, fim),
        aberta: reel.endedAt === null && seguinte === undefined,
      };
    })
    .filter((faixa) => faixa.to > faixa.from);
}

export interface Production {
  /** Acumulado do início da janela coberta até a leitura, em t. */
  readonly accumulated: Point[];
  readonly nowT: number;
  /** Meta do turno: o alvo de XI-0001 vezes as 8 h. */
  readonly goalT: number;
  /** Onde a meta estaria agora, se o ritmo fosse o do alvo. */
  readonly paceT: number;
  /** O fim do turno no ritmo da última hora. */
  readonly projectedT: number;
  /**
   * De quando o acumulado vale, de verdade.
   *
   * É `window.from` quando o arquivo cobre o turno inteiro, e o primeiro
   * instante arquivado quando não cobre. Ver `coveredFrom` abaixo.
   */
  readonly coveredFrom: number;
  /** Quanto do turno ficou sem arquivo, em ms. `0` quando não falta nada. */
  readonly gapMs: number;
}

/**
 * De onde a série realmente começa dentro da janela pedida.
 *
 * O teto de retomada da simulação é de quatro horas (`MAX_CATCHUP_TICKS`): se
 * ninguém abriu a tela desde o início do turno, o arquivo não tem as primeiras
 * horas dele, e a série chega começando no meio. O turno continua sendo de
 * 14:00 às 22:00 — o que falta é arquivo, não produção.
 *
 * Integrar daí até agora e chamar isso de "produção do turno" é a parte que
 * mentia: às 20:00, com arquivo desde as 16:00, o acumulado mostrava quatro
 * horas de papel e o ritmo da meta cobrava seis. A diferença não era atraso da
 * máquina, era buraco no arquivo — e o placar culpava o turno por ela.
 */
export function coveredFrom(series: readonly Point[], window: Window): number {
  const first = series[0];
  if (!first) return window.to;
  return Math.max(window.from, Math.min(first.t, window.to));
}

export function production(series: readonly Point[], window: Window, now: number): Production {
  const target = processVariable(PRODUCTION_TAG)?.target ?? 0;
  const until = Math.min(now, window.to);
  const from = Math.min(coveredFrom(series, window), until);
  const accumulated = accumulate(series, from, until);
  const nowT = accumulated.at(-1)?.v ?? 0;

  const hourAgo = Math.max(from, until - 3_600_000);
  const lastHour = accumulate(series, hourAgo, until).at(-1)?.v ?? 0;
  const rate = until > hourAgo ? lastHour / ((until - hourAgo) / 3_600_000) : target;

  return {
    accumulated,
    nowT,
    goalT: target * ((window.to - window.from) / 3_600_000),
    // o ritmo cobra o tempo que o acumulado mediu, e não o tempo que passou
    paceT: target * ((until - from) / 3_600_000),
    projectedT: nowT + rate * Math.max(0, (window.to - until) / 3_600_000),
    coveredFrom: from,
    gapMs: Math.max(0, from - window.from),
  };
}

/**
 * Eficiência de tempo: tempo produzindo sobre tempo decorrido, em %.
 *
 * O painel sempre disse "tempo produzindo / tempo calendário" no título, mas
 * mostrava o número que a API chama de `efficiencyPct` — produção realizada
 * sobre a nominal, presa em 100 por um `Math.min`. Com a máquina em regime, a
 * razão de produção empata com a nominal e o teto a devolve exatamente 100,0 %;
 * uma quebra de 22 min no turno não aparecia em lugar nenhum do placar, que é
 * justamente o que a eficiência de **tempo** existe para mostrar.
 *
 * A conta é a do painel: o tempo decorrido do turno menos o tempo de folha
 * quebrada, sobre o tempo decorrido. As quebras são as do turno, e a duração de
 * cada uma é a que a linha do tempo desenha — a mesma fonte, para o número e o
 * desenho não discordarem.
 */
export function timeEfficiencyPct(elapsedMin: number, breakMinutes: number): number {
  if (elapsedMin <= 0) return 0;
  const producing = Math.max(0, elapsedMin - breakMinutes);
  return Math.min(100, (producing / elapsedMin) * 100);
}

/** Duração de uma quebra em ms; quebra em andamento conta até `now`. */
export function breakMs(item: WebBreak, now: number): number {
  return Math.max(0, (item.endedAt ? Date.parse(item.endedAt) : now) - Date.parse(item.startedAt));
}

export interface Scrap {
  readonly pct: number;
  readonly segregatedT: number;
  readonly breakT: number;
  readonly grossT: number;
}

/**
 * Refugo = (bobinas segregadas + papel ao pulper nas quebras) / produção bruta.
 *
 * O papel das quebras é a duração de cada uma vezes a produção instantânea logo
 * antes de ela começar: é o que a máquina estava fazendo e foi para o pulper. A
 * produção bruta é o acumulado de XI-0001 mais esse papel, porque durante a
 * quebra a produção instantânea cai e o integrado não o conta.
 */
export function scrap(
  reels: readonly ReelView[],
  breaks: readonly WebBreak[],
  series: readonly Point[],
  producedT: number,
  now: number,
): Scrap {
  const segregatedT = reels
    .filter((reel) => reel.disposition === 'segregada')
    .reduce((total, reel) => total + (reel.weightT ?? 0), 0);
  const breakT = breaks.reduce((total, item) => {
    const before = valueAt(series, Date.parse(item.startedAt) - 60_000) ?? 0;
    return total + before * (breakMs(item, now) / 3_600_000);
  }, 0);
  const grossT = producedT + breakT;
  return {
    pct: grossT > 0 ? ((segregatedT + breakT) / grossT) * 100 : 0,
    segregatedT,
    breakT,
    grossT,
  };
}

/* ------------------------------------------------------------------ eventos */

export interface TimelineEvent {
  readonly id: string;
  readonly kind: EventKind;
  readonly t: number;
  /** Texto curto ao lado do símbolo. */
  readonly short: string;
  /** Dado fixo do cenário, não leitura da API. */
  readonly illustrative: boolean;
  readonly title: string;
  readonly meta: string;
  /**
   * De onde o evento veio, para a coluna "Origem" do registro.
   *
   * É quem registrou, não o sistema que guardou: o setpoint traz quem escreveu,
   * a ronda traz o inspetor, e o que ninguém assina traz a área responsável.
   */
  readonly source: string;
  /** A TAG que o detalhe mostra numa barra de faixa, quando há. */
  readonly tag: string | null;
  readonly value: number | null;
  readonly reel: number | null;
  /** Fim do evento, para as quebras: a faixa vertical vai do início ao fim. */
  readonly end: number | null;
}

const LIMIT_TEXT: Readonly<Record<string, string>> = {
  LL: 'abaixo de LL',
  L: 'abaixo de L',
  H: 'acima de H',
  HH: 'acima de HH',
};

/** O nome de um alarme como o operador o lê: variável e limite. */
export function alarmText(alarm: Alarm): string {
  const name = tagScale(alarm.tag)?.name ?? alarm.tag;
  return `${name} · ${LIMIT_TEXT[alarm.limit] ?? alarm.limit}`;
}

export interface EventSources {
  readonly window: Window;
  readonly now: number;
  readonly breaks: readonly WebBreak[];
  readonly grades: readonly GradeChange[];
  readonly setpoints: readonly SetpointChange[];
  readonly alarms: readonly Alarm[];
  readonly fixedAlarms: readonly Alarm[];
  readonly holds: readonly ReelHold[];
  /** As rondas do turno: cada início e cada conclusão é um evento. */
  readonly rounds?: readonly Round[];
}

const minutes = (ms: number) => `${String(Math.round(ms / 60_000))} min`;

/**
 * Os eventos da janela, de todas as fontes, em ordem de tempo.
 *
 * Um alarme entra uma vez por TAG e instante — o H e o HH que a mesma leitura
 * dispara são um evento só para quem olha a linha do tempo.
 */
export function timelineEvents(src: EventSources): TimelineEvent[] {
  const inside = (t: number) => t >= src.window.from && t <= Math.min(src.now, src.window.to);
  const out: TimelineEvent[] = [];

  for (const item of src.breaks) {
    const t = Date.parse(item.startedAt);
    if (!inside(t)) continue;
    const ms = breakMs(item, src.now);
    out.push({
      id: `quebra:${item.id}`,
      kind: 'quebra',
      t,
      short: `Quebra ${minutes(ms)}`,
      illustrative: false,
      title: `Quebra de folha · ${item.section}`,
      meta: `${item.endedAt ? minutes(ms) : 'em andamento'} · ${item.probableCause}`,
      source: 'Operação',
      tag: null,
      value: null,
      reel: null,
      end: item.endedAt ? Date.parse(item.endedAt) : src.now,
    });
  }

  for (const item of src.grades) {
    const t = Date.parse(item.startedAt);
    if (!inside(t)) continue;
    out.push({
      id: `gramatura:${item.id}`,
      kind: 'gramatura',
      t,
      short: `${String(item.fromGsm)}→${String(item.toGsm)}`,
      illustrative: false,
      title: `Troca de gramatura ${String(item.fromGsm)} → ${String(item.toGsm)} g/m²`,
      meta:
        item.affectedReels.length > 0
          ? `bobinas afetadas: ${item.affectedReels.join(', ')}`
          : 'nenhuma bobina afetada',
      source: 'Produção',
      tag: null,
      value: null,
      reel: item.affectedReels[0] ?? null,
      end: null,
    });
  }

  for (const item of src.setpoints) {
    const t = Date.parse(item.changedAt);
    if (!inside(t)) continue;
    out.push({
      id: `setpoint:${item.id}`,
      kind: 'setpoint',
      t,
      short: `${item.tag} SP`,
      illustrative: false,
      title: `${item.tag} · SP ${fmt(item.previousValue)} → ${fmt(item.newValue)} ${item.unit}`,
      meta: `${item.changedBy} · ${item.reason}`,
      source: item.changedBy,
      tag: item.tag,
      value: item.newValue,
      reel: null,
      end: null,
    });
  }

  const seen = new Set<string>();
  const alarms = [
    ...src.alarms.map((alarm) => ({ alarm, fixed: false })),
    ...src.fixedAlarms.map((alarm) => ({ alarm, fixed: true })),
  ];
  for (const { alarm, fixed } of alarms) {
    const t = Date.parse(alarm.raisedAt);
    const key = `${alarm.tag}@${String(Math.round(t / 60_000))}`;
    if (!inside(t) || seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: `alarme:${alarm.id}`,
      kind: 'alarme',
      t,
      short: alarm.tag,
      illustrative: fixed,
      title: alarmText(alarm),
      meta: `pior valor ${fmt(alarm.peakValue)} · limite ${fmt(alarm.threshold)} · ${alarm.state}`,
      source: 'Operação',
      tag: alarm.tag,
      value: alarm.peakValue,
      reel: null,
      end: null,
    });
  }

  for (const hold of src.holds) {
    const t = Date.parse(hold.since);
    if (!inside(t)) continue;
    const held = hold.status === 'retida';
    out.push({
      id: `bobina:${String(hold.reelNumber)}`,
      kind: 'bobina',
      t,
      short: held ? `${String(hold.reelNumber)} retida` : `${String(hold.reelNumber)} Cobb`,
      illustrative: true,
      title: held
        ? `Bobina ${String(hold.reelNumber)} retida para reteste`
        : `Bobina ${String(hold.reelNumber)} em avaliação`,
      meta: hold.reason,
      source: 'Laboratório',
      tag: hold.tag,
      value: hold.value,
      reel: hold.reelNumber,
      end: null,
    });
  }

  /**
   * A ronda entra duas vezes: quando começa e quando termina.
   *
   * São dois fatos diferentes para quem lê o registro — "o inspetor saiu" e "o
   * inspetor voltou, com tantos achados" —, e é o que o protótipo mostra nas
   * duas linhas de ronda do registro de eventos.
   */
  for (const round of src.rounds ?? []) {
    const started = Date.parse(round.startedAt);
    if (inside(started)) {
      out.push({
        id: `ronda:${round.id}:inicio`,
        kind: 'ronda',
        t: started,
        short: 'Ronda',
        illustrative: false,
        title: `Ronda iniciada · ${String(round.points.length)} ${round.points.length === 1 ? 'ponto' : 'pontos'}`,
        meta: `${round.inspector} · início ${hhmm(round.startedAt)}`,
        source: round.inspector,
        tag: null,
        value: null,
        reel: null,
        end: null,
      });
    }
    const finished = round.finishedAt ? Date.parse(round.finishedAt) : null;
    if (finished !== null && inside(finished)) {
      const flagged = round.points.filter(
        (point) => point.noise !== 'normal' || point.leak !== 'nenhum',
      );
      out.push({
        id: `ronda:${round.id}:fim`,
        kind: 'ronda',
        t: finished,
        short: 'Ronda ✓',
        illustrative: false,
        title:
          flagged.length === 0
            ? 'Ronda concluída · nenhum achado'
            : `Ronda concluída · ${String(flagged.length)} ${flagged.length === 1 ? 'achado' : 'achados'}`,
        meta:
          flagged.length === 0
            ? `${round.inspector} · todos os pontos normais`
            : `${round.inspector} · ${flagged.map((point) => point.assetTag).join(', ')}`,
        source: round.inspector,
        tag: null,
        value: null,
        reel: null,
        end: null,
      });
    }
  }

  return out.sort((a, b) => a.t - b.t);
}

/** Quantos eventos de cada tipo, para a legenda. */
export function eventCounts(events: readonly TimelineEvent[]): Record<EventKind, number> {
  const counts: Record<EventKind, number> = {
    quebra: 0,
    gramatura: 0,
    alarme: 0,
    setpoint: 0,
    bobina: 0,
    ronda: 0,
  };
  for (const event of events) counts[event.kind] += 1;
  return counts;
}

/**
 * A linha de cada marcador, para os rótulos não se sobreporem.
 *
 * Cada evento vai para a primeira linha em que o rótulo cabe depois do anterior
 * daquela linha. `width` é a largura estimada do rótulo em px.
 *
 * ## Quando não cabe em linha nenhuma
 *
 * Antes, o evento era empurrado para a linha que terminava mais cedo — que é a
 * que **menos** se sobrepõe, não uma que não se sobreponha. Com quatro alarmes
 * no mesmo minuto, era isso que punha "VI-5123B" por cima de "VE-5123B" na
 * linha do tempo, ilegíveis os dois.
 *
 * Agora a resposta é `null`, e quem desenha mostra só o símbolo do evento: o
 * traço vertical continua marcando a hora, o clique continua abrindo o
 * detalhe, e o rótulo que não cabia some em vez de cobrir o do vizinho. Um
 * rótulo a menos é uma informação a menos; dois rótulos sobrepostos são duas.
 */
export function lanes(
  items: readonly { readonly x: number; readonly width: number }[],
  count = 4,
): (number | null)[] {
  const ends: number[] = Array.from({ length: count }, () => -Infinity);
  return items.map(({ x, width }) => {
    const lane = ends.findIndex((end) => x >= end + 8);
    if (lane === -1) return null;
    ends[lane] = x + width;
    return lane;
  });
}

/* ----------------------------------------------------- comparação de turnos */

export interface ShiftScore {
  readonly id: string;
  /** `15/06 B`: o dia de operação e a letra. */
  readonly label: string;
  /** O turno que a tela mostra, que é o que a comparação quer destacar. */
  readonly current: boolean;
  readonly productionT: number;
  readonly efficiencyPct: number;
  readonly scrapPct: number;
  readonly breaks: number;
}

/**
 * O placar de um turno **nos primeiros `minutes` minutos dele**.
 *
 * É o recorte que faz a comparação ser justa, e é o ponto todo do bloco: às
 * 18:00 o turno em curso tem 240 min e o de ontem tem 480, e comparar 189 t com
 * 371 t não diz nada sobre quem está indo melhor. Cortados no mesmo minuto, os
 * quatro números respondem à pergunta que alguém faz de verdade — "estamos
 * acima ou abaixo do que este turno costuma fazer até esta hora".
 *
 * As quatro contas saem do detalhe do turno, e **são as mesmas para os quatro**,
 * inclusive para o em curso:
 *
 * - **produção**: a massa das bobinas que *fecharam* dentro da janela. Não é a
 *   integral de XI-0001 que o indicador de cima usa — um turno encerrado não
 *   tem mais série arquivada no historiador do instantâneo, e uma coluna com
 *   duas contas diferentes seria pior que uma coluna com uma conta mais grossa.
 *   A diferença é a bobina em curso, que aqui não conta para ninguém.
 * - **eficiência de tempo**: o mesmo `timeEfficiencyPct` do indicador.
 * - **refugo**: a massa segregada sobre a massa fechada. Sem a série não há
 *   como estimar o papel que foi ao pulper na quebra, e inventá-lo seria pior.
 * - **quebras**: as que começaram dentro da janela.
 */
export function shiftScore(
  detail: ShiftDetail,
  minutes: number,
  /**
   * O id do turno que a tela está mostrando.
   *
   * É isto, e não `endedAt === null`, que define o turno em curso aqui. No
   * instantâneo de demonstração **os dois** turnos vêm com `endedAt` nulo — a
   * simulação nunca fechou o turno A —, e pela ausência de fim os dois seriam
   * "em curso", os dois ficariam azuis e a comparação perderia o seu ponto de
   * referência. O turno em curso é um só: o do cabeçalho da tela.
   */
  currentId: string,
): ShiftScore {
  const from = Date.parse(detail.shift.startedAt);
  const cut = from + minutes * 60_000;

  const closed = detail.reels.filter((reel) => {
    const end = reel.endedAt ? Date.parse(reel.endedAt) : null;
    return end !== null && end <= cut;
  });
  const productionT = closed.reduce((total, reel) => total + (reel.weightT ?? 0), 0);
  const segregatedT = closed
    .filter((reel) => reel.disposition === 'segregada')
    .reduce((total, reel) => total + (reel.weightT ?? 0), 0);

  const breaks = detail.webBreaks.filter((item) => {
    const start = Date.parse(item.startedAt);
    return start >= from && start <= cut;
  });
  const breakMinutes =
    breaks.reduce((total, item) => {
      const start = Date.parse(item.startedAt);
      const end = item.endedAt ? Math.min(cut, Date.parse(item.endedAt)) : cut;
      return total + Math.max(0, end - start);
    }, 0) / 60_000;

  const date = new Date(detail.shift.operationDate);
  const day = Number.isNaN(date.getTime())
    ? detail.shift.operationDate
    : `${String(date.getUTCDate()).padStart(2, '0')}/${String(date.getUTCMonth() + 1).padStart(2, '0')}`;

  return {
    id: detail.shift.id,
    label: `${day} ${detail.shift.letter}`,
    current: detail.shift.id === currentId,
    productionT,
    efficiencyPct: timeEfficiencyPct(minutes, breakMinutes),
    scrapPct: productionT > 0 ? (segregatedT / productionT) * 100 : 0,
    breaks: breaks.length,
  };
}

/* ------------------------------------------------------- bobinas do turno */

export interface ReelTally {
  readonly closed: number;
  readonly held: number;
  readonly downgraded: number;
  readonly segregated: number;
}

/** Quantas bobinas o turno fechou, e em que destino elas pararam. */
export function reelTally(reels: readonly ReelView[], holds: readonly ReelHold[]): ReelTally {
  const closed = reels.filter((reel) => reel.endedAt !== null);
  const numbers = new Set(closed.map((reel) => reel.number));
  return {
    closed: closed.length,
    held: holds.filter((hold) => hold.status === 'retida' && numbers.has(hold.reelNumber)).length,
    downgraded: closed.filter((reel) => reel.disposition === 'rebaixada').length,
    segregated: closed.filter((reel) => reel.disposition === 'segregada').length,
  };
}

/**
 * Número de evento, pelas casas que a grandeza pede.
 *
 * Passa pelo `num` do `format.ts` em vez de chamar `toLocaleString` aqui:
 * `maximumFractionDigits` deixa "4,5" e "4,50" conviverem na mesma coluna
 * conforme o valor, e é o `format.ts` que decide isso num lugar só.
 */
function fmt(value: number): string {
  const digits = Math.abs(value) >= 100 ? 0 : Math.abs(value) >= 10 ? 1 : 2;
  return num(value, digits);
}
