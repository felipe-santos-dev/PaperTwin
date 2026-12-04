import { useCallback, useMemo, useState } from 'react';
import {
  gradeInForceAt,
  gsmTolerance,
  processVariable,
  type GradeChange,
  type WebBreak,
} from '@mp1/shared';

import type { CdMap, ReelHold } from '../api/fixtures';
import type { DataGateway } from '../api/gateway';
import type { ReelView } from '../api/process';
import { fraction } from '../ui/chart/scale';
import { seriesOf, valueAt, type Point } from '../ui/chart/series';
import { hhmm, int, num } from '../ui/format';
import { Lanes } from '../ui/Lanes';
import { PageHeader } from '../ui/PageHeader';
import { PageSection, SectionTitle } from '../ui/SectionTitle';
import { Panel } from '../ui/Panel';
import { ResourceState } from '../ui/ResourceState';
import { useResource } from '../ui/useResource';
import { useWidth } from '../ui/useWidth';
import { breakMarks, merge, outRuns, reelLength, reelSpan, type Span } from './bobinas/derive';
import { Destino } from './bobinas/Destino';
import { Rastreabilidade } from './bobinas/Rastreabilidade';

/**
 * Bobinas — o que saiu da máquina, bobina a bobina.
 *
 * Em cima, uma faixa por bobina com o comprimento, os trechos em que o QCS viu
 * a folha fora da tolerância e as quebras. Embaixo, a bobina escolhida: o mapa
 * de umidade CD × MD e o perfil MD das três propriedades do QCS.
 *
 * Os trechos fora e o perfil MD saem da tendência real do QCS na janela da
 * bobina. O mapa CD × MD e as bobinas retidas são dado fixo, com selo.
 */

export interface BobinasScreenProps {
  readonly gateway: DataGateway;
  readonly selected: number | null;
  readonly onSelect: (number: number | null) => void;
  /** Abre o replay de uma quebra do período. */
  readonly onOpenBreak?: (id: string) => void;
}

/** As três propriedades do QCS que a faixa e o perfil olham. */
const QCS = [
  { tag: 'AIC-902', label: 'Gramatura', key: 'basisWeightGsm' },
  { tag: 'AIC-903', label: 'Umidade', key: 'moisturePct' },
  { tag: 'AIC-905', label: 'Espessura', key: 'caliperUm' },
] as const;

const REELS = 24;

/** Quantas bobinas a lista mostra antes do "ver todas ›". */
const PRIMEIRAS = 10;

