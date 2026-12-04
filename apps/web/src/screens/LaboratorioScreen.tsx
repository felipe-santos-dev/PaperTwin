import { useCallback, useState } from 'react';

import type { LabResult, LabSpec, ReelHold } from '../api/fixtures';
import type { DataGateway } from '../api/gateway';
import type { QualityReport, ReelView } from '../api/process';
import { fraction, linear } from '../ui/chart/scale';
import { seriesOf, type Point } from '../ui/chart/series';
import { Chip } from '../ui/Chip';
import { hhmm, num } from '../ui/format';
import { PageHeader } from '../ui/PageHeader';
import { Panel } from '../ui/Panel';
import { ResourceState } from '../ui/ResourceState';
import { PageSection, SectionTitle } from '../ui/SectionTitle';
import { digits } from '../ui/tagScale';
import { useResource } from '../ui/useResource';
import { useWidth } from '../ui/useWidth';
import {
  cellOf,
  controlChart,
  meanIn,
  scheduled,
  stateOf,
  typicalReelMs,
} from './laboratorio/derive';
import { Jumbos, PRINCIPAIS } from './laboratorio/Jumbos';
import { Laudos } from './laboratorio/Laudos';
import { SensorVirtual } from './laboratorio/SensorVirtual';

/**
 * Laboratório — os ensaios por bobina.
 *
 * A página tem três seções. **Carta**: a lista de jumbos com as seis
 * propriedades principais, a carta de controle grande no meio e, à direita, o
 * sensor virtual e a fila. **Laboratório × QCS online**: a diferença por bobina
 * entre o laudo e o scanner. **Histórico de laudos**: todas as propriedades, em
 * tabela.
 *
 * A API tem um ensaio só — a tração MD, que virou entidade na Fase 7. Os outros
 * dezoito são dado fixo ancorado nas bobinas reais, e a tela diz qual é qual na
 * lista e na tabela. O selo DEMONSTRAÇÃO da barra diz, uma vez, que nesta
 * sessão os números são de demonstração.
 */

const ROWS = 12;

/** O ensaio que virou entidade na Fase 7: a tração MD. */
const TENSILE_TAG = 'LAB-1206';

export function LaboratorioScreen({ gateway }: { readonly gateway: DataGateway }) {
  const data = useResource(
    useCallback(
      async (signal: AbortSignal) => {
        const [reels, lab, holds, values, quality] = await Promise.all([
          gateway.reels({ limit: 40 }, signal),
          gateway.labResults({}, signal),
          gateway.reelHolds(signal),
          gateway.processValues({}, signal),
          /**
           * O ensaio que deixou de ser ilustrativo.
           *
           * Falha vira `null` em vez de derrubar a tela: uma API mais velha
           * não tem a rota, e os outros 18 ensaios continuam valendo. O que
           * some é o painel do sensor, não o Laboratório.
           */
          gateway.quality(TENSILE_TAG, {}, signal).catch(() => null),
        ]);
        const now = Date.parse(values.ts);
        const closed = reels.reels.filter((r) => r.endedAt !== null);
        const oldest = closed[ROWS - 1] ?? closed.at(-1);
        const ash = oldest
          ? await gateway
              .tagTrend(
                'AIC-904',
                { from: new Date(Date.parse(oldest.startedAt)), to: new Date(now), buckets: 480 },
                signal,
              )
              .catch(() => null)
          : null;
        /**
         * A coluna da tração MD mostra os laudos de verdade.
         *
         * Duas versões do mesmo ensaio na mesma tela — um número fixo na
         * lista e um laudo na API — seria a pior forma de meia-verdade. Os
         * resultados da API substituem os ilustrativos daquela TAG, e só
         * daquela.
         */
        const results = quality
          ? [
              ...lab.results.filter((item) => item.tag !== TENSILE_TAG),
              ...quality.results.map((item) => ({
                reelNumber: item.reelNumber,
                tag: item.tag,
                value: item.value,
                unit: item.unit,
                analyzedAt: item.reportedAt,
              })),
            ]
          : lab.results;

        return {
          reels: reels.reels,
          lab: { specs: lab.specs, results },
          quality,
          holds: holds.holds,
          now,
          ash: ash ? seriesOf(ash, now) : [],
        };
      },
      [gateway],
    ),
    { isEmpty: (result) => result.reels.every((r) => r.endedAt === null) },
  );

  return (
    <ResourceState
      resource={data}
      label="o laboratório"
      emptyMessage="Nenhuma bobina fechada ainda: o laboratório ensaia a bobina depois que ela sai da Pope."
    >
      {(result) => <LabView {...result} />}
    </ResourceState>
  );
}

