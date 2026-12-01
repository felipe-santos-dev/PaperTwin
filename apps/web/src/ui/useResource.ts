import { useCallback, useEffect, useRef, useState } from 'react';

import { isAbort } from '../api/client';

/**
 * Uma busca com os quatro estados que toda tela precisa ter.
 *
 * A regra do projeto é explícita: **estado vazio, carregando e erro em toda tela
 * que busca dados**. Três telas escrevendo isso à mão dariam três jeitos
 * diferentes de dizer a mesma coisa, e a quarta esqueceria o erro.
 *
 * Os quatro estados são distintos de propósito:
 *
 * - `loading`: a busca está em andamento e nunca terminou;
 * - `ready`: tem dado;
 * - `empty`: a busca respondeu **e não havia nada** — é diferente de carregando,
 *   e é o estado que mais costuma faltar numa tela;
 * - `error`: a busca falhou, com a mensagem que a API deu.
 *
 * `empty` é decidido por quem chama, com `isEmpty`, porque só ele sabe o que
 * "nada" significa: uma lista de zero bobinas é vazia, um turno com produção
 * zero não é.
 */

export type ResourcePhase = 'loading' | 'ready' | 'empty' | 'error';

export interface Resource<T> {
  readonly phase: ResourcePhase;
  readonly data: T | null;
  readonly error: string | null;
  /** Busca de novo, mantendo o que já está na tela até a resposta chegar. */
  readonly reload: () => void;
  /** `true` enquanto uma rebusca acontece com dado já na tela. */
  readonly refreshing: boolean;
  /** Por que não há busca, quando `enabled` é `false`. */
  readonly disabledMessage?: string | null;
}

export interface ResourceOptions<T> {
  /** O que conta como "nada". O padrão é nunca vazio. */
  readonly isEmpty?: (data: T) => boolean;
  /**
   * Quando `false`, a busca não sai.
   *
   * É o que evita a tela pedir dados antes de a fonte ser escolhida: pedir à API
   * e ao instantâneo ao mesmo tempo mostraria o que chegasse antes.
   */
  readonly enabled?: boolean;
  /**
   * A frase do estado vazio quando a busca está desligada.
   *
   * Existe porque `!enabled` agora é `empty`, e não `loading` — ver abaixo.
   */
  readonly disabledMessage?: string;
}

const MESSAGE = (cause: unknown): string =>
  cause instanceof Error ? cause.message : 'Falha ao consultar a fonte de dados';

export function useResource<T>(
  load: (signal: AbortSignal) => Promise<T>,
  options: ResourceOptions<T> = {},
): Resource<T> {
  const enabled = options.enabled ?? true;

  const [data, setData] = useState<T | null>(null);
  const [phase, setPhase] = useState<ResourcePhase>('loading');
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [nonce, setNonce] = useState(0);

  /**
   * `isEmpty` vai para uma referência em vez de entrar nas dependências do
   * efeito.
   *
   * Quem chama costuma passar uma função nova a cada render — `(d) => d.length
   * === 0` escrito no JSX é um objeto novo por render — e isso refaria a busca
   * para sempre. A função é lida no momento de usar, então a versão atual é a
   * que vale.
   */
  const isEmptyRef = useRef(options.isEmpty);
  isEmptyRef.current = options.isEmpty;

  const hasData = data !== null;

  useEffect(() => {
    if (!enabled) return;

    const controller = new AbortController();
    if (hasData) setRefreshing(true);

    load(controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;

        const empty = isEmptyRef.current?.(result) ?? false;
        setData(result);
        setPhase(empty ? 'empty' : 'ready');
        setError(null);
        setRefreshing(false);
      })
      .catch((cause: unknown) => {
        /*
          Desistência não é erro, e o sinal próprio não basta para reconhecê-la.

          Era `if (controller.signal.aborted) return`, que só enxerga a
          desistência **deste** efeito. Uma busca represada em `api/inflight.ts`
          é compartilhada: ela pode ser abortada porque outro interessado
          desistiu, e aí a rejeição chega aqui com o sinal local intacto. O
          efeito caía no erro e mostrava a mensagem crua do `DOMException`.

          A causa é quem diz o que aconteceu, e `isAbort` a lê. O sinal local
          continua valendo, para o caso de a desistência ser nossa.
        */
        if (controller.signal.aborted || isAbort(cause)) return;
        setPhase('error');
        setError(MESSAGE(cause));
        setRefreshing(false);
      });

    return () => {
      controller.abort();
    };
    // `hasData` de propósito fora: ele muda quando o dado chega, e entrar aqui
    // refaria a busca logo depois de ela terminar
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load, enabled, nonce]);

  const reload = useCallback(() => {
    setNonce((value) => value + 1);
  }, []);

  /**
   * Busca desligada é `empty`, não `loading`.
   *
   * `loading` é uma promessa: "está vindo". Com `enabled: false` não está vindo
   * nada, e nada vai vir até quem chama mudar de ideia — a tela ficava em
   * "Carregando…" para sempre, sem erro e sem botão de tentar de novo. É a
   * armadilha que a fase 0 apontou: hoje nenhuma tela passa `enabled`, então
   * ela não estava armada, mas estava pronta.
   *
   * `empty` é o estado honesto: a tela mostra `disabledMessage` (ou o
   * `emptyMessage` dela) em vez de prometer o que não vem.
   */
  if (!enabled) {
    return {
      phase: 'empty',
      data: null,
      error: null,
      reload,
      refreshing: false,
      disabledMessage: options.disabledMessage ?? null,
    };
  }

  return { phase, data, error, reload, refreshing };
}