export function BobinasScreen({ gateway, selected, onSelect, onOpenBreak }: BobinasScreenProps) {
  const data = useResource(
    useCallback(
      async (signal: AbortSignal) => {
        const [reels, values, breaks, holds, grades, alarms, setpoints] = await Promise.all([
          gateway.reels({ limit: REELS }, signal),
          gateway.processValues({}, signal),
          gateway.webBreaks({ limit: 100 }, signal),
          gateway.reelHolds(signal),
          gateway.gradeChanges({ limit: 20 }, signal),
          // a rastreabilidade pergunta o que aconteceu na máquina enquanto a bobina enrolava
          gateway.alarms({ limit: 200 }, signal),
          gateway.setpointChanges({ limit: 100 }, signal),
        ]);
        const now = Date.parse(values.ts);
        const oldest = reels.reels.at(-1);
        const from = oldest ? Date.parse(oldest.startedAt) : now - 3_600_000;
        const query = { from: new Date(from), to: new Date(now), buckets: 720 };
        const comum = {
          reels: reels.reels,
          values,
          breaks: breaks.webBreaks,
          holds: holds.holds,
          grades: grades.gradeChanges,
          alarms: alarms.alarms,
          setpoints: setpoints.changes,
          now,
        };
        if (reels.reels.length === 0) return { ...comum, trends: [] };
        const trends = await Promise.all(
          QCS.map((item) => gateway.tagTrend(item.tag, query, signal).catch(() => null)),
        );
        return { ...comum, trends };
      },
      [gateway],
    ),
    { isEmpty: (result) => result.reels.length === 0 },
  );

  return (
    <ResourceState
      resource={data}
      label="as bobinas"
      emptyMessage="Nenhuma bobina fechada ainda. A primeira leva cerca de 53 min."
    >
      {(result) => {
        const series = result.trends.map((trend) => (trend ? seriesOf(trend, result.now) : []));
        const speed = result.values.values.find((v) => v.tag === 'SIC-1104')?.value ?? null;
        const pick =
          result.reels.find((reel) => reel.number === selected) ??
          result.reels.find((reel) => reel.endedAt !== null) ??
          result.reels[0];
        const fechadas = result.reels.filter((reel) => reel.endedAt !== null);
        const destino = (reel: (typeof fechadas)[number]) =>
          result.holds.find((hold) => hold.reelNumber === reel.number)?.status ?? reel.disposition;
        const quantas = (d: string) => fechadas.filter((reel) => destino(reel) === d).length;
        const retidas = result.holds.filter((hold) => hold.status === 'retida').length;
        return (
          <>
            <PageHeader
              title="Bobinas"
              context={
                <>
                  <b className="font-mono font-semibold text-fg">{fechadas.length}</b> bobinas ·{' '}
                  <span className="font-mono">
                    {int(fechadas.reduce((t, reel) => t + (reel.weightT ?? 0), 0))}
                  </span>{' '}
                  t · <span className="font-mono">{quantas('rebaixada')}</span> rebaixadas ·{' '}
                  <span className="font-mono">{quantas('segregada')}</span> segregadas
                  {retidas > 0 ? (
                    <>
                      {' · '}
                      <span className="font-mono text-spec-out">{retidas}</span> retidas
                    </>
                  ) : null}
                </>
              }
              index={[
                { id: 'b-prod', label: 'Produção' },
                { id: 'b-mapa', label: 'Mapa CD×MD' },
                { id: 'b-rast', label: 'Rastreabilidade' },
              ]}
            />
            <PageSection id="b-prod">
              <ReelList
                reels={result.reels}
                holds={result.holds}
                breaks={result.breaks}
                series={series}
                grades={result.grades}
                now={result.now}
                speed={speed}
                selected={pick?.number ?? null}
                onSelect={onSelect}
                onOpenBreak={onOpenBreak}
              />
            </PageSection>
            {pick ? (
              <>
                <PageSection id="b-mapa">
                  <SectionTitle
                    title={`Bobina ${String(pick.number)}`}
                    hint={
                      <>
                        {hhmm(pick.startedAt)}–
                        {pick.endedAt === null ? 'agora' : hhmm(pick.endedAt)}
                        {reelLength(pick, result.now, speed) !== null
                          ? ` · ${num((reelLength(pick, result.now, speed) ?? 0) / 1000, 1)} km`
                          : ''}
                        {' · '}
                        {result.holds.find((hold) => hold.reelNumber === pick.number)?.reason ??
                          pick.dispositionReason ??
                          (pick.endedAt === null
                            ? 'na Pope; o destino é decidido quando ela fecha'
                            : 'dentro da especificação')}
                      </>
                    }
                  />
                  {/* `min-h-88`: com a pagina rolando, painel que nao cabe cresce */}
                  <div className="grid min-h-88 grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-4">
                    <CdPanel
                      gateway={gateway}
                      reel={pick}
                      hold={result.holds.find((hold) => hold.reelNumber === pick.number) ?? null}
                      now={result.now}
                      speed={speed}
                      outside={QCS.some(
                        (item, i) =>
                          outOf(
                            series[i] ?? [],
                            item.tag,
                            reelSpan(pick, result.now),
                            result.grades,
                          ).runs.length > 0,
                      )}
                    />
                    <MdProfile
                      reel={pick}
                      series={series}
                      grades={result.grades}
                      now={result.now}
                      speed={speed}
                    />
                  </div>
                </PageSection>
                <PageSection id="b-rast">
                  <SectionTitle
                    title="Rastreabilidade"
                    hint="o que aconteceu na máquina enquanto a bobina enrolava, e onde o dia parou"
                  />
                  <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] items-start gap-4">
                    <Rastreabilidade
                      reel={pick}
                      now={result.now}
                      breaks={result.breaks}
                      grades={result.grades}
                      setpoints={result.setpoints}
                      alarms={result.alarms}
                      holds={result.holds}
                      onOpenBreak={onOpenBreak}
                    />
                    <Destino reels={fechadas} holds={result.holds} />
                  </div>
                </PageSection>
              </>
            ) : null}
          </>
        );
      }}
    </ResourceState>
  );
}

