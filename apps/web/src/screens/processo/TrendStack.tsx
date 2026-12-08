import { useCallback, useId, useState, type ReactNode } from 'react';
import type { Alarm, SetpointChange } from '@mp1/shared';

import type { DataGateway } from '../../api/gateway';
import type { TagTrend } from '../../api/process';
import { linear, type Linear } from '../../ui/chart/scale';
import { seriesOf, type Point } from '../../ui/chart/series';
import { hhmm, num, tagValue } from '../../ui/format';
import { Panel } from '../../ui/Panel';
import { ResourceState } from '../../ui/ResourceState';
import { isOut, tagScale } from '../../ui/tagScale';
import { useResource } from '../../ui/useResource';
import { useWidth } from '../../ui/useWidth';

/**
 * Tendência multi-TAG: uma faixa por TAG, todas no mesmo eixo de tempo.
 *
 * Cada faixa tem a sua escala — pressão em kPa e ponto de orvalho em °C não
 * dividem eixo vertical —, com a banda L–H ao fundo, a alteração de setpoint
 * em azul e o alarme na cor da prioridade. O eixo de tempo é o que as
 * respostas cobrem: o instantâneo de demonstração guarda 4 h, e pedir 24 h a
 * ele mostra as 4 h que existem, não 24 h com 20 vazias.
 */

export type TrendWindow = '1h' | '8h' | '24h' | '7d';

const WINDOW_MS: Readonly<Record<TrendWindow, number>> = {
  '1h': 3_600_000,
  '8h': 8 * 3_600_000,
  '24h': 24 * 3_600_000,
  '7d': 7 * 24 * 3_600_000,
};

const WINDOW_LABEL: Readonly<Record<TrendWindow, string>> = {
  '1h': '1 h',
  '8h': '8 h',
  '24h': '24 h',
  '7d': '7 d',
};

export const MAX_TREND_TAGS = 4;

/**
 * As colunas de uma faixa: nome da variável, desenho, último valor.
 *
 * O eixo de tempo usa as mesmas, para as horas começarem onde o desenho começa.
 * A primeira era de 84 px, que não cabe nome de variável nenhum por extenso.
 */
const TREND_GRID = 'grid-cols-[132px_minmax(0,1fr)_96px]';

export interface TrendStackProps {
  readonly gateway: DataGateway;
  readonly tags: readonly string[];
  readonly now: number;
  /** TAGs que vêm do dado fixo (preparo): a tendência sai da rota fixa e leva selo. */
  readonly fixedTags: ReadonlySet<string>;
  readonly options: readonly { readonly tag: string; readonly name: string }[];
  readonly setpoints: readonly SetpointChange[];
  readonly alarms: readonly Alarm[];
  readonly onAdd: (tag: string) => void;
  readonly onRemove: (tag: string) => void;
  readonly className?: string;
  /**
   * O que vai no lugar do título, quando quem chama já tem um.
   *
   * No Processo o painel mora atrás de uma aba que diz "Tendência", e o título
   * repetia a palavra duas vezes na mesma altura da tela. O protótipo resolve
   * isso pondo os próprios segmentados no cabeçalho do painel — um cabeçalho,
   * não dois —, e é isso que este `title` permite. O nome acessível da região
   * continua "Tendência", pelo `label`, para quem lê por leitor de tela e para
   * os testes que pedem a região por esse nome.
   */
  readonly title?: ReactNode;
}

