import { useState } from 'react';

import { Chip } from '../../ui/Chip';
import { EVENT_LABEL, type EventKind } from '../../ui/EventMarker';
import { hhmm } from '../../ui/format';
import { Panel } from '../../ui/Panel';
import { SectionTitle } from '../../ui/SectionTitle';
import type { TimelineEvent } from './derive';

/**
 * Registro de eventos: tudo o que aconteceu na janela, em tabela, com filtro.
 *
 * A linha do tempo mostra **quando**; a tabela mostra **o quê**, por extenso e
 * em ordem. São as duas leituras do mesmo conjunto de eventos (`timelineEvents`),
 * e é de propósito que a fonte seja uma só: duas listas de eventos do mesmo
 * turno, montadas em lugares diferentes, divergem no primeiro caso de borda.
 *
 * ## Os chips são filtro e legenda ao mesmo tempo
 *
 * Cada chip tem o ponto da cor do tipo na linha do tempo. Ligado, o tipo
 * aparece na tabela; desligado, sai. Quem não quer filtrar nada ainda assim
 * ganha a legenda das cores do gráfico de cima, de graça.
 *
 * O chip de um tipo que não ocorreu na janela continua na faixa, com a contagem
 * em zero: esconder o chip obrigaria quem lê a saber de cor quais são os seis
 * tipos para perceber que falta um.
 */

/** Quantas linhas a tabela mostra antes do "ver todas ›". */
const PRIMEIRAS = 12;

/** A cor do ponto de cada tipo — a mesma da linha do tempo. */
const COR: Readonly<Record<EventKind, string>> = {
  quebra: 'var(--color-alarm-1)',
  alarme: 'var(--color-alarm-2)',
  bobina: 'var(--color-spec-out)',
  setpoint: 'var(--color-fg-2)',
  gramatura: 'var(--color-fg-2)',
  ronda: 'var(--color-fg-3)',
};

const ORDEM: readonly EventKind[] = [
  'quebra',
  'alarme',
  'bobina',
  'setpoint',
  'gramatura',
  'ronda',
];