/**
 * A tolerância de uma TAG do QCS no instante `at`.
 *
 * Para a gramatura ela segue a gramatura em vigor — ver `gsmTolerance`. Para a
 * umidade e a espessura ficam os L/H do catálogo: a umidade final não depende
 * da gramatura, e para a espessura o projeto não tem regra declarada que
 * dependa dela, então inventar uma aqui seria pior que usar a do catálogo.
 */
export function toleranceOf(
  tag: string,
  grades: readonly GradeChange[],
  at: number,
): readonly [number | null, number | null] {
  const variable = processVariable(tag);
  const limits = variable?.limits;

  if (tag === 'AIC-902') {
    const gsm = gradeInForceAt(grades, at, variable?.target ?? 75);
    return gsmTolerance(gsm);
  }

  return [limits?.l ?? limits?.ll ?? null, limits?.h ?? limits?.hh ?? null];
}

function outOf(series: readonly Point[], tag: string, span: Span, grades: readonly GradeChange[]) {
  /**
   * A gramatura em vigor é a do **início** da bobina.
   *
   * Uma bobina que pega a troca no meio é justamente a que é rebaixada, e o
   * trecho fora que esta conta acha é a evidência disso. Medir o começo dela
   * contra a tolerância nova esconderia o trecho.
   */
  const [lo, hi] = toleranceOf(tag, grades, span.from);
  return outRuns(series, span, lo, hi);
}

/* ---------------------------------------------------------------- faixas */

const DEST: Readonly<Record<string, string>> = {
  aprovada: 'border-band text-fg-2',
  rebaixada: 'border-spec-out text-fg',
  segregada: 'border-spec-out bg-spec-out/20 text-fg',
};