export function TrendStack(props: TrendStackProps) {
  const { gateway, tags, now, fixedTags } = props;
  const [window, setWindow] = useState<TrendWindow>('8h');

  const trends = useResource(
    useCallback(
      (signal: AbortSignal) => {
        const query = { from: new Date(now - WINDOW_MS[window]), to: new Date(now), buckets: 240 };
        return Promise.all(
          tags.map((tag) =>
            (fixedTags.has(tag)
              ? (gateway.fixedTrend(tag, query, signal) as Promise<TagTrend>)
              : gateway.tagTrend(tag, query, signal)
            ).catch(() => null),
          ),
        );
      },
      [gateway, tags, now, window, fixedTags],
    ),
  );

  return (
    <Panel
      help="processo.tendencia"
      title={props.title ?? 'Tendência'}
      label="Tendência"
      className={props.className ?? ''}
      /*
        No cabeçalho ficam as abas, a janela e o "?" — e só.

        As TAGs escolhidas moravam aqui, e não cabiam: com as abas dentro do
        título (o ponto 2 da revisão da Fase 3), a 1.440 px sobravam 145 px para
        uma fila que precisa de 156, e a 1.280 px sobravam 80. A medida achava
        isso certo e escondia as TAGs; o que estourava era um piso de "mostre
        sempre uma" — e a 1.280 px ele cortava o "×" de um chip em 7 px.

        Não era caso de aparar rótulo: faltavam 76 px numa linha de cinco
        coisas com espaço para quatro. Então a fila desceu para o topo do corpo
        do painel, com a largura inteira, como no protótipo.
      */
      aside={
        <>
          <div
            role="group"
            aria-label="Janela da tendência"
            className="flex shrink-0 border border-line-strong"
          >
            {(Object.keys(WINDOW_MS) as TrendWindow[]).map((key, index) => (
              <button
                key={key}
                type="button"
                aria-pressed={window === key}
                onClick={() => {
                  setWindow(key);
                }}
                className={`h-6 px-1.5 text-[11px] ${index > 0 ? 'border-l border-line-strong' : ''} ${
                  window === key
                    ? 'bg-[#1b2a44] text-[#cfe0ff]'
                    : 'text-fg-2 hover:bg-hover hover:text-fg'
                }`}
              >
                {WINDOW_LABEL[key]}
              </button>
            ))}
          </div>
        </>
      }
      bodyClassName="flex min-h-0 flex-col"
    >
      <Escolhidas {...props} />
      {tags.length === 0 ? (
        <p className="py-4 text-[12px] text-fg-3">Escolha uma variável na tabela ou em “+ TAG”.</p>
      ) : (
        <ResourceState resource={trends} label="as tendências">
          {(list) => (
            <Rows
              tags={tags}
              trends={list}
              now={now}
              setpoints={props.setpoints}
              alarms={props.alarms}
            />
          )}
        </ResourceState>
      )}
    </Panel>
  );
}

/**
 * As TAGs escolhidas e o "+ TAG", na primeira linha do corpo do painel.
 *
 * ## Por que aqui, e não no cabeçalho
 *
 * Elas já moraram nos dois lugares. No corpo, numa versão antiga, comiam uma
 * linha inteira da área que é o painel — o gráfico. Subiram para o cabeçalho e
 * ali conviviam com os botões de janela; até que o ponto 2 da revisão da Fase 3
 * pôs as abas dentro do título, e o cabeçalho passou a ter cinco coisas com
 * espaço para quatro: a 1.440 px sobravam 145 px para uma fila que precisa de
 * 156, e a 1.280 px sobravam 80. Não era distância de aparar rótulo.
 *
 * Então elas voltaram para o corpo, mas de outro jeito, que é o do protótipo:
 * **a largura inteira do painel**, e não o resto de uma linha dividida com o
 * título. Com a largura inteira cabem todas, sempre — e é por isso que aqui não
 * há régua invisível, nem "+N", nem conta de quantas cabem. O que havia disso
 * existia para caber num espaço que não existe mais.
 *
 * A linha quebra se precisar. Quebrar é o que mantém a promessa que esta tela
 * faz desde o começo: nome de variável inteiro, sempre. Uma segunda linha custa
 * 28 px ao gráfico de vez em quando; um nome cortado custa a leitura.
 */
