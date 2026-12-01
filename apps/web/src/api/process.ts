import type { WhatIfOptions } from '@mp1/shared/simulation';

import type { WhatIfResponse } from './whatif';
import type {
  Alarm,
  BreakReplay,
  AlarmLimits,
  AlarmPriority,
  AlarmState,
  ArchiveReason,
  GradeChange,
  LabResult,
  MaintenanceNote,
  NotePriority,
  NoteStatus,
  NoteSuggestion,
  ProcessVariable,
  Round,
  SetpointChange,
  SuggestionStatus,
  WebBreak,
} from '@mp1/shared';

import { API_URL, ApiError, networkError } from './client';
import { coalesce } from './inflight';

/**
 * O cliente das rotas da Fase 5.
 *
 * Os tipos de resposta são **escritos aqui** e não importados da API, e isso é
 * de propósito: a web não depende do pacote do servidor. O que as duas
 * compartilham é `@mp1/shared`, onde estão as entidades do domínio — e as
 * respostas de rota são envelopes em volta delas, com `count`, `ts` e afins.
 *
 * Um pacote de tipos de rota gerado do OpenAPI resolveria isso de vez, e é
 * trabalho de outra fase; por ora o que impede as duas pontas de divergirem é o
 * teste de rota do lado do servidor, que valida a resposta contra o mesmo schema
 * que gera o documento.
 */

/** O próximo passo, quando a API não responde a uma leitura. */
const SAIDA_DA_API =
  'Confira se a API está no ar e tente de novo; sem ela, a página abre o instantâneo de demonstração.';

/** O próximo passo, quando a API não responde a uma escrita. */
const SAIDA_DA_ESCRITA =
  'A alteração não foi registrada. Confira se a API está no ar e tente de novo.';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  /**
   * Leitura é represada por URL; escrita, nunca.
   *
   * Dois `PUT` do mesmo setpoint são duas decisões de duas pessoas, e a
   * auditoria tem de registrar as duas. Só o `GET` — e o `GET` é o que não tem
   * `method` — é pergunta com uma resposta por instante. Ver `inflight.ts`.
   */
  const method = init?.method ?? 'GET';
  if (method !== 'GET') return fetchOnce<T>(path, init);
  return coalesce(
    path,
    (requestSignal) => fetchOnce<T>(path, { ...init, signal: requestSignal }),
    init?.signal ?? undefined,
  );
}

/**
 * A falha de rede tem tradução aqui também.
 *
 * Este arquivo tem o próprio `fetchOnce` — é a rota de processo, e não a de
 * ativos —, e era por ele que o "Failed to fetch" continuava chegando à tela
 * quando nem a API nem o instantâneo respondem. A tradução é a mesma de
 * `client.ts`: alvo e próximo passo. O `AbortError` passa intacto, porque
 * desistir não é falhar.
 */
async function fetchOnce<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, init);
  } catch (cause) {
    throw networkError(cause, `${API_URL}${path}`, SAIDA_DA_API);
  }

  if (!response.ok) {
    const detail = await response
      .json()
      .then((body: { message?: string }) => body.message)
      .catch(() => undefined);
    throw new ApiError(response.status, detail ?? `A API respondeu ${String(response.status)}`);
  }

  return (await response.json()) as T;
}

const query = (params: Record<string, string | number | boolean | undefined>): string => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) search.set(key, String(value));
  }
  return search.size > 0 ? `?${search.toString()}` : '';
};

const signalOf = (signal?: AbortSignal): RequestInit | undefined =>
  signal ? { signal } : undefined;

// ------------------------------------------------------------- processo

export interface TagValue {
  readonly tag: string;
  readonly value: number;
  readonly unit: string;
  readonly ts: string;
  readonly setpoint: number | null;
}

export interface ProcessValues {
  readonly ts: string;
  readonly count: number;
  readonly values: readonly TagValue[];
}

export function fetchProcessValues(
  filter: { area?: string; group?: string } = {},
  signal?: AbortSignal,
): Promise<ProcessValues> {
  return request<ProcessValues>(`/process/values${query(filter)}`, signalOf(signal));
}

export interface TagDetail {
  readonly variable: ProcessVariable;
  readonly value: TagValue | null;
  readonly writable: boolean;
  readonly notWritableBecause: string | null;
  readonly archived: boolean;
}

export function fetchTag(tag: string, signal?: AbortSignal): Promise<TagDetail> {
  return request<TagDetail>(`/process/tags/${encodeURIComponent(tag)}`, signalOf(signal));
}

/** Uma coluna do gráfico: quatro valores, para um pico curto não desaparecer. */
export interface PlotBucket {
  readonly bucketStart: string;
  readonly samples: number;
  readonly min: number;
  readonly max: number;
  readonly first: number;
  readonly last: number;
}