function ReelList({
  reels,
  holds,
  breaks,
  series,
  grades,
  now,
  speed,
  selected,
  onSelect,
  onOpenBreak,
}: {
  readonly reels: readonly ReelView[];
  readonly holds: readonly ReelHold[];
  readonly breaks: readonly WebBreak[];
  readonly series: readonly (readonly Point[])[];
  readonly grades: readonly GradeChange[];
  readonly now: number;
  readonly speed: number | null;
  readonly selected: number | null;
  readonly onSelect: (number: number) => void;
  readonly onOpenBreak: ((id: string) => void) | undefined;
}) {
  const [tudo, setTudo] = useState(false);
  const holdOf = new Map(holds.map((hold) => [hold.reelNumber, hold]));
  const lengths = reels.map((reel) => reelLength(reel, now, speed));
  const longest = Math.max(1, ...lengths.map((value) => value ?? 0));
  const scaleM = Math.ceil((longest * 1.02) / 20_000) * 20_000;
  const ticks = Array.from({ length: scaleM / 20_000 + 1 }, (_, i) => i * 20_000);
  const day = reels[0] ? new Date(reels[0].startedAt) : null;

  return (
    <Panel
      help="bobinas.lista"
      title={
        <span className="text-[16px]">
          Bobinas jumbo
          {day
            ? ` · ${String(day.getDate()).padStart(2, '0')}/${String(day.getMonth() + 1).padStart(2, '0')}`
            : ''}
        </span>
      }
      label="Bobinas jumbo"
      // a contagem do dia subiu para o cabeçalho da tela
      context="clique numa bobina para o perfil dela"
      aside={
        <span className="flex items-center gap-4 text-[11px] text-fg-2">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-4 bg-track" />
            QCS dentro
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-4 bg-spec-out" />
            QCS fora
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-0.5 bg-alarm-1" />
            quebra
          </span>
        </span>
      }
      /*
        Sem altura máxima, e sem rolagem.

        `max-h-142` existia para a lista de 24 bobinas não empurrar o mapa CD
        para fora da tela, e o preço era rolagem dentro do painel — que é
        justamente o que a regra "só a página rola" proíbe. Agora a lista mostra
        as primeiras e oferece "ver todas ›": o painel tem a altura do que
        mostra, e quem quer as 24 pede.
      */
      bodyClassName="flex min-h-0 flex-col"
    >
      <div className="grid grid-cols-[58px_52px_minmax(0,1fr)_104px_56px] items-end gap-x-2 text-[11px] text-fg-3 largo:grid-cols-[68px_62px_minmax(0,1fr)_124px_64px]">
        <span className="font-mono">bobina</span>
        <span className="font-mono">início</span>
        {/*
          Cada rótulo é deslocado pela própria posição.

          Com `left` sozinho, o rótulo começa na marca e cresce para a direita —
          então o último, em 100 %, começava na borda da coluna e seguia para
          dentro de "destino": era o "80 km" em cima do cabeçalho vizinho.
          Deslocando cada um por `-posição × largura dele`, o primeiro fica
          alinhado à esquerda, o último à direita, e os do meio proporcionalmente
          entre os dois. Nenhum passa da coluna, em qualquer largura de tela.
        */}
        <div className="relative h-4">
          {ticks.map((m) => {
            const f = fraction(m, 0, scaleM);
            return (
              <span
                key={m}
                className="absolute font-mono text-[10px] whitespace-nowrap"
                style={{
                  left: `${(f * 100).toFixed(2)}%`,
                  transform: `translateX(${String(-f * 100)}%)`,
                }}
              >
                {m === 0 ? '0' : `${String(m / 1000)} km`}
              </span>
            );
          })}
        </div>
        <span className="font-mono">destino</span>
        <span className="text-right font-mono">massa</span>
      </div>
      <ul className="min-h-0 flex-1">
        {(tudo ? reels : reels.slice(0, PRIMEIRAS)).map((reel, index) => {
          const span = reelSpan(reel, now);
          const length = lengths[index] ?? null;
          const barW = length === null ? 0 : fraction(length, 0, scaleM);
          const runs = merge(
            QCS.flatMap((item, i) => outOf(series[i] ?? [], item.tag, span, grades).runs),
          );
          const marks = breakMarks(breaks, span);
          const hold = holdOf.get(reel.number);
          const open = reel.endedAt === null;
          const active = reel.number === selected;
          const destino = hold ? hold.status : open ? 'em formação' : (reel.disposition ?? '—');
          const destClass = hold
            ? hold.status === 'retida'
              ? 'border-spec-out bg-spec-out text-[#1a0a14]'
              : 'border-spec-out text-fg'
            : open
              ? 'border-fg-3 text-fg'
              : (DEST[reel.disposition ?? ''] ?? 'border-band text-fg-2');

          return (
            <li key={reel.number}>
              <button
                type="button"
                aria-pressed={active}
                aria-label={`Bobina ${String(reel.number)}`}
                onClick={() => {
                  onSelect(reel.number);
                }}
                title={
                  [
                    reel.dispositionReason,
                    hold ? `${hold.status} (ilustrativo): ${hold.reason}` : null,
                    reel.splices > 0 ? `${String(reel.splices)} emenda(s)` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || undefined
                }
                className={`grid h-5 w-full grid-cols-[58px_52px_minmax(0,1fr)_104px_56px] items-center gap-x-2 border text-left largo:grid-cols-[68px_62px_minmax(0,1fr)_124px_64px] ${
                  active ? 'border-action bg-hover' : 'border-transparent hover:bg-hover'
                }`}
              >
                <span className={`pl-1.5 font-mono text-[12px] ${active ? 'text-fg' : 'text-fg'}`}>
                  {reel.number}
                </span>
                <span className="font-mono text-[11px] text-fg-3">{hhmm(reel.startedAt)}</span>
                <span className="relative block h-5">
                  <span
                    className={`absolute top-1.5 left-0 h-2 ${open ? 'bg-track/70' : 'bg-track'}`}
                    style={{ width: `${(barW * 100).toFixed(2)}%` }}
                  />
                  {runs.map((run) => (
                    <span
                      key={run.from}
                      className="absolute top-1 h-3 bg-spec-out"
                      style={{
                        left: `${(run.from * barW * 100).toFixed(2)}%`,
                        width: `${(Math.max(0.002, (run.to - run.from) * barW) * 100).toFixed(2)}%`,
                      }}
                    />
                  ))}
                  {marks.map((at) => (
                    <span
                      key={at}
                      className="absolute top-0.5 h-4 w-0.5 bg-alarm-1"
                      style={{ left: `${(at * barW * 100).toFixed(2)}%` }}
                    />
                  ))}
                  {/*
                    A barra longa leva o rótulo para dentro dela, não para fora.

                    O arranjo anterior media de `right` e então empurrava o
                    rótulo 100 % + 6 px **para a direita** — ou seja, para fora
                    da barra, que é justamente o lado que não tem espaço quando
                    a barra é longa. O "66,5 km · 1 emenda" da bobina mais longa
                    entrava na coluna "destino" por esse caminho.

                    Agora, da marca dos 72 % em diante, o rótulo é ancorado no
                    fim da barra e deslocado para a esquerda: ele passa a correr
                    por cima da barra, que é escura e o aguenta.

                    ## O que a barra escura não aguentava

                    A barra escura, sim; a rosa, não. Quando a bobina tem trecho
                    fora de especificação, o `bg-spec-out` cobre o fim da barra —
                    e o "66,5 km" cinza por cima do rosa simplesmente desaparece,
                    que foi o que a revisão viu na 9088. Então o rótulo que corre
                    por dentro da barra ganhou fundo próprio, da cor do painel, e
                    assume a cor do fora de especificação quando há trecho fora:
                    ele deixa de depender do que está embaixo e passa a dizer, na
                    cor, que aquela bobina tem trecho fora. O trecho rosa continua
                    visível antes e depois do rótulo, e a contagem de emendas e o
                    motivo seguem no `title` da linha.
                  */}
                  {length !== null ? (
                    <span
                      className={`absolute top-0 font-mono text-[10px] whitespace-nowrap ${
                        barW > 0.72
                          ? `bg-panel px-1 ${runs.length > 0 ? 'text-spec-out' : 'text-fg-2'}`
                          : 'text-fg-2'
                      }`}
                      style={
                        barW > 0.72
                          ? {
                              left: `${(barW * 100).toFixed(2)}%`,
                              transform: 'translateX(calc(-100% - 6px))',
                              top: -1,
                            }
                          : { left: `calc(${(barW * 100).toFixed(2)}% + 6px)`, top: -1 }
                      }
                    >
                      {num(length / 1000, 1)} km
                      {reel.splices > 0
                        ? ` · ${String(reel.splices)} emenda${reel.splices > 1 ? 's' : ''}`
                        : ''}
                    </span>
                  ) : null}
                </span>
                <span className="flex min-w-0">
                  <span
                    title={destino}
                    className={`min-w-0 truncate border px-1.5 text-[11px] leading-4 ${destClass}`}
                  >
                    {destino}
                  </span>
                </span>
                <span className="pr-1.5 text-right">
                  <span className="font-mono text-[12px]">
                    {reel.weightT ? num(reel.weightT, 1) : '—'}
                  </span>
                  <span className="ml-0.5 text-[10px] text-fg-3">t</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {reels.length > PRIMEIRAS ? (
        <button
          type="button"
          onClick={() => {
            setTudo((valor) => !valor);
          }}
          className="mt-1 self-start text-[12px] text-action hover:text-action-hover"
        >
          {tudo ? '‹ mostrar as primeiras' : 'ver todas ›'}{' '}
          <span className="font-mono text-fg-3">
            {tudo
              ? `${String(reels.length)} de ${String(reels.length)}`
              : `${String(PRIMEIRAS)} de ${String(reels.length)}`}
          </span>
        </button>
      ) : null}

      <Quebras breaks={breaks} onOpenBreak={onOpenBreak} />
    </Panel>
  );
}

/**
 * As quebras do período, cada uma a um clique do replay.
 *
 * Elas já apareciam como um traço vermelho na faixa da bobina, mas um traço de
 * 2 px numa linha de 20 px não é um alvo de clique nem um caminho de teclado.
 * A lista embaixo é o que torna o replay alcançável de Bobinas — que é onde
 * alguém está quando percebe que uma bobina terminou mais curta do que devia.
 */
function Quebras({
  breaks,
  onOpenBreak,
}: {
  readonly breaks: readonly WebBreak[];
  readonly onOpenBreak: ((id: string) => void) | undefined;
}) {
  if (breaks.length === 0 || !onOpenBreak) return null;

  return (
    <div className="mt-2 flex shrink-0 flex-wrap items-center gap-2 border-t border-line pt-2 text-[11px] text-fg-3">
      <span className="flex items-center gap-1.5">
        <span className="h-3 w-0.5 bg-alarm-1" />
        quebras no período:
      </span>
      {breaks.map((item) => (
        <button
          key={item.id}
          type="button"
          title={item.probableCause}
          onClick={() => {
            onOpenBreak(item.id);
          }}
          className="border border-line-strong px-1.5 py-px font-mono text-[11px] text-fg-2 hover:border-action hover:text-action"
        >
          {hhmm(item.startedAt)} · replay
        </button>
      ))}
    </div>
  );
}

/* ----------------------------------------------------------- mapa CD × MD */

/** As classes de cor do mapa, da mais seca à mais úmida, em torno da tolerância. */
function bins(lo: number, hi: number, target: number) {
  const edge = (hi - lo) * 0.15;
  return [
    {
      label: `> ${num(hi + 0.2, 1)}`,
      test: (v: number) => v > hi + 0.2,
      color: 'var(--color-spec-out)',
    },
    {
      label: `${num(hi, 1)}–${num(hi + 0.2, 1)}`,
      test: (v: number) => v > hi,
      color: 'var(--color-spec-edge-line)',
    },
    {
      label: `${num(hi - edge, 2)}–${num(hi, 1)}`,
      test: (v: number) => v > hi - edge,
      color: 'var(--color-spec-edge)',
    },
    { label: num(target + 0.2, 1), test: (v: number) => v > target + 0.2, color: '#5d6673' },
    { label: num(target + 0.1, 1), test: (v: number) => v > target + 0.1, color: '#3a424e' },
    { label: `${num(target, 1)} alvo`, test: (v: number) => v >= target - 0.1, color: '#262d36' },
    { label: num(target - 0.2, 1), test: (v: number) => v >= lo + edge, color: '#1d232b' },
    {
      label: `${num(lo, 1)}–${num(lo + edge, 2)}`,
      test: (v: number) => v >= lo,
      color: 'var(--color-spec-edge)',
    },
    { label: `< ${num(lo, 1)}`, test: () => true, color: 'var(--color-spec-out)' },
  ];
}

function CdPanel({
  gateway,
  reel,
  hold,
  now,
  speed,
  outside,
}: {
  readonly gateway: DataGateway;
  readonly reel: ReelView;
  readonly hold: ReelHold | null;
  readonly now: number;
  readonly speed: number | null;
  readonly outside: boolean;
}) {
  const map = useResource(
    useCallback(
      (signal: AbortSignal) => gateway.cdMap(reel.number, signal),
      [gateway, reel.number],
    ),
  );
  const length = reelLength(reel, now, speed);
  const open = reel.endedAt === null;

  return (
    <Panel
      help="bobinas.mapa"
      title="Umidade CD × MD"
      label="Umidade CD × MD"
      /*
        O cabeçalho ficou com o que é do mapa.

        Bobina, janela, comprimento e o motivo da retenção subiram para o título
        da seção, que fala da bobina escolhida e vale para os dois painéis. Aqui
        fica a massa — que o mapa não mostra — e o veredito do QCS, que é a
        pergunta que o mapa responde.
      */
      context={
        <span className="min-w-0 truncate">
          {reel.weightT ? (
            <>
              <span className="font-mono text-fg">{num(reel.weightT, 1)}</span> t ·{' '}
            </>
          ) : null}
          {open ? 'na Pope' : (hold?.status ?? reel.disposition ?? 'fechada')}
        </span>
      }
      aside={
        <span className="min-w-0 truncate">
          {outside ? 'QCS fora em trecho da bobina' : 'QCS dentro em toda a bobina'}
        </span>
      }
      bodyClassName="min-h-0"
    >
      <ResourceState resource={map} label="o mapa CD">
        {(data) => <CdGrid map={data} lengthM={length} />}
      </ResourceState>
    </Panel>
  );
}

/** A célula debaixo do cursor no mapa CD. */
interface Celula {
  readonly row: number;
  readonly col: number;
  readonly value: number;
  readonly x: number;
  readonly y: number;
}

function CdGrid({ map, lengthM }: { readonly map: CdMap; readonly lengthM: number | null }) {
  const [ref, width] = useWidth<HTMLDivElement>(900);
  const [at, setAt] = useState<Celula | null>(null);
  const variable = processVariable(map.tag);
  const lo = variable?.limits.l ?? 4.3;
  const hi = variable?.limits.h ?? 5.3;
  const target = variable?.target ?? 4.8;
  const scale = useMemo(() => bins(lo, hi, target), [lo, hi, target]);
  const rows = map.values.length;
  const cols = map.values[0]?.length ?? 0;
  const height = 240;
  const cw = width / Math.max(1, cols);
  const ch = height / Math.max(1, rows);

  return (
    <div className="flex h-full gap-3">
      <div
        className="flex w-8 shrink-0 flex-col justify-between pb-6 font-mono text-[10px] text-fg-3"
        style={{ height: height + 24 }}
      >
        <span>LC</span>
        <span>{int(map.widthM / 2)} m</span>
        <span>LA</span>
      </div>
      <div ref={ref} className="relative min-w-0 flex-1">
        <svg
          role="img"
          aria-label={`Mapa de umidade da bobina ${String(map.reelNumber)}`}
          width={width}
          height={height}
          /*
            A leitura é um estado só, e não mil `<title>`.

            O mapa tem 60 × 18 células. Um `<title>` por retângulo seriam 1.080
            nós a mais no DOM para mostrar a mesma coisa com o atraso do balão
            nativo do navegador — e o balão nativo não dá para formatar o valor
            em português nem dizer em que quilômetro da bobina a célula está.
            A linha e a coluna saem da posição do cursor, por divisão.
          */
          onMouseMove={(event) => {
            const caixa = event.currentTarget.getBoundingClientRect();
            const c = Math.floor(((event.clientX - caixa.left) / caixa.width) * cols);
            const r = Math.floor(((event.clientY - caixa.top) / caixa.height) * rows);
            const value = map.values[r]?.[c];
            if (value === undefined) {
              setAt(null);
              return;
            }
            setAt({
              row: r,
              col: c,
              value,
              x: event.clientX - caixa.left,
              y: event.clientY - caixa.top,
            });
          }}
          onMouseLeave={() => {
            setAt(null);
          }}
        >
          {map.values.map((row, r) =>
            row.map((v, c) => (
              <rect
                key={`${String(r)}-${String(c)}`}
                x={c * cw}
                y={r * ch}
                width={cw + 0.5}
                height={ch + 0.5}
                fill={scale.find((bin) => bin.test(v))?.color ?? '#262d36'}
              />
            )),
          )}
          {at ? (
            <rect
              aria-hidden="true"
              x={at.col * cw}
              y={at.row * ch}
              width={cw + 0.5}
              height={ch + 0.5}
              fill="none"
              stroke="var(--color-fg)"
            />
          ) : null}
        </svg>
        {at ? (
          <div
            role="status"
            className="pointer-events-none absolute z-10 border border-line-strong bg-chrome px-2 py-1 text-[11px] whitespace-nowrap shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
            style={{
              left: at.x > width - 150 ? undefined : at.x + 10,
              right: at.x > width - 150 ? width - at.x + 10 : undefined,
              top: Math.min(at.y + 10, height - 40),
            }}
          >
            <span className="font-mono text-[12px] font-semibold text-fg">
              {num(at.value, 2)} %
            </span>
            <span className="ml-2 text-fg-2">
              zona CD <span className="font-mono">{at.row + 1}</span> de{' '}
              <span className="font-mono">{rows}</span>
              {lengthM !== null ? (
                <>
                  {' · '}
                  <span className="font-mono">
                    {num(((at.col + 0.5) / cols) * (lengthM / 1000), 1)}
                  </span>{' '}
                  km
                </>
              ) : null}
            </span>
          </div>
        ) : null}
        <div className="mt-1.5 flex justify-between font-mono text-[10px] text-fg-3">
          <span>0 km</span>
          <span>MD →</span>
          <span>{lengthM !== null ? `${num(lengthM / 1000, 1)} km` : '—'}</span>
        </div>
      </div>
      <ul className="w-28 shrink-0 text-[11px] text-fg-2">
        <li className="mb-1 text-fg-3">umidade %</li>
        {scale.map((bin) => (
          <li key={bin.label} className="flex items-center gap-2 font-mono leading-[17px]">
            <span className="size-2.5 shrink-0" style={{ background: bin.color }} />
            {bin.label}
          </li>
        ))}
      </ul>
    </div>
  );
}

/* --------------------------------------------------------------- perfil MD */

/**
 * Perfil MD das três propriedades do QCS, em faixas empilhadas.
 *
 * É o `Lanes` da fase 1 no uso para o qual ele foi desenhado: três grandezas
 * diferentes, um eixo só — aqui o eixo é **comprimento**, não tempo —, cada uma
 * com a banda de tolerância ao fundo e a escala de catálogo.
 *
 * A escala vem de `lo`/`hi`, e não dos dados, de propósito. Duas bobinas da
 * mesma gramatura com escalas ajustadas a cada uma fariam perfis idênticos
 * parecerem diferentes, e é justamente comparando bobinas que alguém usa esta
 * seção.
 */
function MdProfile({
  reel,
  series,
  grades,
  now,
  speed,
}: {
  readonly reel: ReelView;
  readonly series: readonly (readonly Point[])[];
  readonly grades: readonly GradeChange[];
  readonly now: number;
  readonly speed: number | null;
}) {
  const span = reelSpan(reel, now);
  const length = reelLength(reel, now, speed);
  const km = length !== null && length > 0 ? length / 1000 : null;

  const lanes = QCS.map((item, i) => {
    const variable = processVariable(item.tag);
    const [lo, hi] = toleranceOf(item.tag, grades, span.from);
    const points = series[i] ?? [];
    /**
     * `null` é buraco, e não NaN.
     *
     * `Lanes` corta a linha no `null` em vez de atravessar o vão com uma reta —
     * um trecho de bobina que o historiador não cobre não tem perfil, e ligar
     * as duas pontas inventaria um que ninguém mediu.
     */
    const samples = Array.from({ length: 160 }, (_, k) =>
      valueAt(points, span.from + (k / 159) * (span.to - span.from)),
    );
    const value = reel[item.key];
    const unit = variable?.unit ?? '';
    const out = value !== null && ((lo !== null && value < lo) || (hi !== null && value > hi));
    const dominio =
      lo !== null && hi !== null ? padDomain(lo, hi, samples) : ([null, null] as const);

    return {
      name: item.label,
      tag: lo !== null && hi !== null ? `tol. ${num(lo, 1)}–${num(hi, 1)}` : item.tag,
      values: samples,
      band: lo !== null && hi !== null ? ([lo, hi] as const) : null,
      lo: dominio[0],
      hi: dominio[1],
      value: value === null ? '—' : num(value, unit === 'g/m²' || unit === '%' ? 2 : 1),
      sub: unit,
      ...(out ? { valueColor: 'var(--color-spec-out)' } : {}),
    };
  });

  const vazio = lanes.every((lane) => lane.values.every((v) => v === null));

  return (
    <Panel
      help="bobinas.perfil"
      title="Perfil MD · média CD"
      context="banda = tolerância"
      aside="eixo = comprimento da bobina"
      bodyClassName="flex min-h-0 flex-col"
    >
      {/*
        O `Lanes` é desenhado mesmo sem série, e isso não é descuido.

        O nome da propriedade, a tolerância do catálogo e a média da bobina — que
        vem da própria bobina, não do historiador — são dado real, e são o que
        alguém olha primeiro. Esconder as três porque o historiador não cobre a
        janela trocaria três informações por uma frase. O que falta é a curva, e
        é só isso que a frase embaixo diz.
      */}
      <Lanes
        lanes={lanes}
        xLabels={
          km === null
            ? ['0 km', 'em formação']
            : ['0 km', `${num(km / 3, 1)} km`, `${num((2 * km) / 3, 1)} km`, `${num(km, 1)} km`]
        }
        laneHeight={112}
        labelWidth={120}
        valueWidth={84}
        label={`Perfil MD da bobina ${String(reel.number)}`}
      />
      {vazio ? (
        <p className="pt-2 text-[12px] text-fg-2">
          Sem curva: o historiador não cobre a janela desta bobina. Os números à direita são as
          médias que a própria bobina trouxe.
        </p>
      ) : null}
    </Panel>
  );
}

/** A tolerância com folga, aberta até onde a série for: valor fora não some do gráfico. */
function padDomain(lo: number, hi: number, values: readonly (number | null)[]): [number, number] {
  const pad = (hi - lo) * 0.6;
  const finite = values.filter((v): v is number => v !== null && Number.isFinite(v));
  const min = Math.min(lo - pad, ...finite.map((v) => v - pad * 0.3));
  const max = Math.max(hi + pad, ...finite.map((v) => v + pad * 0.3));
  return [min, max];
}