export function Registro({
  events,
  onOpenTag,
  onOpenReel,
  onOpenBreak,
}: {
  readonly events: readonly TimelineEvent[];
  readonly onOpenTag: (tag: string) => void;
  readonly onOpenReel: (number: number) => void;
  readonly onOpenBreak: (id: string) => void;
}) {
  const [ligados, setLigados] = useState<ReadonlySet<EventKind>>(new Set(ORDEM));
  const [tudo, setTudo] = useState(false);

  const filtrados = [...events].filter((event) => ligados.has(event.kind)).reverse();
  const mostradas = tudo ? filtrados : filtrados.slice(0, PRIMEIRAS);

  return (
    <>
      <SectionTitle
        title="Registro de eventos"
        hint={
          <>
            {filtrados.length} de {events.length} eventos da janela, do mais recente
          </>
        }
        actions={
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {ORDEM.map((kind) => (
              <Chip
                key={kind}
                label={EVENT_LABEL[kind]}
                dot={COR[kind]}
                count={events.filter((event) => event.kind === kind).length}
                selected={ligados.has(kind)}
                title={`${EVENT_LABEL[kind]}: ${ligados.has(kind) ? 'na tabela' : 'fora da tabela'}`}
                onClick={() => {
                  setLigados((atual) => {
                    const proximo = new Set(atual);
                    if (proximo.has(kind)) proximo.delete(kind);
                    else proximo.add(kind);
                    return proximo;
                  });
                }}
              />
            ))}
          </div>
        }
      />
      <Panel
        help="turno.registro"
        title="Eventos da janela"
        label="Registro de eventos"
        context="hora, tipo, o que foi e quem registrou"
      >
        <div role="table" aria-label="Eventos da janela" className="min-w-0">
          <div
            role="row"
            className="grid grid-cols-[66px_96px_minmax(0,1fr)_minmax(0,140px)_92px] gap-x-3 border-b border-line pb-1.5 text-[11px] text-fg-3"
          >
            <span role="columnheader">Hora</span>
            <span role="columnheader">Tipo</span>
            <span role="columnheader">Evento</span>
            <span role="columnheader">Origem</span>
            <span role="columnheader" />
          </div>
          {mostradas.length === 0 ? (
            <p className="py-4 text-[12px] text-fg-2">
              Nenhum evento com este filtro. Ligue um tipo nos chips acima.
            </p>
          ) : (
            mostradas.map((event) => (
              <div
                key={event.id}
                role="row"
                className="grid grid-cols-[66px_96px_minmax(0,1fr)_minmax(0,140px)_92px] items-center gap-x-3 border-b border-line py-2"
              >
                <span role="cell" className="font-mono text-[12px] text-fg-2">
                  {hhmm(new Date(event.t).toISOString())}
                </span>
                <span role="cell">
                  <span
                    className="inline-flex items-center gap-1.5 border px-1.5 py-px text-[11px]"
                    style={{ borderColor: COR[event.kind], color: COR[event.kind] }}
                  >
                    {EVENT_LABEL[event.kind].toLowerCase()}
                  </span>
                </span>
                <span role="cell" className="flex min-w-0 flex-col">
                  <span className="truncate text-[13px]" title={event.title}>
                    {event.title}
                  </span>
                  <span className="truncate text-[11px] text-fg-3" title={event.meta}>
                    {event.meta}
                  </span>
                </span>
                <span role="cell" className="truncate text-[12px] text-fg-2" title={event.source}>
                  {event.source}
                </span>
                <span role="cell" className="text-right">
                  <Acao
                    event={event}
                    onOpenTag={onOpenTag}
                    onOpenReel={onOpenReel}
                    onOpenBreak={onOpenBreak}
                  />
                </span>
              </div>
            ))
          )}
          {filtrados.length > PRIMEIRAS ? (
            <button
              type="button"
              onClick={() => {
                setTudo((valor) => !valor);
              }}
              className="mt-2 text-[12px] text-action hover:text-action-hover"
            >
              {tudo ? '‹ mostrar as primeiras' : 'ver todas ›'}{' '}
              <span className="font-mono text-fg-3">
                {tudo
                  ? `${String(filtrados.length)} de ${String(filtrados.length)}`
                  : `${String(PRIMEIRAS)} de ${String(filtrados.length)}`}
              </span>
            </button>
          ) : null}
        </div>
      </Panel>
    </>
  );
}

/**
 * O que dá para fazer com o evento, numa coluna só.
 *
 * É o mesmo caminho do cartão da linha do tempo, e tem de ser: um evento que
 * abre o replay quando se clica no losango e não abre nada quando se clica na
 * linha da tabela ensina que a tabela é menos do que o gráfico.
 */
function Acao({
  event,
  onOpenTag,
  onOpenReel,
  onOpenBreak,
}: {
  readonly event: TimelineEvent;
  readonly onOpenTag: (tag: string) => void;
  readonly onOpenReel: (number: number) => void;
  readonly onOpenBreak: (id: string) => void;
}) {
  const classe = 'text-[12px] whitespace-nowrap text-action hover:text-action-hover';

  if (event.kind === 'quebra') {
    return (
      <button
        type="button"
        onClick={() => {
          onOpenBreak(event.id.replace(/^quebra:/, ''));
        }}
        className={classe}
      >
        replay →
      </button>
    );
  }
  if (event.reel !== null) {
    const reel = event.reel;
    return (
      <button
        type="button"
        onClick={() => {
          onOpenReel(reel);
        }}
        className={classe}
      >
        bobina →
      </button>
    );
  }
  if (event.tag !== null) {
    const tag = event.tag;
    return (
      <button
        type="button"
        onClick={() => {
          onOpenTag(tag);
        }}
        className={classe}
      >
        tendência →
      </button>
    );
  }
  return null;
}