export interface ArchivedSample {
  readonly t: number;
  readonly v: number;
  readonly pointId: number;
  readonly reason: ArchiveReason;
}

export interface TagTrend {
  readonly tag: string;
  readonly unit: string;
  readonly from: string;
  readonly to: string;
  readonly bucketS: number;
  readonly buckets: readonly PlotBucket[];
  readonly before: ArchivedSample | null;
  readonly after: ArchivedSample | null;
  readonly timeWeightedAverage: number | null;
  readonly limits: AlarmLimits | null;
  readonly target: number | null;
}

export interface TrendQuery {
  readonly from?: Date;
  readonly to?: Date;
  readonly buckets?: number;
}

export function fetchTagTrend(
  tag: string,
  options: TrendQuery = {},
  signal?: AbortSignal,
): Promise<TagTrend> {
  return request<TagTrend>(
    `/process/tags/${encodeURIComponent(tag)}/trend${query({
      from: options.from?.toISOString(),
      to: options.to?.toISOString(),
      buckets: options.buckets,
    })}`,
    signalOf(signal),
  );
}

export interface SteamGroupView {
  readonly id: string;
  readonly label: string;
  readonly role: string | null;
  readonly section: string;
  readonly cylinders: readonly number[];
  readonly pressure: TagValue | null;
  readonly siphonDeltaP: TagValue | null;
  readonly condensateLevel: TagValue | null;
  readonly condensateNote: string | null;
  readonly division: { readonly source: string; readonly note: string };
  readonly tagMap: { readonly source: string; readonly note: string };
}

export function fetchSteamGroups(
  signal?: AbortSignal,
): Promise<{ ts: string; groups: readonly SteamGroupView[] }> {
  return request(`/process/steam-groups`, signalOf(signal));
}

/** O que a API devolve quando recusa uma escrita de setpoint. */
export interface SetpointRejection {
  readonly statusCode: number;
  readonly error: string;
  readonly message: string;
  readonly rejection: string | null;
  readonly min: number | null;
  readonly max: number | null;
}

export interface SetpointAccepted {
  readonly change: SetpointChange;
  readonly min: number | null;
  readonly max: number | null;
}

/**
 * Escreve um setpoint.
 *
 * A recusa **não** vira exceção: ela é resposta de domínio, com a faixa que a
 * tela precisa para corrigir o campo. Exceção fica para o que é falha — rede
 * caída, 500, tag que não existe.
 */
export async function writeSetpoint(
  tag: string,
  body: { value: number; reason: string; changedBy?: string },
  signal?: AbortSignal,
): Promise<{ ok: true; accepted: SetpointAccepted } | { ok: false; rejected: SetpointRejection }> {
  const url = `${API_URL}/process/tags/${encodeURIComponent(tag)}/setpoint`;
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      ...(signal ? { signal } : {}),
    });
  } catch (cause) {
    throw networkError(cause, url, SAIDA_DA_ESCRITA);
  }

  if (response.ok) {
    return { ok: true, accepted: (await response.json()) as SetpointAccepted };
  }

  if (response.status === 422) {
    return { ok: false, rejected: (await response.json()) as SetpointRejection };
  }

  const detail = await response
    .json()
    .then((payload: { message?: string }) => payload.message)
    .catch(() => undefined);
  throw new ApiError(response.status, detail ?? `A API respondeu ${String(response.status)}`);
}

/**
 * Pede a previsão à API.
 *
 * A recusa de domínio — tag fora do catálogo, horizonte alto, escrava de
 * cascata — vem como 400 com mensagem, e vira exceção aqui: diferente do
 * setpoint, não há campo para corrigir na tela, há uma frase para mostrar.
 */
export async function fetchWhatIf(
  body: WhatIfOptions,
  signal?: AbortSignal,
): Promise<WhatIfResponse> {
  const url = `${API_URL}/process/what-if`;
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      ...(signal ? { signal } : {}),
    });
  } catch (cause) {
    throw networkError(
      cause,
      url,
      'Sem a API, a previsão roda no navegador a partir do instantâneo; recarregue a página.',
    );
  }

  if (response.ok) return (await response.json()) as WhatIfResponse;

  const detail = await response
    .json()
    .then((payload: { message?: string }) => payload.message)
    .catch(() => undefined);
  throw new ApiError(response.status, detail ?? `A API respondeu ${String(response.status)}`);
}

// -------------------------------------------------------------- alarmes

export interface AlarmList {
  readonly count: number;
  readonly floodWindowS: number;
  readonly floodThreshold: number;
  readonly inFloodWindow: number;
  readonly flooding: boolean;
  readonly alarms: readonly Alarm[];
}