function Escolhidas({ tags, alarms, options, onAdd, onRemove }: TrendStackProps) {
  const [adding, setAdding] = useState(false);

  if (tags.length === 0 && options.length === 0) return null;

  return (
    <div
      aria-label="TAGs da tendência"
      role="group"
      className="flex w-full flex-wrap items-center gap-1.5 border-b border-line pb-2"
    >
      {tags.map((tag) => (
        <Chip
          key={tag}
          tag={tag}
          alarm={alarms.some((item) => item.tag === tag)}
          onRemove={() => {
            onRemove(tag);
          }}
        />
      ))}

      {tags.length < MAX_TREND_TAGS ? (
        adding ? (
          <select
            autoFocus
            aria-label="TAG para a tendência"
            defaultValue=""
            onChange={(event) => {
              if (event.target.value) onAdd(event.target.value);
              setAdding(false);
            }}
            onBlur={() => {
              setAdding(false);
            }}
            className="h-6 max-w-40 shrink border border-action bg-cell px-1 font-mono text-[11px] text-fg"
          >
            <option value="">escolha…</option>
            {options
              .filter((option) => !tags.includes(option.tag))
              .map((option) => (
                <option key={option.tag} value={option.tag}>
                  {option.tag} · {option.name}
                </option>
              ))}
          </select>
        ) : (
          <AddTag
            cheio={false}
            onClick={() => {
              setAdding(true);
            }}
          />
        )
      ) : null}
    </div>
  );
}

function Chip({
  tag,
  alarm,
  onRemove,
}: {
  readonly tag: string;
  readonly alarm: boolean;
  readonly onRemove: () => void;
}) {
  return (
    <span
      className={`inline-flex h-6 shrink-0 items-center gap-1 border px-1.5 font-mono text-[11px] ${
        alarm ? 'border-alarm-2 text-alarm-2' : 'border-line-strong text-fg'
      }`}
    >
      {tag}
      <button
        type="button"
        aria-label={`Tirar ${tag} da tendência`}
        onClick={onRemove}
        className="text-fg-3 hover:text-fg"
      >
        ×
      </button>
    </span>
  );
}

function AddTag({ cheio, onClick }: { readonly cheio: boolean; readonly onClick: () => void }) {
  return (
    <button
      type="button"
      disabled={cheio}
      onClick={onClick}
      className="h-6 shrink-0 border border-dashed border-action px-1.5 font-mono text-[11px] text-action hover:text-action-hover"
    >
      + TAG
    </button>
  );
}

/**
 * Os passos possíveis do eixo de tempo, do mais fino ao mais grosso.
 *
 * São os múltiplos que alguém lê sem contar: quinze minutos, meia hora, hora,
 * duas, três, quatro, seis, doze, um dia. Um passo de 37 min daria rótulos
 * tecnicamente espaçados e praticamente ilegíveis.
 */
const PASSOS_MS = [
  15 * 60_000,
  30 * 60_000,
  3_600_000,
  2 * 3_600_000,
  3 * 3_600_000,
  4 * 3_600_000,
  6 * 3_600_000,
  12 * 3_600_000,
  24 * 3_600_000,
] as const;

/** Espaço mínimo entre dois rótulos de hora, em px: `00:00` mais respiro. */
const ESPACO_MINIMO_PX = 64;

/**
 * O passo do eixo, escolhido pela largura que o eixo tem.
 *
 * O passo era função só da duração da janela: numa janela de três horas ele
 * dava quinze minutos, ou doze rótulos — que cabem nos 900 px de 1920 e viram
 * uma mancha nos 420 px que o eixo tem em 1280. Era o "eixo de tempo da
 * Tendência ilegível" da revisão.
 *
 * Agora a largura entra na conta: pede-se o menor passo da lista que deixe cada
 * rótulo com `ESPACO_MINIMO_PX` de espaço. Em 1920 nada muda, porque lá o passo
 * fino já cabia; em 1280 o eixo passa a mostrar menos marcas, legíveis.
 */
export function passoDoEixo(duracaoMs: number, larguraPx: number): number {
  const cabem = Math.max(2, Math.floor(larguraPx / ESPACO_MINIMO_PX));
  const minimo = duracaoMs / cabem;
  return PASSOS_MS.find((passo) => passo >= minimo) ?? PASSOS_MS[PASSOS_MS.length - 1]!;
}

