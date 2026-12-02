import type { Alarm, GradeChange, SetpointChange, WebBreak } from '@mp1/shared';

import type { ReelHold } from '../../api/fixtures';
import type { ReelView } from '../../api/process';
import { EVENT_LABEL, EventGlyph } from '../../ui/EventMarker';
import { hhmm, num } from '../../ui/format';
import { Panel } from '../../ui/Panel';
/**
 * A montagem dos eventos é a do Turno, e é de propósito.
 *
 * "O que aconteceu nesta janela" é uma pergunta só, com uma resposta só. Duas
 * montagens — uma para a linha do tempo do Turno, outra para a rastreabilidade
 * da bobina — divergiriam no primeiro caso de borda: o alarme que sobe duas
 * vezes no mesmo minuto, a quebra em andamento, a bobina retida. `timelineEvents`
 * já resolve os três, e o que muda aqui é só a janela.
 */
import { timelineEvents } from '../turno/derive';
import { reelSpan } from './derive';

export function Rastreabilidade({
  reel,
  now,
  breaks,
  grades,
  setpoints,
  alarms,
  holds,
  onOpenBreak,
}: {
  readonly reel: ReelView;
  readonly now: number;
  readonly breaks: readonly WebBreak[];
  readonly grades: readonly GradeChange[];
  readonly setpoints: readonly SetpointChange[];
  readonly alarms: readonly Alarm[];
  readonly holds: readonly ReelHold[];
  readonly onOpenBreak: ((id: string) => void) | undefined;
}) {
  const span = reelSpan(reel, now);
  const events = timelineEvents({
    window: { from: span.from, to: span.to },
    now,
    breaks,
    grades,
    setpoints,
    alarms,
    fixedAlarms: [],
    holds,
  });
  const minutos = (span.to - span.from) / 60_000;

  return (
    <Panel
      help="bobinas.rastreabilidade"
      title="Eventos durante a formação"
      label="Eventos durante a formação da bobina"
      context={
        <>
          {hhmm(reel.startedAt)}–{reel.endedAt === null ? 'agora' : hhmm(reel.endedAt)} ·{' '}
          <span className="font-mono">{num(minutos, 0)}</span> min
        </>
      }
      aside={
        <span>
          <span className="font-mono text-fg-2">{events.length}</span>{' '}
          {events.length === 1 ? 'evento' : 'eventos'}
        </span>
      }
    >
      {events.length === 0 ? (
        <p className="text-[12px] text-fg-2">
          Nada aconteceu na máquina enquanto esta bobina enrolava: nenhum alarme, nenhuma troca de
          setpoint e nenhuma quebra na janela dela.
        </p>
      ) : (
        <ul>
          {events.map((event) => (
            <li
              key={event.id}
              className="grid grid-cols-[56px_minmax(0,1fr)_84px] items-center gap-x-3 border-b border-line py-2"
            >
              <span className="font-mono text-[12px] text-fg-2">
                {hhmm(new Date(event.t).toISOString())}
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="flex min-w-0 items-center gap-1.5">
                  <EventGlyph kind={event.kind} />
                  <span className="truncate text-[13px]" title={event.title}>
                    {event.title}
                  </span>
                </span>
                <span className="truncate pl-4 text-[11px] text-fg-3" title={event.meta}>
                  {EVENT_LABEL[event.kind].toLowerCase()} · {event.meta}
                </span>
              </span>
              <span className="text-right">
                {event.kind === 'quebra' && onOpenBreak ? (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenBreak(event.id.replace(/^quebra:/, ''));
                    }}
                    className="text-[12px] whitespace-nowrap text-action hover:text-action-hover"
                  >
                    replay →
                  </button>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
