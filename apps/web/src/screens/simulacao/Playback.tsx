import { useEffect, useRef } from 'react';
import { HORIZONS_S, type LoopsMode } from '@mp1/shared/simulation/scenario';

import { relogio, SPEEDS, type Speed } from './cenario';

/**
 * A barra de reprodução do cenário.
 *
 * Ela é o relógio da tela inteira: o mapa de propagação, as caixas das seções e
 * o papel na enroladeira leem todos o mesmo `cursorS`. Por isso ela mora em
 * cima e não dentro de nenhum dos três painéis — um relógio dentro de um painel
 * pareceria comandar só aquele painel.
 *
 * ## O espaço
 *
 * O atalho é o do vídeo em toda parte, e é o único jeito de mexer no tempo sem
 * tirar a mão do que se está olhando. Ele é registrado na janela, mas sai do
 * caminho quando o foco está num campo de texto ou num controle deslizante:
 * quem está buscando uma TAG no seletor quer escrever um espaço, e quem está
 * com o foco no controle do tempo espera que o espaço não brigue com as setas.
 */

export interface PlaybackProps {
  readonly cursorS: number;
  readonly horizonS: number;
  readonly playing: boolean;
  readonly speed: Speed;
  readonly mode: LoopsMode;
  readonly onCursor: (value: number) => void;
  readonly onToggle: () => void;
  readonly onSpeed: (value: Speed) => void;
  readonly onMode: (value: LoopsMode) => void;
  readonly onHorizon: (value: number) => void;
}

export function Playback({
  cursorS,
  horizonS,
  playing,
  speed,
  mode,
  onCursor,
  onToggle,
  onSpeed,
  onMode,
  onHorizon,
}: PlaybackProps) {
  useAtalhoDoEspaco(onToggle);

  return (
    <div
      role="group"
      aria-label="Reprodução do cenário"
      /*
        A barra não usa a superfície de painel, e isso é regra do projeto.

        `border-line` com `bg-panel` é a assinatura de um bloco, e todo bloco
        passa por `Panel` — com título e "?". Há um teste que cobra isso, e
        ele está certo: a barra não é um bloco. Ela é um comando que vale para
        os três painéis de baixo, e dar a ela a cara de painel a faria parecer
        o primeiro deles. A superfície interna (`bg-panel2`) é o que se usa
        para controle, e aqui ela ainda separa a barra do que ela comanda.
      */
      className="@container mb-3.5 flex flex-wrap items-center gap-3 rounded-lg border border-line2 bg-panel2 px-3.5 py-2.5"
    >
      <button
        type="button"
        onClick={onToggle}
        aria-label={playing ? 'Pausar (espaço)' : 'Reproduzir (espaço)'}
        aria-pressed={playing}
        className="grid size-8 shrink-0 place-items-center rounded-full bg-action text-[13px] text-white"
      >
        {playing ? '❚❚' : '▶'}
      </button>

      {/*
        O tempo é lido, não calculado de cabeça.

        `aria-live="off"` de propósito: durante a reprodução isto muda sessenta
        vezes por segundo, e um leitor de tela que anunciasse cada mudança
        tornaria a tela inutilizável. Quem precisa do valor exato o encontra no
        controle do tempo, que é um `slider` com `aria-valuetext`.
      */}
      <div aria-live="off" className="min-w-[108px] font-mono text-[15px] font-semibold">
        {relogio(cursorS)} <small className="font-normal text-fg-3">/ {relogio(horizonS)}</small>
      </div>

      <input
        type="range"
        aria-label="Instante do cenário"
        aria-valuetext={`${relogio(cursorS)} de ${relogio(horizonS)}`}
        min={0}
        max={horizonS}
        step={5}
        value={Math.min(cursorS, horizonS)}
        onChange={(event) => {
          onCursor(Number(event.target.value));
        }}
        className="min-w-[160px] flex-1 accent-action"
      />

      <Seg
        label="Velocidade da reprodução"
        options={SPEEDS.map((v) => ({ value: v, label: `${String(v)}×` }))}
        value={speed}
        onChange={onSpeed}
      />

      <span className="mx-1 hidden h-5 w-px bg-line @min-[900px]:inline-block" />

      <span className="text-xs text-fg-3">Malhas</span>
      <Seg
        label="Modo das malhas"
        options={[
          { value: 'automático' as const, label: 'Automático' },
          { value: 'manual' as const, label: 'Manual' },
        ]}
        value={mode}
        onChange={onMode}
      />

      <span className="text-xs text-fg-3">Horizonte</span>
      <Seg
        label="Horizonte do cenário"
        options={HORIZONS_S.map((v) => ({ value: v, label: `${String(Math.round(v / 60))} min` }))}
        value={horizonS}
        onChange={onHorizon}
      />
    </div>
  );
}