function Rows({
  tags,
  trends,
  now,
  setpoints,
  alarms,
}: {
  readonly tags: readonly string[];
  readonly trends: readonly (TagTrend | null)[];
  readonly now: number;
  readonly setpoints: readonly SetpointChange[];
  readonly alarms: readonly Alarm[];
}) {
  const [ref, width] = useWidth<HTMLDivElement>(500);
  const covered = trends.filter((trend): trend is TagTrend => trend !== null);
  const from = Math.min(...covered.map((trend) => Date.parse(trend.from)));
  const to = Math.max(now, ...covered.map((trend) => Date.parse(trend.to)));
  if (!Number.isFinite(from)) {
    return (
      <p className="py-4 text-[12px] text-fg-3">
        O historiador não devolveu série para estas TAGs.
      </p>
    );
  }
  const x = linear([from, to], [0, width]);
  const step = passoDoEixo(to - from, width);
  const ticks: number[] = [];
  for (let t = Math.ceil(from / step) * step; t <= to; t += step) ticks.push(t);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="min-h-0 flex-1">
        {tags.map((tag, index) => (
          <Row
            key={tag}
            tag={tag}
            trend={trends[index] ?? null}
            x={x}
            width={width}
            now={now}
            setpoints={setpoints.filter((change) => change.tag === tag)}
            alarms={alarms.filter((alarm) => alarm.tag === tag)}
            measure={index === 0 ? ref : undefined}
          />
        ))}
      </div>
      <div className={`grid ${TREND_GRID} gap-x-3 pt-1`}>
        <span />
        <div className="relative h-4">
          {ticks.map((t) => (
            <span
              key={t}
              className="absolute -translate-x-1/2 font-mono text-[10px] whitespace-nowrap text-fg-3"
              style={{ left: x(t) }}
            >
              {step >= 24 * 3_600_000
                ? new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
                : hhmm(new Date(t).toISOString())}
            </span>
          ))}
        </div>
        <span />
      </div>
    </div>
  );
}

