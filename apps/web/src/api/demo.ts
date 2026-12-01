import type { HealthResponse } from '@mp1/shared';
import { ApiError, networkError, type AssetDetail, type VibrationSeries } from './client';

/**
 * O espelho estático da API, para quando ela não está no ar.
 *
 * Os arquivos em `public/demo/` são gerados no build pela própria API rodando
 * contra o PGlite (`@mp1/api demo:data`), então têm exatamente o formato das
 * respostas — o que permite trocar a origem dos dados sem tocar no resto da
 * aplicação.
 *
 * O que o modo de demonstração **não** faz é fingir ser a API: ele serve um
 * instantâneo, sempre a mesma janela de 72 h, e a faixa no topo da tela diz
 * isso a quem está olhando.
 */

/** `BASE_URL` já vem com a barra final; no Pages vale `/PaperTwin/`. */
const DEMO_BASE = `${import.meta.env.BASE_URL}demo`;

/**
 * Um servidor estático responde a um caminho inexistente com a página de erro,
 * ou até com o `index.html`, e `response.ok` continua verdadeiro. Sem conferir
 * a forma do corpo, uma página HTML viraria "dados" e quebraria lá na frente,
 * longe da causa.
 */
function ensureShape<T>(body: unknown, required: readonly string[], path: string): T {
  if (typeof body !== 'object' || body === null) {
    throw new ApiError(
      502,
      `O arquivo ${path} do instantâneo não veio como dado. ` +
        'Isso costuma ser o servidor devolvendo a página no lugar do arquivo. ' +
        'Recarregue; se continuar, o site precisa ser publicado de novo.',
    );
  }

  const missing = required.filter((key) => !(key in body));
  if (missing.length > 0) {
    throw new ApiError(
      502,
      `O arquivo ${path} do instantâneo veio sem ${missing.join(', ')}. ` +
        'O instantâneo está desatualizado em relação à aplicação; o site precisa ser publicado de novo.',
    );
  }

  return body as T;
}

async function loadDemo<T>(
  path: string,
  required: readonly string[],
  signal?: AbortSignal,
): Promise<T> {
  const url = `${DEMO_BASE}${path}`;

  /*
    A falha aqui tem uma causa provável, e a mensagem diz qual.

    O instantâneo é servido do mesmo lugar que a página: se o `fetch` nem
    completa, não é a rede que caiu — é o arquivo que não foi publicado. O
    build gera `public/demo/` com `npm run demo:data` antes do `vite build`
    (ver `.github/workflows/pages.yml`), e um build que pulou esse passo sai com
    a página inteira e sem nenhum dado.
  */
  let response: Response;
  try {
    response = await fetch(url, signal ? { signal } : {});
  } catch (cause) {
    throw networkError(
      cause,
      `${path} no instantâneo de demonstração`,
      'O arquivo não foi encontrado: o build provavelmente saiu sem a pasta demo/. Recarregue a página; se continuar, o site precisa ser publicado de novo.',
    );
  }

  if (!response.ok) {
    throw new ApiError(
      response.status,
      `O instantâneo de demonstração não tem ${path} (${String(response.status)}). ` +
        'O build saiu incompleto; o site precisa ser publicado de novo.',
    );
  }

  return ensureShape<T>(await response.json(), required, path);
}

export function fetchDemoHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return loadDemo<HealthResponse>('/health.json', ['status', 'service'], signal);
}

export function fetchDemoAsset(tag: string, signal?: AbortSignal): Promise<AssetDetail> {
  return loadDemo<AssetDetail>(
    `/assets/${encodeURIComponent(tag)}.json`,
    ['asset', 'status', 'limits'],
    signal,
  );
}

export function fetchDemoVibration(
  tag: string,
  _query?: unknown,
  signal?: AbortSignal,
): Promise<VibrationSeries> {
  // o instantâneo tem uma janela só; `from`, `to` e `bucket` não se aplicam
  return loadDemo<VibrationSeries>(
    `/assets/${encodeURIComponent(tag)}/vibration.json`,
    ['assetTag', 'buckets', 'limits'],
    signal,
  );
}