function LabView({
  reels,
  lab,
  quality,
  holds,
  now,
  ash,
}: {
  readonly reels: readonly ReelView[];
  readonly lab: { readonly specs: readonly LabSpec[]; readonly results: readonly LabResult[] };
  readonly quality: QualityReport | null;
  readonly holds: readonly ReelHold[];
  readonly now: number;
  readonly ash: readonly Point[];
}) {
  const closed = reels.filter((r) => r.endedAt !== null);
  const rows = closed.slice(0, ROWS);
  const held = holds.find((h) => h.status === 'retida');
  /**
   * A tela abre no ensaio que é medido de verdade.
   *
   * Antes ela abria no ensaio da bobina retida, que é o que alguém viria
   * olhar. A Fase 7 inverteu essa ordem por um motivo que vale enquanto durar:
   * a retenção sai de dado **ilustrativo**, e deixar o dado fixo decidir o que
   * a tela mostra na frente do único ensaio medido seria pôr a demonstração à
   * frente da medida.
   */
  const [selected, setSelected] = useState<string>(
    quality ? TENSILE_TAG : (held?.tag ?? lab.specs[0]?.tag ?? ''),
  );
  /** A bobina em destaque na carta; `null` destaca a mais recente. */
  const [reel, setReel] = useState<number | null>(null);
  const spec = lab.specs.find((s) => s.tag === selected) ?? lab.specs[0];
  const destaque = reel ?? rows[0]?.number ?? null;

  const células = rows.flatMap((item) => lab.specs.map((s) => cellOf(s, item, lab.results)));
  const fora = células.filter((c) => c.state === 'fora').length;
  const limite = células.filter((c) => c.state === 'limite').length;
  const fila = queueItems(reels, lab.specs, lab.results, holds, now);

  return (
    <>
      <PageHeader
        title="Laboratório"
        context={
          <>
            últimas <b className="font-mono font-semibold text-fg">{rows.length}</b> jumbos ·{' '}
            <span className="font-mono text-spec-out">{fora}</span> fora ·{' '}
            <span className="font-mono text-spec-edge-fg">{limite}</span> no limite ·{' '}
            <span className="font-mono">{lab.specs.length}</span> ensaios
          </>
        }
        index={[
          { id: 'l-carta', label: 'Carta' },
          { id: 'l-qcs', label: 'Lab × QCS' },
          { id: 'l-hist', label: 'Laudos' },
        ]}
        actions={
          <span className="text-[12px] text-fg-3">
            <span className="font-mono text-fg-2">{fila.length}</span>{' '}
            {fila.length === 1 ? 'ensaio na fila' : 'ensaios na fila'}
          </span>
        }
      />
      <PageSection id="l-carta">
        {/*
          Três colunas, com as laterais mais estreitas no piso de 1.280 px.

          O protótipo reserva 440 e 360 px para a lista e para a coluna do
          sensor. Em 1.280 isso deixa 448 px para a carta — que é justamente o
          painel que a fase pede "grande". Abaixo de `largo` as laterais cedem
          80 e 60 px, e a carta passa a ter 588: as laterais são listas, e lista
          encolhe melhor que gráfico.
        */}
        <div className="grid grid-cols-[360px_minmax(0,1fr)_300px] items-start gap-4 largo:grid-cols-[440px_minmax(0,1fr)_360px]">
          <Jumbos
            rows={rows}
            specs={lab.specs}
            results={lab.results}
            holds={holds}
            measured={quality ? TENSILE_TAG : null}
            selected={destaque}
            onSelect={setReel}
          />
          {spec ? (
            <Chart
              spec={spec}
              specs={lab.specs}
              results={lab.results}
              highlight={destaque}
              onSelect={setSelected}
            />
          ) : null}
          <div className="flex flex-col gap-4">
            {quality ? <SensorVirtual quality={quality} className="min-h-[300px]" /> : null}
            <Queue items={fila} />
          </div>
        </div>
      </PageSection>
      <PageSection id="l-qcs">
        <SectionTitle
          title="Laboratório × QCS online"
          hint="mesma bobina, diferença entre o laudo e a média do scanner"
        />
        <LabVsQcs rows={rows} results={lab.results} specs={lab.specs} ash={ash} />
      </PageSection>
      <PageSection id="l-hist">
        <SectionTitle title="Histórico de laudos" hint="todas as propriedades, bobina por bobina" />
        <Laudos
          rows={rows}
          specs={lab.specs}
          results={lab.results}
          holds={holds}
          measured={quality ? TENSILE_TAG : null}
        />
      </PageSection>
    </>
  );
}