function Row({
  tag,
  trend,
  x,
  width,
  now,
  setpoints,
  alarms,
  measure,
}: {
  readonly tag: string;
  readonly trend: TagTrend | null;
  readonly x: Linear;
  readonly width: number;
  readonly now: number;
  readonly setpoints: readonly SetpointChange[];
  readonly alarms: readonly Alarm[];
  readonly measure: React.Ref<HTMLDivElement> | undefined;
}) {
  /*
    O `:` do `useId` fora do id.

    React devolve algo como `:r7:`, e id com dois-pontos é válido em HTML mas
    atravessa mal tudo o que lê id como seletor. `url(#…)` resolve por
    fragmento e funcionaria; não é motivo para deixar a armadilha montada.
  */
  const clip = `recorte${useId().replaceAll(':', '')}`;
  const scale = tagScale(tag);
  const points: Point[] = trend ? seriesOf(trend, now) : [];
  const last = points.at(-1);
  const H = 46;
  const values = points.map((p) => p.v);
  const lo = Math.min(scale?.l ?? Infinity, scale?.ll ?? Infinity, ...values);
  const hi = Math.max(scale?.h ?? -Infinity, scale?.hh ?? -Infinity, ...values);
  const pad = (hi - lo) * 0.25 || Math.abs(hi) * 0.05 || 1;
  const y = linear([lo - pad, hi + pad], [H - 2, 2]);
  const path = points
    .map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`)
    .join(' ');
  const out = scale && last ? isOut(scale, last.v) : false;
  const inside = (t: number) => t >= x.domain[0] && t <= x.domain[1];
  const marks = [
    ...setpoints
      .filter((change) => inside(Date.parse(change.changedAt)))
      .map((change) => ({
        t: Date.parse(change.changedAt),
        color: 'var(--color-action)',
        text: `SP ${num(change.previousValue, 1)}→${num(change.newValue, 1)} · ${hhmm(change.changedAt)}`,
      })),
    ...alarms
      .filter((alarm) => inside(Date.parse(alarm.raisedAt)))
      .map((alarm) => ({
        t: Date.parse(alarm.raisedAt),
        color: 'var(--color-alarm-2)',
        text: `${alarm.limit} · ${hhmm(alarm.raisedAt)}`,
      })),
  ];

  return (
    <div className={`grid min-h-[70px] ${TREND_GRID} items-center gap-x-3 border-b border-line`}>
      <div className="min-w-0">
        <div className="font-mono text-[11px] text-fg-2">{tag}</div>
        {/*
          O nome da variável sai por extenso, em duas linhas se preciso.
          Ele era uma linha com `truncate` numa coluna de 84 px, e aí "Dosagem
          de polímero de retenção" aparecia como "Dosagem de co…" — contra a
          regra do layout novo, que é nome sempre inteiro. A coluna foi para
          132 px e o nome passou a quebrar: a faixa tem 70 px de altura mínima
          e o par TAG + nome em duas linhas ocupa 37, então nada estica.
        */}
        <div className="text-[10px] leading-tight break-words text-fg-3">{scale?.name ?? ''}</div>
      </div>
      <div ref={measure} className="relative min-w-0" style={{ height: H + 16 }}>
        <svg
          aria-label={`Tendência de ${tag}`}
          role="img"
          width={width}
          height={H + 16}
          className="block overflow-visible"
        >
          <g transform="translate(0 14)">
            <rect x={0} width={width} y={0} height={H} fill="#161b22" />
            {scale?.l != null && scale.h != null ? (
              <rect
                x={0}
                width={width}
                y={y(scale.h)}
                height={Math.max(0, y(scale.l) - y(scale.h))}
                fill="var(--color-track)"
              />
            ) : null}
            {marks.map((mark) => (
              <line
                key={`${mark.text}`}
                x1={x(mark.t)}
                x2={x(mark.t)}
                y1={-14}
                y2={H}
                stroke={mark.color}
              />
            ))}
            {/*
              A série desenha dentro da área, e só dentro dela.

              O SVG é `overflow-visible` porque o traço das marcas sobe 14 px
              acima do gráfico, para encontrar o rótulo da marca. Isso vale
              para a marca e não para a linha: um ponto fora do domínio do
              tempo — e eles existiam, ver `ui/chart/series.ts` — desenhava a
              linha por cima do nome da variável, à esquerda. A conta que não
              produz mais ponto de fora é o cinto; o recorte é o suspensório,
              e quem errar de novo erra dentro da moldura.
            */}
            <g clipPath={`url(#${clip})`}>
              <path
                d={path}
                fill="none"
                stroke="#c9ced6"
                strokeWidth={1.3}
                strokeLinejoin="round"
              />
              {last ? (
                <circle
                  cx={x(last.t)}
                  cy={y(last.v)}
                  r={2.5}
                  fill={out ? 'var(--color-alarm-2)' : 'var(--color-fg)'}
                />
              ) : null}
            </g>
          </g>
          <defs>
            <clipPath id={clip}>
              <rect x={0} y={-14} width={Math.max(0, width)} height={H + 16} />
            </clipPath>
          </defs>
        </svg>
        {marks.map((mark) => (
          <span
            key={`l-${mark.text}`}
            className="absolute top-0 font-mono text-[10px] whitespace-nowrap"
            style={{ left: Math.min(width - 130, x(mark.t) + 4), color: mark.color }}
          >
            {mark.text}
          </span>
        ))}
        {points.length === 0 ? (
          <span className="absolute inset-0 flex items-center justify-center text-[11px] text-fg-3">
            sem série na janela
          </span>
        ) : null}
      </div>
      <div className="text-right">
        <span className={`font-mono text-[14px] ${out ? 'text-alarm-2' : ''}`}>
          {last ? tagValue(last.v, scale?.unit ?? '') : '—'}
        </span>
        <span className="ml-1 text-[11px] text-fg-2">{scale?.unit ?? ''}</span>
      </div>
    </div>
  );
}