export interface AlarmQuery {
  readonly state?: AlarmState;
  readonly priority?: AlarmPriority;
  readonly tag?: string;
  readonly needsAction?: boolean;
  readonly limit?: number;
}

export function fetchAlarms(filter: AlarmQuery = {}, signal?: AbortSignal): Promise<AlarmList> {
  return request<AlarmList>(`/alarms${query({ ...filter })}`, signalOf(signal));
}

export function acknowledgeAlarm(
  id: string,
  acknowledgedBy: string,
  signal?: AbortSignal,
): Promise<{ alarm: Alarm }> {
  return request(`/alarms/${encodeURIComponent(id)}/ack`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ acknowledgedBy }),
    ...(signal ? { signal } : {}),
  });
}

// ------------------------------------------------------------- operação

/** O turno como a API devolve: a entidade mais o dia de operação. */
export interface ShiftView {
  readonly id: string;
  readonly letter: string;
  readonly operationDate: string;
  readonly startedAt: string;
  readonly endedAt: string | null;
  readonly operator: string;
  readonly productionT: number;
  readonly efficiencyPct: number;
  readonly handover: readonly string[];
}

export interface ReelView {
  readonly number: number;
  readonly shiftId: string;
  readonly startedAt: string;
  readonly endedAt: string | null;
  readonly weightT: number | null;
  readonly lengthM: number | null;
  readonly finalDiameterMm: number | null;
  readonly basisWeightGsm: number | null;
  readonly moisturePct: number | null;
  readonly caliperUm: number | null;
  readonly cdSpread: {
    readonly basisWeightGsm: number;
    readonly moisturePct: number;
    readonly caliperUm: number;
  } | null;
  readonly splices: number;
  readonly disposition: 'aprovada' | 'rebaixada' | 'segregada' | null;
  readonly dispositionReason: string | null;
}

export function fetchShifts(
  filter: { limit?: number } = {},
  signal?: AbortSignal,
): Promise<{ count: number; shifts: readonly ShiftView[] }> {
  return request(`/shifts${query(filter)}`, signalOf(signal));
}

export interface ShiftDetail {
  readonly shift: ShiftView;
  readonly reels: readonly ReelView[];
  readonly webBreaks: readonly WebBreak[];
  readonly gradeChanges: readonly GradeChange[];
  readonly rounds: readonly Round[];
}

export function fetchShift(id: string, signal?: AbortSignal): Promise<ShiftDetail> {
  return request<ShiftDetail>(`/shifts/${encodeURIComponent(id)}`, signalOf(signal));
}

export function fetchReels(
  filter: { shiftId?: string; limit?: number } = {},
  signal?: AbortSignal,
): Promise<{ count: number; reels: readonly ReelView[] }> {
  return request(`/reels${query(filter)}`, signalOf(signal));
}

export function fetchReel(number: number, signal?: AbortSignal): Promise<{ reel: ReelView }> {
  return request(`/reels/${String(number)}`, signalOf(signal));
}

export function fetchWebBreaks(
  filter: { shiftId?: string; limit?: number } = {},
  signal?: AbortSignal,
): Promise<{ count: number; webBreaks: readonly WebBreak[] }> {
  return request(`/web-breaks${query(filter)}`, signalOf(signal));
}

/** Uma série da janela da quebra, como a rota do replay devolve. */
export interface ReplaySeries {
  readonly tag: string;
  readonly name: string;
  readonly unit: string;
  /** A média da hora anterior, que o gráfico desenha como linha de base. */
  readonly baseline: number | null;
  readonly samples: readonly { readonly t: string; readonly v: number }[];
}

export interface BreakPattern {
  readonly sameSection: number;
  readonly sameFirst: number;
  readonly tag: string | null;
}

/**
 * O replay de uma quebra, inteiro.
 *
 * `replay` é a conta do `@mp1/shared` — a mesma que a retomada usou para gravar
 * os precursores da entidade. O resto é o que a tela precisa desenhar em volta
 * dela: as séries, os eventos do período e a comparação com as quebras
 * anteriores da mesma seção.
 */
export interface BreakReplayView {
  readonly webBreak: WebBreak;
  readonly replay: BreakReplay;
  readonly series: readonly ReplaySeries[];
  readonly events: {
    readonly alarms: readonly Alarm[];
    readonly setpointChanges: readonly SetpointChange[];
    readonly gradeChanges: readonly GradeChange[];
  };
  readonly pattern: BreakPattern;
}

export function fetchBreakReplay(id: string, signal?: AbortSignal): Promise<BreakReplayView> {
  return request(`/web-breaks/${encodeURIComponent(id)}/replay`, signalOf(signal));
}