/* ------------------------------------------------------- carta de controle */

function Chart({
  spec,
  specs,
  results,
  highlight,
  onSelect,
}: {
  readonly spec: LabSpec;
  readonly specs: readonly LabSpec[];
  readonly results: readonly LabResult[];
  readonly highlight: number | null;
  readonly onSelect: (tag: string) => void;
}) {
  const [ref, width] = useWidth<HTMLDivElement>(620);
  const chart = controlChart(spec, results);
  const d = (v: number) => num(v, Math.max(1, digits(spec.lo)));
  const principais = PRINCIPAIS.map((tag) => specs.find((item) => item.tag === tag)).filter(
    (item): item is LabSpec => item !== undefined,
  );
  const outras = specs.filter((item) => !PRINCIPAIS.includes(item.tag));

  return (
    <Panel
      help="laboratorio.carta"
      title="Carta de controle"
      context={
        <span>
          {spec.label}{' '}
          <span className="font-mono text-[11px] text-fg-3">
            {spec.tag} · {spec.unit}
          </span>
        </span>
      }
      aside={<span className="truncate">LIC/LSC = ±3σ da base</span>}
      bodyClassName="flex min-h-0 flex-col gap-3"
    >
      {/*
        Os chips trocam a propriedade da carta.

        São as seis principais, que são as mesmas da lista ao lado — o olho vai
        de um marcador para o chip de mesmo nome. As outras treze ficam no
        seletor, pelo mesmo motivo que elas não têm marcador: uma faixa de
        dezenove chips ocuparia três linhas do painel que é o gráfico.
      */}
      <div className="flex flex-wrap items-center gap-1.5">
        {principais.map((item) => (
          <Chip
            key={item.tag}
            label={item.label}
            selected={item.tag === spec.tag}
            title={`${item.label} · ${item.tag} · espec. ${num(item.lo, digits(item.lo))}–${num(item.hi, digits(item.hi))} ${item.unit}`}
            onClick={() => {
              onSelect(item.tag);
            }}
          />
        ))}
        <select
          aria-label="Outros ensaios"
          value={PRINCIPAIS.includes(spec.tag) ? '' : spec.tag}
          onChange={(event) => {
            if (event.target.value) onSelect(event.target.value);
          }}
          className="h-6.5 border border-dashed border-action bg-cell px-1 text-[12px] text-action"
        >
          <option value="">mais {outras.length} ensaios…</option>
          {outras.map((item) => (
            <option key={item.tag} value={item.tag}>
              {item.label}
            </option>
          ))}
        </select>
      </div>
      {!chart ? (
        <p className="text-[12px] text-fg-3">
          Poucos resultados para uma carta: o ensaio sai a cada {spec.everyReels} bobinas.
        </p>
      ) : (
        <>
          <div ref={ref} className="min-w-0">
            <ChartSvg spec={spec} chart={chart} width={width} highlight={highlight} />
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-[12px] text-fg-2">
            <span>
              média <span className="font-mono text-fg">{d(chart.mean)}</span>
            </span>
            <span>
              σ <span className="font-mono text-fg">{num(chart.sigma, 2)}</span>
            </span>
            <span>
              Cpk{' '}
              <span className="font-mono text-fg">
                {chart.cpk === null ? '—' : num(chart.cpk, 2)}
              </span>
            </span>
            {chart.base ? (
              <span className="text-fg-3">
                limites de controle da base {chart.base[0]}–{chart.base[1]}
              </span>
            ) : null}
          </div>
        </>
      )}
    </Panel>
  );
}

/** A carta "grande" do layout novo: 400 px de altura, como no protótipo. */
const CHART_H = 400;

