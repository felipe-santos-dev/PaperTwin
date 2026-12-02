import type { ReactNode } from 'react';
import type { Alarm, MaintenanceNote, NoteSuggestion, Round } from '@mp1/shared';

import type { ReelHold } from '../../api/fixtures';
import { hhmm, tagValue } from '../../ui/format';
import { designPriority, type DesignPriority } from '../../ui/priority';
import { isStanding } from '../../ui/sections';
import { tagScale } from '../../ui/tagScale';

/**
 * O que alimenta o painel "Precisa de atenção" do Turno.
 *
 * Aqui mora a montagem das duas listas — os alarmes em pé, um por TAG, e as
 * pendências da passagem de turno — e quem as desenha é `turno/Atencao.tsx`.
 * A separação é a de sempre: isto se testa sem montar nada.
 *
 * Na fase 3 saíram deste arquivo o placar do turno (virou a faixa de
 * indicadores, `turno/Indicadores.tsx`) e os dois painéis separados de alarmes e
 * de passagem (viraram um, `turno/Atencao.tsx`).
 */

/* ---------------------------------------------------------- alarmes em pé */

export interface StandingAlarm {
  readonly alarm: Alarm;
  readonly priority: DesignPriority;
  readonly fixed: boolean;
}

/** Um por TAG, pela pior prioridade; em ordem de prioridade e, empatado, do mais antigo. */
export function standingAlarms(real: readonly Alarm[], fixed: readonly Alarm[]): StandingAlarm[] {
  const byTag = new Map<string, StandingAlarm>();
  const all = [
    ...real.map((alarm) => ({ alarm, fixed: false })),
    ...fixed.map((alarm) => ({ alarm, fixed: true })),
  ];
  for (const { alarm, fixed: isFixed } of all) {
    if (!isStanding(alarm)) continue;
    const priority = designPriority(alarm.priority);
    const known = byTag.get(alarm.tag);
    if (
      !known ||
      priority < known.priority ||
      (priority === known.priority && alarm.raisedAt < known.alarm.raisedAt)
    ) {
      byTag.set(alarm.tag, { alarm, priority, fixed: isFixed });
    }
  }
  return [...byTag.values()].sort(
    (a, b) =>
      a.priority - b.priority || Date.parse(a.alarm.raisedAt) - Date.parse(b.alarm.raisedAt),
  );
}

/** `28 min`, `2 h 20`: há quanto tempo. */
export function ago(ms: number): string {
  const minutes = Math.max(0, Math.round(ms / 60_000));
  if (minutes < 60) return `${String(minutes)} min`;
  return `${String(Math.floor(minutes / 60))} h ${String(minutes % 60).padStart(2, '0')}`;
}

/* -------------------------------------------------------- passagem de turno */

export interface HandoverItem {
  readonly id: string;
  readonly title: ReactNode;
  readonly detail: ReactNode;
  readonly chip: ReactNode;
  readonly illustrative: boolean;
}

/**
 * O texto de um nó, para o `title` de quem corta a frase.
 *
 * Os títulos da passagem de turno são JSX — eles têm `<span className="font-mono">`
 * em volta do número da bobina, e isso não é decoração: é o que faz um número
 * de bobina parecer um número de bobina. Mas uma frase cortada precisa de um
 * `title` em texto puro, e `React.Children` não entrega texto.
 *
 * Então o texto é remontado dos nós, recursivamente. Só serve para o `title`.
 */
export function textoDe(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textoDe).join('');
  if (typeof node === 'object' && 'props' in node) {
    const props = (node as { props?: { children?: ReactNode } }).props;
    return textoDe(props?.children);
  }
  return '';
}

/** O chip à direita: estado em texto, com borda. */
export function Chip({
  children,
  tone = 'neutral',
}: {
  readonly children: ReactNode;
  readonly tone?: 'neutral' | 'out';
}) {
  return (
    <span
      className={`shrink-0 border px-1.5 py-0.5 text-[11px] ${
        tone === 'out' ? 'border-spec-out text-spec-out' : 'border-band text-fg-2'
      }`}
    >
      {children}
    </span>
  );
}

/* ------------------------------------------------------- montagem da lista */

export interface HandoverSources {
  readonly handover: readonly string[];
  readonly holds: readonly ReelHold[];
  readonly akd: {
    readonly since: string;
    readonly value: number;
    readonly sp: number | null;
  } | null;
  readonly notes: readonly MaintenanceNote[];
  readonly round: Round | null;
  /** As notas sugeridas que ainda esperam decisão. */
  readonly suggestions: readonly NoteSuggestion[];
  readonly onOpenNote: (number: string) => void;
  readonly onOpenTag: (tag: string) => void;
}

