import { coalesce } from './inflight';
import type {
  AssetStatus,
  HealthResponse,
  IsoLimits,
  MachineAsset,
  RemainingLife,
  VibrationBucket,
  VibrationBucketSize,
} from '@mp1/shared';

export const API_URL = import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:3333';

/** Resposta de `GET /assets/:tag`. */
export interface AssetDetail {
  readonly asset: MachineAsset;
  readonly status: AssetStatus;
  readonly limits: IsoLimits | null;
}

/** Resposta de `GET /assets/:tag/vibration`. */
export interface VibrationSeries {
  readonly assetTag: string;
  readonly from: string;
  readonly to: string;
  readonly bucket: VibrationBucketSize;
  readonly limits: IsoLimits | null;
  readonly buckets: VibrationBucket[];
  readonly remainingLife: RemainingLife | null;
}

/** Erro de API que carrega o status, para quem chama poder distinguir 404 de queda. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/**
 * A falha de rede: o `fetch` que nem chegou a ter resposta.
 *
 * Status HTTP já tinha tradução (`ApiError`); isto aqui não tinha, e era o
 * outro lado do mesmo problema. Quando o servidor não existe, o `fetch`
 * levanta `TypeError: Failed to fetch` — uma frase do motor do navegador, em
 * inglês, que não diz o que falhou nem o que fazer. `useResource` a repassava
 * inteira para a tela.
 *
 * `NetworkError` é essa falha com nome, e a mensagem dela tem as duas coisas
 * que faltavam: **o alvo** (qual endereço não respondeu) e **a saída** (o que a
 * pessoa pode fazer agora).
 */
export class NetworkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NetworkError';
  }
}

/**
 * Isto é alguém desistindo, e não uma falha?
 *
 * Precisa ser uma pergunta de uma função só porque a desistência chega de três
 * formas: o `DOMException` com `name: 'AbortError'` que o `fetch` levanta, o
 * motivo que `AbortController.abort(reason)` carrega, e — em ambiente de teste
 * sem `DOMException` — um `Error` qualquer com esse nome. Quem chama **precisa**
 * distinguir: desistir é normal e não vira erro na tela; falhar, sim.
 */
export function isAbort(cause: unknown): boolean {
  if (cause instanceof DOMException && cause.name === 'AbortError') return true;
  return cause instanceof Error && cause.name === 'AbortError';
}

/**
 * Traduz a falha de rede, deixando a desistência passar intacta.
 *
 * `alvo` é o endereço que não respondeu; `saida` é o próximo passo de quem
 * está lendo. Um erro que já tem tradução — `ApiError` — passa inteiro: ele já
 * diz o que a API respondeu.
 */
export function networkError(cause: unknown, alvo: string, saida: string): unknown {
  if (isAbort(cause)) return cause;
  if (cause instanceof ApiError || cause instanceof NetworkError) return cause;
  return new NetworkError(`Sem resposta de ${alvo}. ${saida}`);
}

async function request<T>(path: string, signal?: AbortSignal): Promise<T> {
  // uma busca de cada URL por vez; o sinal que chega ao `fetch` é o do pedido,
  // e não o de quem chamou — o porquê está em `inflight.ts`
  return coalesce(path, (requestSignal) => fetchOnce<T>(path, requestSignal), signal);
}

async function fetchOnce<T>(path: string, signal: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, { signal });
  } catch (cause) {
    throw networkError(
      cause,
      `${API_URL}${path}`,
      'Confira se a API está no ar e tente de novo; sem ela, a página abre o instantâneo de demonstração.',
    );
  }

  if (!response.ok) {
    // a API manda `message` nos erros; se não vier, o status já diz o bastante
    const detail = await response
      .json()
      .then((body: { message?: string }) => body.message)
      .catch(() => undefined);
    throw new ApiError(response.status, detail ?? `A API respondeu ${String(response.status)}`);
  }

  return (await response.json()) as T;
}

/** Consulta `GET /health` da API. */
export function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return request<HealthResponse>('/health', signal);
}

export function fetchAsset(tag: string, signal?: AbortSignal): Promise<AssetDetail> {
  return request<AssetDetail>(`/assets/${encodeURIComponent(tag)}`, signal);
}

export interface VibrationQuery {
  readonly bucket?: VibrationBucketSize;
  readonly from?: Date;
  readonly to?: Date;
}

export function fetchVibration(
  tag: string,
  query: VibrationQuery = {},
  signal?: AbortSignal,
): Promise<VibrationSeries> {
  const params = new URLSearchParams();
  if (query.bucket) params.set('bucket', query.bucket);
  if (query.from) params.set('from', query.from.toISOString());
  if (query.to) params.set('to', query.to.toISOString());

  const search = params.size > 0 ? `?${params.toString()}` : '';
  return request<VibrationSeries>(`/assets/${encodeURIComponent(tag)}/vibration${search}`, signal);
}
