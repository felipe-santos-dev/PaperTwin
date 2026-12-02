import { useCallback, useState } from 'react';
import { processVariable } from '@mp1/shared';

import { isStanding } from '../ui/sections';

import type { DataGateway } from '../api/gateway';
import type { ProcessValues, ShiftDetail } from '../api/process';
import { ResourceState } from '../ui/ResourceState';
import { hhmm } from '../ui/format';
import { useResource } from '../ui/useResource';
import {
  breakMs,
  production,
  PRODUCTION_TAG,
  reelTally,
  scrap,
  seriesOf,
  shiftScore,
  shiftWindow,
  SPEED_TAG,
  timelineEvents,
  type Window,
} from './turno/derive';
import { PageHeader } from '../ui/PageHeader';
import { PageSection, SectionTitle } from '../ui/SectionTitle';
import { Seg } from '../ui/Seg';
import { Atencao } from './turno/Atencao';
import { Indicadores } from './turno/Indicadores';
import { Registro } from './turno/Registro';
import { handoverItems, standingAlarms } from './turno/Support';
import { Timeline, WINDOW_LABEL, type TimelineWindow } from './turno/Timeline';
import { UltimosTurnos } from './turno/UltimosTurnos';

/**
 * Turno — o que aconteceu, onde estamos e o que fica para o próximo.
 *
 * A página tem três seções. **Agora**: a faixa de indicadores, a linha do tempo
 * e o "Precisa de atenção" ao lado. **Últimos turnos**: os mesmos quatro
 * números dos quatro últimos turnos, cortados no mesmo minuto. **Registro de
 * eventos**: a tabela de tudo o que aconteceu na janela, com filtro por tipo.
 *
 * Quase tudo é leitura da API. O que não é — as bobinas paradas pela qualidade
 * e a cola AKD — vem do cenário fixo, e o selo DEMONSTRAÇÃO da barra diz, uma
 * vez, que nesta sessão os números são de demonstração.
 */

export interface TurnoScreenProps {
  readonly gateway: DataGateway;
  readonly onSelectReel: (number: number) => void;
  readonly onOpenTag: (tag: string) => void;
  readonly onOpenNote: (number: string) => void;
  /** Abre o replay de uma quebra da linha do tempo. */
  readonly onOpenBreak: (id: string) => void;
}

const HOUR = 3_600_000;

/** Quantos turnos a comparação de baixo mostra, contando o em curso. */
const COMPARADOS = 4;

/** A dosagem de cola: a TAG do cenário que termina na bobina retida. */
const AKD_TAG = 'FIC-107';

export function TurnoScreen({
  gateway,
  onSelectReel,
  onOpenTag,
  onOpenNote,
  onOpenBreak,
}: TurnoScreenProps) {
  const [mode, setMode] = useState<TimelineWindow>('turno');

  const base = useResource(
    useCallback(
      async (signal: AbortSignal) => {
        const [shifts, values] = await Promise.all([
          gateway.shifts({ limit: COMPARADOS }, signal),
          gateway.processValues({}, signal),
        ]);
        const current = shifts.shifts.find((shift) => shift.endedAt === null) ?? shifts.shifts[0];
        if (!current) return null;
        /**
         * O detalhe dos quatro turnos, de uma vez.
         *
         * A comparação de baixo precisa das bobinas e das quebras de cada um —
         * `shiftScore` conta nos primeiros N minutos, e a lista de turnos não
         * traz nem bobina nem quebra. Um turno que falhe vira `null` e sai da
         * comparação: perder uma coluna é melhor que derrubar a tela do turno
         * em curso por causa de um turno de ontem.
         */
        const details = await Promise.all(
          shifts.shifts
            .slice(0, COMPARADOS)
            .map((shift) => gateway.shift(shift.id, signal).catch(() => null)),
        );
        const detail = details.find((item) => item?.shift.id === current.id);
        if (!detail) return null;
        return {
          detail,
          values,
          others: details.filter((item): item is ShiftDetail => item !== null),
        };
      },
      [gateway],
    ),
    { isEmpty: (data) => data === null },
  );

  return (
    <ResourceState
      resource={base}
      label="o turno"
      emptyMessage="Nenhum turno registrado ainda. A simulação precisa rodar pelo menos um intervalo."
    >
      {(data) =>
        data ? (
          <ShiftBody
            gateway={gateway}
            detail={data.detail}
            values={data.values}
            others={data.others}
            mode={mode}
            onMode={setMode}
            onSelectReel={onSelectReel}
            onOpenTag={onOpenTag}
            onOpenNote={onOpenNote}
            onOpenBreak={onOpenBreak}
          />
        ) : null
      }
    </ResourceState>
  );
}

interface Base {
  readonly detail: ShiftDetail;
  readonly values: ProcessValues;
  readonly others: readonly ShiftDetail[];
}