function ChartSvg({
  spec,
  chart,
  width,
  highlight,
}: {
  readonly spec: LabSpec;
  readonly chart: NonNullable<ReturnType<typeof controlChart>>;
  readonly width: number;
  readonly highlight: number | null;
}) {
  const L = 64;
  const values = chart.points.map((p) => p.value);
  const lo = Math.min(spec.lo, chart.lcl, ...values);
  const hi = Math.max(spec.hi, chart.ucl, ...values);
  const pad = (hi - lo) * 0.08;
  const y = linear([lo - pad, hi + pad], [CHART_H - 24, 8]);
  const first = chart.points[0]?.reel ?? 0;
  const last = chart.points.at(-1)?.reel ?? 1;
  const x = linear([first, last], [L, width - 8]);
  const d = (v: number) => num(v, Math.max(1, digits(spec.lo)));
  const lines = [
    { v: spec.hi, label: `LSE ${d(spec.hi)}`, color: 'var(--color-spec-out)', dash: undefined },
    { v: spec.lo, label: `LIE ${d(spec.lo)}`, color: 'var(--color-spec-out)', dash: undefined },
    { v: chart.ucl, label: `LSC ${num(chart.ucl, 2)}`, color: 'var(--color-fg-3)', dash: '4 3' },
    { v: chart.lcl, label: `LIC ${num(chart.lcl, 2)}`, color: 'var(--color-fg-3)', dash: '4 3' },
    ...(spec.target === null
      ? []
      : [
          {
            v: spec.target,
            label: `alvo ${d(spec.target)}`,
            color: 'var(--color-band)',
            dash: undefined,
          },
        ]),
  ];
  const path = chart.points
    .map((p, i) => `${i ? 'L' : 'M'}${x(p.reel).toFixed(1)} ${y(p.value).toFixed(1)}`)
    .join('');

  return (
    <svg
      role="img"
      aria-label={`Carta de controle de ${spec.label}`}
      width={width}
      height={CHART_H}
    >
      <rect
        x={L}
        width={width - L - 8}
        y={y(chart.ucl)}
        height={y(chart.lcl) - y(chart.ucl)}
        fill="#161b22"
      />
      {lines.map((line) => (
        <g key={line.label}>
          <line
            x1={L}
            x2={width - 8}
            y1={y(line.v)}
            y2={y(line.v)}
            stroke={line.color}
            strokeDasharray={line.dash}
          />
          <text
            x={4}
            y={y(line.v) + 3}
            fill={line.color}
            fontSize={10}
            fontFamily="JetBrains Mono, monospace"
          >
            {line.label}
          </text>
        </g>
      ))}
      {chart.base ? (
        <line
          x1={x(chart.base[1] + 0.5)}
          x2={x(chart.base[1] + 0.5)}
          y1={8}
          y2={CHART_H - 24}
          stroke="var(--color-line-strong)"
          strokeDasharray="2 3"
        />
      ) : null}
      <path d={path} fill="none" stroke="var(--color-fg-3)" />
      {chart.points.map((p) => {
        const state = stateOf(spec, p.value);
        const escolhida = p.reel === highlight;
        return (
          <circle
            key={p.reel}
            cx={x(p.reel)}
            cy={y(p.value)}
            r={escolhida ? 6 : state === 'dentro' ? 3 : 4}
            fill={
              escolhida
                ? 'var(--color-action)'
                : state === 'fora'
                  ? 'var(--color-spec-out)'
                  : state === 'limite'
                    ? 'var(--color-spec-edge-line)'
                    : 'var(--color-panel)'
            }
            stroke={state === 'dentro' && !escolhida ? 'var(--color-fg)' : 'none'}
            strokeWidth={1.3}
          >
            <title>{`bobina ${String(p.reel)}: ${d(p.value)} ${spec.unit}${
              state === 'dentro' ? '' : ` (${state})`
            }`}</title>
          </circle>
        );
      })}
      {chart.points.map((p, i) =>
        i % 2 === 0 ? (
          <text
            key={`x${String(p.reel)}`}
            x={x(p.reel)}
            y={CHART_H - 6}
            textAnchor="middle"
            fill="var(--color-fg-3)"
            fontSize={10}
            fontFamily="JetBrains Mono, monospace"
          >
            {p.reel}
          </text>
        ) : null,
      )}
    </svg>
  );
}

/* -------------------------------------------------------------------- fila */

/** Quanto depois do fim da bobina o ensaio deveria sair (o mesmo prazo do dado fixo). */
const DUE_MS = 35 * 60_000;
/** Prazo do reteste de uma bobina retida. Suposição do cenário. */
const RETEST_MS = 2 * 3_600_000;