export function fetchGradeChanges(
  filter: { shiftId?: string; limit?: number } = {},
  signal?: AbortSignal,
): Promise<{ count: number; gradeChanges: readonly GradeChange[] }> {
  return request(`/grade-changes${query(filter)}`, signalOf(signal));
}

export function fetchRounds(
  filter: { shiftId?: string; limit?: number } = {},
  signal?: AbortSignal,
): Promise<{ count: number; rounds: readonly Round[] }> {
  return request(`/rounds${query(filter)}`, signalOf(signal));
}

export function fetchNotes(
  filter: { status?: NoteStatus; assetTag?: string; limit?: number } = {},
  signal?: AbortSignal,
): Promise<{ count: number; notes: readonly MaintenanceNote[] }> {
  return request(`/notes${query(filter)}`, signalOf(signal));
}

// ---------------------------------------------- laboratório e qualidade

/**
 * O laudo de laboratório da API.
 *
 * O nome é outro porque a web já tem um `LabResult`: o do dado fixo, com
 * `analyzedAt` e sem instante de amostra. Os dois convivem na tela de
 * Laboratório enquanto só um ensaio é de verdade, e o nome diferente é o que
 * impede alguém de passar um pelo outro sem o compilador reclamar.
 */
export type LabTestResult = LabResult;

export interface QualityPoint {
  readonly t: string;
  readonly value: number;
  readonly lo: number | null;
  readonly hi: number | null;
}

export interface QualityReport {
  readonly tag: string;
  readonly unit: string;
  readonly from: string;
  readonly to: string;
  readonly spec: { readonly lo: number; readonly hi: number; readonly target: number };
  readonly model: {
    readonly tag: string;
    readonly base: number;
    readonly terms: readonly {
      readonly tag: string;
      readonly kp: number;
      readonly at: number;
      readonly unit: string;
    }[];
  };
  readonly calibration: {
    readonly bias: number;
    readonly sd: number | null;
    readonly samples: number;
    readonly lastAt: string | null;
  };
  readonly now: QualityPoint | null;
  readonly points: readonly QualityPoint[];
  readonly results: readonly LabTestResult[];
  readonly lastResult: LabTestResult | null;
}

export function fetchLabTestResults(
  filter: { tag?: string; reelNumber?: number; limit?: number } = {},
  signal?: AbortSignal,
): Promise<{ count: number; results: readonly LabTestResult[] }> {
  return request(`/lab-results${query(filter)}`, signalOf(signal));
}

export function fetchQuality(
  tag: string,
  options: { from?: Date; to?: Date; buckets?: number } = {},
  signal?: AbortSignal,
): Promise<QualityReport> {
  const params = query({
    ...(options.from ? { from: options.from.toISOString() } : {}),
    ...(options.to ? { to: options.to.toISOString() } : {}),
    ...(options.buckets === undefined ? {} : { buckets: options.buckets }),
  });
  return request(`/process/quality/${encodeURIComponent(tag)}${params}`, signalOf(signal));
}

// --------------------------------------------------------- nota sugerida

export interface SuggestionQuery {
  readonly status?: SuggestionStatus;
  readonly assetTag?: string;
  readonly limit?: number;
}

export function fetchNoteSuggestions(
  filter: SuggestionQuery = {},
  signal?: AbortSignal,
): Promise<{ count: number; suggestions: readonly NoteSuggestion[] }> {
  return request(`/note-suggestions${query({ ...filter })}`, signalOf(signal));
}

/** O que alguém pode mudar antes de confirmar, mais quem confirmou. */
export interface ConfirmBody {
  readonly confirmedBy?: string;
  readonly reason?: string;
  readonly symptom?: string;
  readonly priority?: NotePriority;
  readonly requiresShutdown?: boolean;
}

export function confirmNoteSuggestion(
  id: string,
  body: ConfirmBody = {},
  signal?: AbortSignal,
): Promise<{ suggestion: NoteSuggestion; note: MaintenanceNote }> {
  return request(`/note-suggestions/${encodeURIComponent(id)}/confirm`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    ...(signal ? { signal } : {}),
  });
}

export function dismissNoteSuggestion(
  id: string,
  body: { reason: string; dismissedBy?: string },
  signal?: AbortSignal,
): Promise<{ suggestion: NoteSuggestion }> {
  return request(`/note-suggestions/${encodeURIComponent(id)}/dismiss`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    ...(signal ? { signal } : {}),
  });
}

export function fetchSetpointChanges(
  filter: { tag?: string; limit?: number } = {},
  signal?: AbortSignal,
): Promise<{ count: number; changes: readonly SetpointChange[] }> {
  return request(`/setpoint-changes${query(filter)}`, signalOf(signal));
}
