import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * As nove telas, na ordem do design.
 *
 * Turno primeiro, porque é o recorte em que tudo acontece; depois o caminho do
 * papel (processo, laboratório, bobinas), a condição dos equipamentos (mancais,
 * rondas, notas), a máquina em 3D em tela cheia e, no fim, a Simulação.
 *
 * A Simulação entrou **depois** da Máquina de propósito: mover a Máquina para
 * outra tecla quebraria o atalho que já está na cabeça de quem usa o gêmeo, e
 * uma tecla decorada vale mais do que a ordem perfeita da lista.
 */

export const SCREEN_IDS = [
  'turno',
  'processo',
  'laboratorio',
  'bobinas',
  'mancais',
  'rondas',
  'notas',
  'maquina',
  'simulacao',
  'quebra',
] as const;

export type ScreenId = (typeof SCREEN_IDS)[number];

export interface Screen {
  readonly id: ScreenId;
  /** O nome por extenso, para o título e para o leitor de tela. */
  readonly label: string;
  /** O rótulo curto da navegação lateral, que tem 56 px de largura. */
  readonly short: string;
  /**
   * A tecla que leva a ela: 1 a 9, ou `null` para quem não está na barra.
   *
   * O replay de quebra não tem tecla porque não se abre "o replay": abre-se o
   * replay **de uma** quebra, e os dois caminhos até ele são os dois lugares em
   * que uma quebra aparece — a linha do tempo do Turno e a lista de bobinas.
   * Uma entrada na barra levaria a um "escolha uma quebra" que essas duas telas
   * já fazem melhor.
   */
  readonly key: string | null;
  /** Se ela aparece na navegação lateral. */
  readonly rail: boolean;
}

const LABELS: Readonly<Record<ScreenId, { label: string; short: string }>> = {
  turno: { label: 'Turno', short: 'Turno' },
  processo: { label: 'Processo', short: 'Processo' },
  laboratorio: { label: 'Laboratório', short: 'Lab.' },
  bobinas: { label: 'Bobinas', short: 'Bobinas' },
  mancais: { label: 'Mancais', short: 'Mancais' },
  rondas: { label: 'Rondas', short: 'Rondas' },
  notas: { label: 'Notas de manutenção', short: 'Notas' },
  maquina: { label: 'Máquina', short: 'Máquina' },
  simulacao: { label: 'Simulação', short: 'Simul.' },
  quebra: { label: 'Replay de quebra', short: 'Quebra' },
};

/** As telas sem tecla e fora da barra: as que só existem dentro de um contexto. */
const CONTEXTUAIS: ReadonlySet<ScreenId> = new Set<ScreenId>(['quebra']);

export const SCREENS: readonly Screen[] = SCREEN_IDS.map((id, index) => ({
  id,
  ...LABELS[id],
  key: CONTEXTUAIS.has(id) ? null : String(index + 1),
  rail: !CONTEXTUAIS.has(id),
}));

/** As telas da barra lateral, na ordem das teclas. */
export const RAIL_SCREENS: readonly Screen[] = SCREENS.filter((screen) => screen.rail);

/**
 * A tela de abertura, que depende de onde os dados vêm.
 *
 * Com a API no ar, `turno`: quem abre o gêmeo numa sala de controle quer saber
 * o que está acontecendo agora, e é a tela do Turno que responde isso.
 *
 * Sem API — no GitHub Pages, onde só existe o instantâneo —, `maquina`. Os
 * números do instantâneo são de uma janela fixa de 72 h, e abrir no Turno
 * convida a lê-los como se fossem de agora. A Máquina é a tela que mostra o
 * gêmeo pelo que ele é, sem depender de o número ser recente: a máquina em 3D,
 * gerada do modelo. É também a que melhor se defende sozinha para quem chega
 * pelo link e não conhece o projeto.
 */
export const DEFAULT_SCREEN: ScreenId = 'turno';
export const DEFAULT_SCREEN_OFFLINE: ScreenId = 'maquina';

/** A tela de um id, ou a padrão. */
export function screenOf(id: string | null): ScreenId {
  return SCREEN_IDS.includes(id as ScreenId) ? (id as ScreenId) : DEFAULT_SCREEN;
}

/** O id na âncora da URL, sem o `#`. */
function hashScreen(): ScreenId {
  return screenOf(window.location.hash.replace(/^#/, ''));
}

/**
 * A tela aberta, na URL e nas teclas 1–9.
 *
 * A tela mora na âncora da URL, e não num estado solto, por três razões: o botão
 * voltar do navegador funciona, um link para a tela de Mancais pode ser colado
 * numa conversa, e recarregar a página não joga quem estava olhando de volta
 * para o começo. `#maquina` continua valendo.
 *
 * As teclas são ignoradas quando o foco está num campo de texto — digitar "3" no
 * motivo de uma escrita de setpoint não pode levar a pessoa para outra tela e
 * perder o que ela escreveu.
 */
export function useScreen(): {
  screen: ScreenId;
  go: (id: ScreenId) => void;
  /**
   * Abre a tela padrão da fonte de dados, se ninguém pediu nenhuma.
   *
   * Quem chama é a aplicação, quando `useDataSource` resolve — e não antes: no
   * primeiro render a fonte é `checking`, e escolher ali seria escolher no
   * escuro. A chamada é idempotente e só age uma vez.
   */
  openDefault: (id: ScreenId) => void;
} {
  const [screen, setScreen] = useState<ScreenId>(() =>
    typeof window === 'undefined' ? DEFAULT_SCREEN : hashScreen(),
  );
  const chose = useRef(false);

  const go = useCallback((id: ScreenId) => {
    window.location.hash = id;
    setScreen(id);
  }, []);

  useEffect(() => {
    const onHashChange = (): void => {
      setScreen(hashScreen());
    };

    window.addEventListener('hashchange', onHashChange);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      const target = event.target;
      if (target instanceof HTMLElement) {
        const typing =
          target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
        if (typing) return;
      }

      const found = SCREENS.find((candidate) => candidate.key === event.key);
      if (!found) return;

      event.preventDefault();
      window.location.hash = found.id;
      setScreen(found.id);
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  /**
   * Só entra quando a URL **não** pediu tela nenhuma.
   *
   * Um `#processo` digitado, um link colado numa conversa, o `?asset=` que
   * enquadra um mancal: todos são escolhas de quem chegou, e nenhuma pode ser
   * sobrescrita por um padrão. Por isso a condição é o hash estar vazio, e não
   * o hash valer `turno` — `#turno` digitado é uma escolha; hash nenhum não é.
   */
  const openDefault = useCallback((id: ScreenId) => {
    if (chose.current) return;
    chose.current = true;
    if (window.location.hash.replace(/^#/, '') !== '') return;
    window.location.hash = id;
    setScreen(id);
  }, []);

  return { screen, go, openDefault };
}