interface QueueItem {
  readonly key: string;
  readonly title: string;
  readonly detail: string;
  readonly progress: number;
  readonly right: string;
  readonly late: boolean;
}

function queueItems(
  reels: readonly ReelView[],
  specs: readonly LabSpec[],
  results: readonly LabResult[],
  holds: readonly ReelHold[],
  now: number,
): QueueItem[] {
  const last = reels.find((r) => r.endedAt !== null);
  const open = reels.find((r) => r.endedAt === null);
  const typical = typicalReelMs(reels);
  const items: QueueItem[] = [];

  if (last?.endedAt) {
    const due = Date.parse(last.endedAt) + DUE_MS;
    for (const spec of specs) {
      if (!scheduled(spec, last)) continue;
      if (results.some((r) => r.tag === spec.tag && r.reelNumber === last.number)) continue;
      const over = Math.round((now - due) / 60_000);
      items.push({
        key: `late-${spec.tag}`,
        title: `${spec.label} · ${String(last.number)}`,
        detail: `${spec.tag} · a cada ${String(spec.everyReels)} bobina${spec.everyReels > 1 ? 's' : ''}`,
        progress: fraction(now - Date.parse(last.endedAt), 0, DUE_MS),
        right: over > 0 ? `+${String(over)} min` : `${String(-over)} min rest.`,
        late: over > 0,
      });
    }
  }
  for (const hold of holds.filter((h) => h.status === 'retida')) {
    const since = Date.parse(hold.since);
    const left = Math.round((since + RETEST_MS - now) / 60_000);
    items.push({
      key: `retest-${String(hold.reelNumber)}`,
      title: `Reteste ${hold.tag === 'LAB-1211' ? 'Cobb' : hold.tag} · ${String(hold.reelNumber)}`,
      detail: `${hold.tag} · prazo ${hhmm(new Date(since + RETEST_MS).toISOString())}`,
      progress: fraction(now - since, 0, RETEST_MS),
      right: left >= 0 ? `${String(left)} min rest.` : `+${String(-left)} min`,
      late: left < 0,
    });
  }
  if (open) {
    const count = specs.filter((s) => scheduled(s, open)).length;
    items.push({
      key: 'next',
      title: `Bobina ${String(open.number)} · ${String(count)} ensaios`,
      detail: typical
        ? `troca prevista ${hhmm(new Date(Date.parse(open.startedAt) + typical).toISOString())}`
        : 'em formação',
      progress: 0,
      right: 'na fila',
      late: false,
    });
  }

  return items;
}

function Queue({ items }: { readonly items: readonly QueueItem[] }) {
  return (
    <Panel help="laboratorio.fila" title="Ensaios em atraso e na fila">
      <ul>
        {items.slice(0, 4).map((item) => (
          <li key={item.key} className="border-t border-line py-2">
            <div className="flex min-w-0 items-baseline gap-2">
              <span className="min-w-0 flex-1 truncate text-[13px]">{item.title}</span>
              <span
                className={`shrink-0 text-right text-[12px] ${item.late ? 'font-mono font-semibold text-fg' : 'text-fg-2'}`}
              >
                {item.right}
              </span>
            </div>
            <div className="truncate font-mono text-[10px] text-fg-3">{item.detail}</div>
            <div
              className={`relative mt-1 h-2 ${item.progress === 0 ? 'border border-dashed border-line-strong' : 'bg-line'}`}
            >
              {item.progress > 0 ? (
                <div
                  className={`absolute inset-y-0 left-0 ${item.late ? 'bg-fg-2' : 'bg-band'}`}
                  style={{ width: `${(item.progress * 100).toFixed(1)}%` }}
                />
              ) : null}
            </div>
          </li>
        ))}
        {items.length === 0 ? (
          <li className="border-t border-line py-3 text-[12px] text-fg-3">
            Nada atrasado nem na fila.
          </li>
        ) : null}
      </ul>
      {/*
        A legenda da barra desceu do cabeçalho para o rodapé do painel.

        "tempo decorrido × prazo" era o `aside` do `Panel`, e o título
        "Ensaios em atraso e na fila" já come o cabeçalho inteiro da coluna de
        360 px: a legenda quebrava em duas linhas atrás do "?". No rodapé ela
        tem a largura do painel, fica ao lado das barras que explica e o
        cabeçalho volta a ser uma linha.
      */}
      <p className="mt-2 border-t border-line pt-2 text-[11px] text-fg-3">
        a barra é o tempo decorrido contra o prazo do ensaio
      </p>
    </Panel>
  );
}