function Seg<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  readonly label: string;
  readonly options: readonly { readonly value: T; readonly label: string }[];
  readonly value: T;
  readonly onChange: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex overflow-hidden rounded-md border border-line2"
    >
      {options.map((option) => {
        const on = option.value === value;
        return (
          <button
            key={String(option.value)}
            type="button"
            aria-pressed={on}
            onClick={() => {
              onChange(option.value);
            }}
            className={`px-2.5 py-1 text-xs ${
              on ? 'bg-action/15 text-action' : 'text-fg-3 hover:text-fg'
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * O espaço reproduz e pausa, menos onde o espaço é texto.
 *
 * A checagem é pelo elemento com foco, e não por um estado que a tela guarde:
 * o foco é a única fonte que não mente sobre onde a tecla ia parar. Os três
 * casos que precisam do espaço são o campo de busca do seletor (`input` de
 * texto), qualquer `textarea`, e o próprio controle deslizante — num `range` o
 * navegador não usa o espaço, mas quem está com o foco nele está mexendo no
 * tempo com as setas e um play no meio disso é surpresa.
 */
function useAtalhoDoEspaco(onToggle: () => void): void {
  /*
    A função mais recente, guardada fora da renderização.

    O ouvinte é registrado uma vez só — um `addEventListener` por tecla
    apertada seria um vazamento —, mas ele precisa chamar o `onToggle` de
    agora, e não o da primeira renderização, que fecharia sobre um horizonte
    velho. A escrita vai num efeito porque escrever numa ref durante a
    renderização é o que a regra `react-hooks/refs` proíbe, com razão: numa
    renderização descartada pelo React a escrita teria acontecido mesmo assim.
  */
  const acao = useRef(onToggle);
  useEffect(() => {
    acao.current = onToggle;
  }, [onToggle]);

  useEffect(() => {
    const aoTeclar = (event: KeyboardEvent) => {
      if (event.code !== 'Space' || event.repeat) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      const alvo = document.activeElement;
      if (alvo instanceof HTMLTextAreaElement) return;
      if (alvo instanceof HTMLInputElement && alvo.type !== 'checkbox' && alvo.type !== 'radio') {
        return;
      }
      if (alvo instanceof HTMLElement && alvo.isContentEditable) return;
      /*
        Num botão com foco, o espaço é o botão.

        Sem isto, quem chega de teclado até "Manual" e aperta espaço dá play em
        vez de trocar o modo — o atalho teria roubado a tecla de ativação
        padrão de todo botão da tela. O play tem o seu próprio botão, e ele cai
        aqui também: apertar espaço com ele em foco segue sendo um clique nele,
        que é o mesmo resultado por um caminho honesto.
      */
      if (alvo instanceof HTMLButtonElement || alvo instanceof HTMLAnchorElement) return;
      if (alvo instanceof HTMLElement && alvo.getAttribute('role') === 'button') return;

      // o espaço rola a página por padrão, e a barra de reprodução a engole
      event.preventDefault();
      acao.current();
    };

    window.addEventListener('keydown', aoTeclar);
    return () => {
      window.removeEventListener('keydown', aoTeclar);
    };
  }, []);
}