function windowOf(mode: TimelineWindow, shift: Window, now: number): Window {
  if (mode === '24h') return { from: now - 24 * HOUR, to: now };
  if (mode === '3turnos') return { from: shift.from - 16 * HOUR, to: shift.to };
  return shift;
}

function ShiftBody({
  gateway,
  detail,
  values,
  others,
  mode,
  onMode,
  onSelectReel,
  onOpenTag,
  onOpenNote,
  onOpenBreak,
}: Base & {
  readonly gateway: DataGateway;
  readonly mode: TimelineWindow;
  readonly onMode: (mode: TimelineWindow) => void;
  readonly onSelectReel: (number: number) => void;
  readonly onOpenTag: (tag: string) => void;
  readonly onOpenNote: (number: string) => void;
  readonly onOpenBreak: (id: string) => void;
}) {
  const { shift } = detail;
  const now = Date.parse(values.ts);
  const shiftWin = shiftWindow(shift);
  const window = windowOf(mode, shiftWin, now);

  const rest = useResource(
    useCallback(
      async (signal: AbortSignal) => {
        const query = {
          from: new Date(window.from),
          to: new Date(Math.min(now, window.to)),
          buckets: 240,
        };
        const [
          speed,
          prod,
          reels,
          breaks,
          grades,
          setpoints,
          alarms,
          holds,
          fixed,
          notes,
          suggestions,
        ] = await Promise.all([
          gateway.tagTrend(SPEED_TAG, query, signal),
          gateway.tagTrend(PRODUCTION_TAG, query, signal),
          gateway.reels({ limit: 40 }, signal),
          gateway.webBreaks({ limit: 50 }, signal),
          gateway.gradeChanges({ limit: 20 }, signal),
          gateway.setpointChanges({ limit: 50 }, signal),
          gateway.alarms({ limit: 200 }, signal),
          gateway.reelHolds(signal),
          gateway.fixedProcess(signal),
          gateway.notes({ limit: 50 }, signal),
          gateway.noteSuggestions({ status: 'sugerida', limit: 20 }, signal),
        ]);
        return {
          speed,
          prod,
          reels,
          breaks,
          grades,
          setpoints,
          alarms,
          holds,
          fixed,
          notes,
          suggestions,
        };
      },
      [gateway, window.from, window.to, now],
    ),
  );

  return (
    <ResourceState resource={rest} label="a linha do tempo">
      {(data) => {
        const speedSeries = seriesOf(data.speed, now);
        const prodSeries = seriesOf(data.prod, now);
        const speedVar = processVariable(SPEED_TAG);
        const prodWin = production(prodSeries, window, now);
        const prodShift = production(prodSeries, shiftWin, now);
        const shiftBreaks = data.breaks.webBreaks.filter((item) => item.shiftId === shift.id);
        const shiftReels = data.reels.reels.filter((reel) => reel.shiftId === shift.id);
        /**
         * A cola agora é TAG de verdade, e o alarme dela é do motor.
         *
         * Até a Fase 3 os dois vinham do dado fixo: o valor era uma curva
         * escrita à mão e o alarme, um objeto montado no front. Hoje a
         * `FIC-107` é malha do catálogo, a queda é um cenário do simulador e o
         * alarme de `L` sobe como o de qualquer outra — então a pendência da
         * passagem só aparece quando a queda realmente aconteceu.
         */
        const akd = values.values.find((v) => v.tag === AKD_TAG) ?? null;
        const akdAlarm =
          data.alarms.alarms.find(
            (alarm) => alarm.tag === AKD_TAG && alarm.limit === 'L' && isStanding(alarm),
          ) ?? null;

        const events = timelineEvents({
          window,
          now,
          breaks: data.breaks.webBreaks,
          grades: data.grades.gradeChanges,
          setpoints: data.setpoints.changes,
          alarms: data.alarms.alarms,
          fixedAlarms: data.fixed.alarms,
          holds: data.holds.holds,
          rounds: detail.rounds,
        });

        const pv = new Map<string, number>([
          ...values.values.map((v) => [v.tag, v.value] as const),
          ...data.fixed.values.map((v) => [v.tag, v.value] as const),
        ]);

        const until = Math.min(now, shiftWin.to);
        const elapsedMin = (until - shiftWin.from) / 60_000;
        const breakMinutes =
          shiftBreaks.reduce((total, item) => total + breakMs(item, now), 0) / 60_000;

        const items = handoverItems({
          handover: shift.handover,
          holds: data.holds.holds,
          akd:
            akd && akdAlarm
              ? {
                  since: akdAlarm.raisedAt,
                  value: akd.value,
                  // a rota de lista não traz setpoint; o alvo do catálogo é o que a malha persegue
                  sp: akd.setpoint ?? processVariable(AKD_TAG)?.target ?? null,
                }
              : null,
          notes: data.notes.notes
            .filter((note) => note.status !== 'encerrada' && note.priority <= 2)
            .slice(0, 3),
          round: detail.rounds[0] ?? null,
          suggestions: data.suggestions.suggestions,
          onOpenNote,
          onOpenTag,
        });

        /**
         * A comparação corta todos os turnos no minuto do turno em curso.
         *
         * Arredondado ao minuto porque é a unidade em que o cabeçalho e o
         * título do bloco falam dela — "nos primeiros 240 min" tem de ser o
         * mesmo 240 que o corte usou.
         */
        const corte = Math.round(elapsedMin);
        const scores = others.map((item) => shiftScore(item, corte, shift.id));

        return (
          <>
            {/*
              O cabeçalho é da tela, e os números dele são do turno.

              Janela, quanto já correu e a entrega: é o que alguém pergunta ao
              abrir a tela. O segmentado da janela manda na tela inteira, não
              só na linha do tempo, e por isso fica aqui.
            */}
            <PageHeader
              title={`Turno ${shift.letter}`}
              context={
                <>
                  {hhmm(new Date(shiftWin.from).toISOString())}–
                  {hhmm(new Date(shiftWin.to).toISOString())} ·{' '}
                  <b className="font-mono font-semibold text-fg">{Math.round(elapsedMin)}</b> de{' '}
                  <span className="font-mono">
                    {Math.round((shiftWin.to - shiftWin.from) / 60_000)}
                  </span>{' '}
                  min · entrega às {hhmm(new Date(shiftWin.to).toISOString())}
                </>
              }
              index={[
                { id: 't-agora', label: 'Agora' },
                { id: 't-comp', label: 'Últimos turnos' },
                { id: 't-ev', label: 'Eventos' },
              ]}
              actions={
                <Seg
                  label="Janela"
                  value={mode}
                  onChange={onMode}
                  options={(Object.keys(WINDOW_LABEL) as TimelineWindow[]).map((item) => ({
                    value: item,
                    label: WINDOW_LABEL[item],
                    disabled: gateway.kind === 'demo' && item !== 'turno',
                    title:
                      gateway.kind === 'demo' && item !== 'turno'
                        ? 'O instantâneo de demonstração tem só o turno em curso.'
                        : WINDOW_LABEL[item],
                  }))}
                />
              }
            />
            <PageSection id="t-agora">
              <Indicadores
                prod={prodShift}
                breaks={shiftBreaks.length}
                breakMinutes={breakMinutes}
                scrap={scrap(shiftReels, shiftBreaks, prodSeries, prodShift.nowT, now)}
                elapsedMin={elapsedMin}
                reels={reelTally(shiftReels, data.holds.holds)}
              />
              {/*
                A coluna da direita tem largura fixa, e a esquerda fica com o
                resto: 440 px é o que o protótipo reserva para "Precisa de
                atenção", e a linha do tempo é o desenho que ganha com cada
                pixel a mais de largura — ela tem oito horas no eixo.

                `min-h-0` não entra aqui: sem rolagem própria, ele encolheria a
                coluna até a altura da linha da grade e o conteúdo sairia por
                baixo, desenhando por cima da seção seguinte.
              */}
              <div className="mt-4 grid grid-cols-[minmax(0,1fr)_440px] items-start gap-4">
                <Timeline
                  window={window}
                  now={now}
                  mode={mode}
                  onMode={onMode}
                  unavailable={gateway.kind === 'demo' ? ['24h', '3turnos'] : []}
                  speed={speedSeries}
                  speedScale={{
                    min: speedVar?.min ?? 1200,
                    max: speedVar?.max ?? 1300,
                    target: speedVar?.target ?? null,
                  }}
                  prod={prodWin}
                  reels={data.reels.reels}
                  holds={data.holds.holds}
                  events={events}
                  onOpenReel={onSelectReel}
                  onOpenTag={onOpenTag}
                  onOpenBreak={onOpenBreak}
                />
                <Atencao
                  alarms={standingAlarms(data.alarms.alarms, data.fixed.alarms)}
                  items={items}
                  values={pv}
                  now={now}
                  deliverAt={hhmm(new Date(shiftWin.to).toISOString())}
                  onOpenTag={onOpenTag}
                />
              </div>
            </PageSection>
            <PageSection id="t-comp">
              <SectionTitle
                title="Últimos turnos"
                hint={`mesmo intervalo de ${String(corte)} min, para comparar justo`}
              />
              <UltimosTurnos scores={scores} minutes={corte} />
            </PageSection>
            <PageSection id="t-ev">
              <Registro
                events={events}
                onOpenTag={onOpenTag}
                onOpenReel={onSelectReel}
                onOpenBreak={onOpenBreak}
              />
            </PageSection>
          </>
        );
      }}
    </ResourceState>
  );
}