/** Nome curto de um mancal: `MP1-SEC-G4-CS23-MLC` → `CS23 LC`. */
export function bearingShort(assetTag: string): string {
  const parts = assetTag.split('-');
  const cylinder = parts.at(-2);
  const side = parts.at(-1);
  if (!cylinder || !side?.startsWith('M')) return assetTag;
  return `${cylinder} ${side.slice(1)}`;
}

export function handoverItems(src: HandoverSources): HandoverItem[] {
  const items: HandoverItem[] = [];

  for (const hold of src.holds) {
    const value = (
      <span className="font-mono text-spec-out">
        {hold.tag} {tagValue(hold.value, hold.unit)} {hold.unit}
      </span>
    );
    const range = tagScale(hold.tag)?.range ?? '';
    items.push(
      hold.status === 'retida'
        ? {
            id: `hold-${String(hold.reelNumber)}`,
            title: (
              <>
                Reteste de Cobb da bobina <span className="font-mono">{hold.reelNumber}</span>{' '}
                (retida)
              </>
            ),
            detail: (
              <>
                {value} · {range} · Laboratório
              </>
            ),
            chip: <Chip tone="out">retida</Chip>,
            illustrative: true,
          }
        : {
            id: `hold-${String(hold.reelNumber)}`,
            title: (
              <>
                Definir destino da bobina <span className="font-mono">{hold.reelNumber}</span>
              </>
            ),
            detail: <>{value} · demais ensaios dentro · Qualidade</>,
            chip: <Chip>em avaliação</Chip>,
            illustrative: true,
          },
    );
  }

  if (src.akd) {
    const { since, value, sp } = src.akd;
    items.push({
      id: 'akd',
      title: (
        <>
          Cola AKD abaixo do SP desde <span className="font-mono">{hhmm(since)}</span>
        </>
      ),
      detail: (
        <>
          <span className="font-mono text-alarm-2">FIC-107 {tagValue(value, 'kg/t')} kg/t</span>
          {sp !== null ? (
            <>
              {' '}
              · SP <span className="font-mono">{tagValue(sp, 'kg/t')}</span>
            </>
          ) : null}{' '}
          · checar dosadora
        </>
      ),
      chip: (
        <button
          type="button"
          onClick={() => {
            src.onOpenTag('FIC-107');
          }}
          className="h-7.5 shrink-0 border border-action px-2.5 text-[12px] text-action-hover hover:text-fg"
        >
          Ver tendência
        </button>
      ),
      illustrative: true,
    });
  }

  if (src.round) {
    const flagged = src.round.points.filter(
      (point) => point.noise !== 'normal' || point.leak !== 'nenhum',
    );
    for (const point of flagged) {
      items.push({
        id: `round-${point.assetTag}`,
        title: (
          <>
            Verificar mancal {bearingShort(point.assetTag)} apontado na ronda de{' '}
            <span className="font-mono">{hhmm(src.round.startedAt)}</span>
          </>
        ),
        detail: (
          <>
            {point.note ?? `ruído ${point.noise} · vazamento ${point.leak}`}
            {point.onlineTag ? (
              <>
                {' '}
                ·{' '}
                <span className="font-mono">
                  {point.onlineTag} {tagValue(point.onlineValue, '°C')} °C
                </span>
              </>
            ) : null}
          </>
        ),
        chip: <Chip>ronda</Chip>,
        illustrative: false,
      });
    }
  }

  /**
   * A sugestão entra como pendência, e é a primeira das de manutenção.
   *
   * Uma decisão parada é pendência de turno: ninguém abriu nada ainda, e quem
   * assume precisa saber que a tendência de um mancal está esperando um sim ou
   * um não. A nota já aberta vem depois — aquela já é trabalho da manutenção.
   */
  for (const suggestion of src.suggestions) {
    items.push({
      id: `suggestion-${suggestion.id}`,
      title: <>Decidir a nota sugerida do mancal {bearingShort(suggestion.assetTag)}</>,
      detail: suggestion.symptom,
      chip: <Chip>sugerida · P{suggestion.priority}</Chip>,
      illustrative: false,
    });
  }

  for (const note of src.notes) {
    items.push({
      id: `note-${note.number}`,
      title: <>Programar intervenção no mancal {bearingShort(note.assetTag)}</>,
      detail: note.symptom,
      chip: (
        <button
          type="button"
          onClick={() => {
            src.onOpenNote(note.number);
          }}
          className="shrink-0 border border-band px-1.5 py-0.5 font-mono text-[11px] text-fg hover:border-action"
        >
          {note.number} · P{note.priority}
        </button>
      ),
      illustrative: false,
    });
  }

  for (const line of src.handover) {
    items.push({
      id: `api-${line}`,
      title: line.charAt(0).toUpperCase() + line.slice(1),
      detail: 'registrado pelo turno',
      chip: <Chip>turno</Chip>,
      illustrative: false,
    });
  }

  return items;
}