/* ------------------------------------------------------------- lab × QCS */

function LabVsQcs({
  rows,
  results,
  specs,
  ash,
}: {
  readonly rows: readonly ReelView[];
  readonly results: readonly LabResult[];
  readonly specs: readonly LabSpec[];
  readonly ash: readonly Point[];
}) {
  const qcsOf = (key: 'LAB-1201' | 'LAB-1202' | 'LAB-1208', reel: ReelView): number | null => {
    if (key === 'LAB-1201') return reel.basisWeightGsm;
    if (key === 'LAB-1202') return reel.moisturePct;
    return meanIn(ash, Date.parse(reel.startedAt), Date.parse(reel.endedAt ?? reel.startedAt));
  };
  const lines = (['LAB-1201', 'LAB-1202', 'LAB-1208'] as const).map((tag) => {
    const spec = specs.find((s) => s.tag === tag);
    const pairs = rows
      .map((reel) => {
        const lab =
          results.find((r) => r.tag === tag && r.reelNumber === reel.number)?.value ?? null;
        const qcs = qcsOf(tag, reel);
        return {
          reel: reel.number,
          lab,
          qcs,
          delta: lab !== null && qcs !== null ? lab - qcs : null,
        };
      })
      .filter((p) => p.lab !== null);
    return { tag, spec, pairs };
  });

  return (
    <div className="grid grid-cols-3 gap-4">
      {lines.map(({ tag, spec, pairs }) => {
        const now = pairs[0];
        if (!spec || !now) {
          return (
            <Panel key={tag} help="laboratorio.lab-qcs" title={spec?.label ?? tag}>
              <p className="text-[12px] text-fg-3">Sem resultado nas últimas bobinas.</p>
            </Panel>
          );
        }
        const tol = (spec.hi - spec.lo) / 4;
        return (
          <Panel
            key={tag}
            help="laboratorio.lab-qcs"
            title={spec.label}
            label={`${spec.label}: laboratório × QCS`}
            context={
              <span className="font-mono text-[11px]">
                {spec.unit} · tolerância ±{num(tol, Math.max(1, digits(spec.lo)))}
              </span>
            }
          >
            <div role="table" aria-label={`${spec.label}: laboratório × QCS`} className="min-w-0">
              <div
                role="row"
                className="grid grid-cols-[minmax(0,1fr)_72px_72px_72px] gap-x-2 border-b border-line pb-1.5 text-[10px] text-fg-3"
              >
                <span role="columnheader">bobina</span>
                <span role="columnheader" className="text-right">
                  lab
                </span>
                <span role="columnheader" className="text-right">
                  QCS
                </span>
                <span role="columnheader" className="text-right">
                  Δ
                </span>
              </div>
              {pairs.slice(0, 6).map((pair) => {
                const fora = pair.delta !== null && Math.abs(pair.delta) > tol;
                return (
                  <div
                    key={pair.reel}
                    role="row"
                    className="grid grid-cols-[minmax(0,1fr)_72px_72px_72px] items-center gap-x-2 border-b border-line py-1.5"
                  >
                    <span role="cell" className="font-mono text-[12px]">
                      {pair.reel}
                    </span>
                    <span role="cell" className="text-right font-mono text-[13px]">
                      {num(pair.lab, Math.max(1, digits(spec.lo)))}
                    </span>
                    <span role="cell" className="text-right font-mono text-[13px] text-fg-2">
                      {num(pair.qcs, Math.max(1, digits(spec.lo)))}
                    </span>
                    <span
                      role="cell"
                      className={`text-right font-mono text-[13px] ${fora ? 'text-alarm-2' : 'text-fg-3'}`}
                    >
                      {pair.delta === null
                        ? '—'
                        : `${pair.delta >= 0 ? '+' : '−'}${num(Math.abs(pair.delta), Math.max(1, digits(spec.lo)))}`}
                    </span>
                  </div>
                );
              })}
            </div>
            <p className="mt-2 text-[11px] text-fg-3">
              Δ acima da tolerância fica âmbar: é hora de conferir a calibração do scanner.
            </p>
          </Panel>
        );
      })}
    </div>
  );
}
