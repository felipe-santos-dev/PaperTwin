import { useCallback, useMemo, useState } from 'react';
import type { WhatIfChange } from '@mp1/shared/simulation';
import {
  bearingOfProcessTag,
  variablesOfArea,
  type Alarm,
  type ProcessVariable,
  type SetpointChange,
} from '@mp1/shared';

import { FIXED_VARIABLES } from '../api/fixtures';
import type { DataGateway } from '../api/gateway';
import type { TagTrend } from '../api/process';
import { seriesOf, valueAt } from '../ui/chart/series';
import { Chip } from '../ui/Chip';
import { tagValue } from '../ui/format';
import { INSTRUMENT_GRID, InstrumentRow } from '../ui/InstrumentRow';
import { PageHeader } from '../ui/PageHeader';
import { Panel } from '../ui/Panel';
import { designPriority, worst, type DesignPriority } from '../ui/priority';
import { ResourceState } from '../ui/ResourceState';
import { PageSection, SectionTitle } from '../ui/SectionTitle';
import { areaOfTag, isStanding, PROCESS_AREAS, sectionStates } from '../ui/sections';
import { Seg } from '../ui/Seg';
import { isOut, tagScale } from '../ui/tagScale';
import { useResource } from '../ui/useResource';
import { Malhas } from './processo/Malhas';
import { RefiningEffect } from './processo/RefiningEffect';
import { SetpointPanel } from './processo/SetpointPanel';
import { Setpoints } from './processo/Setpoints';
import { MAX_TREND_TAGS, TrendStack } from './processo/TrendStack';

/**
 * Processo — uma seção da máquina por vez.
 *
 * A página tem três seções. **Variáveis**: os chips de seção, a tabela de
 * quatro colunas e, fixo ao lado, o detalhe com as abas Tendência e Efeito na
 * folha. **Malhas de controle**: um cartão por malha da seção. **Setpoints
 * alterados no turno**: o registro auditado e o formulário de escrita.
 *
 * ## A escolha de seção voltou para dentro da tela
 *
 * Ela era a faixa de dez seções no topo de **todas** as telas, servindo a uma.
 * A fase 1 tirou a faixa e a fase 3 põe a escolha onde ela é usada: chips de
 * filtro acima da tabela, com o ponto de alarme na seção que tem alarme. O
 * estado continua em `App.tsx`, porque atravessar de uma tela para outra é o que
 * alguém faz quando investiga — o que mudou é onde se escolhe.
 *
 * O preparo tem sete variáveis que o catálogo não tem; elas vêm do dado fixo, e
 * o painel "Efeito do refino" só existe ali.
 */

export interface ProcessoScreenProps {
  readonly gateway: DataGateway;
  /** A seção escolhida nos chips; `null` usa a da TAG, ou o preparo. */
  readonly area?: string | null;
  /** Troca a seção. Vive em `App.tsx`: ela atravessa de uma tela para outra. */
  readonly onSelectArea?: (area: string) => void;
  readonly tag: string | null;
  readonly onSelectTag: (tag: string | null) => void;
  readonly onOpenBearing?: (assetTag: string) => void;
  /** A proposta que voltou da tela de Simulação, para preencher o novo SP. */
  readonly proposal?: WhatIfChange | null;
  /** Abre a tela de Simulação com esta malha. */
  readonly onSimulate?: (tag: string) => void;
}

export function ProcessoScreen({
  gateway,
  area = null,
  onSelectArea,
  tag,
  onSelectTag,
  onOpenBearing,
  proposal = null,
  onSimulate,
}: ProcessoScreenProps) {
  const current = area ?? (tag ? areaOfTag(tag) : null) ?? 'preparo';
  return (
    <AreaView
      key={current}
      gateway={gateway}
      area={current}
      onSelectArea={onSelectArea}
      tag={tag}
      onSelectTag={onSelectTag}
      onOpenBearing={onOpenBearing}
      proposal={proposal}
      onSimulate={onSimulate}
    />
  );
}

/** Grupos da tabela: o grupo de vapor (G1…G4) quando o nome o diz, senão o grupo do catálogo. */
function groupOf(variable: ProcessVariable): string {
  const steam = /\bG(\d)\b/.exec(variable.name);
  return steam ? `Grupo ${steam[1] ?? ''}` : variable.group;
}

/** As variáveis da seção: catálogo (sem as por cilindro) e, no preparo, as fixas. */
export function variablesFor(area: string): ProcessVariable[] {
  const catalog = variablesOfArea(area).filter((v) => v.cylinder === null);
  const all = area === 'preparo' ? [...catalog, ...FIXED_VARIABLES] : catalog;
  const order = new Map<string, number>();
  for (const v of all) if (!order.has(groupOf(v))) order.set(groupOf(v), order.size);
  return [...all].sort((a, b) => (order.get(groupOf(a)) ?? 0) - (order.get(groupOf(b)) ?? 0));
}

const FIXED_TAGS = new Set(FIXED_VARIABLES.map((v) => v.tag));

/** As abas do detalhe fixo ao lado da tabela. */
type Aba = 'tendencia' | 'folha';

function AreaView({
  gateway,
  area,
  onSelectArea,
  tag,
  onSelectTag,
  onOpenBearing,
  proposal,
  onSimulate,
}: {
  readonly gateway: DataGateway;
  readonly area: string;
  readonly onSelectArea: ((area: string) => void) | undefined;
  readonly tag: string | null;
  readonly onSelectTag: (tag: string | null) => void;
  readonly onOpenBearing: ((assetTag: string) => void) | undefined;
  readonly proposal: WhatIfChange | null;
  readonly onSimulate: ((tag: string) => void) | undefined;
}) {
  const label = PROCESS_AREAS.find((item) => item.id === area)?.label ?? area;
  const variables = useMemo(() => variablesFor(area), [area]);
  const [reload, setReload] = useState(0);
  const [onlyOut, setOnlyOut] = useState(false);
  const [aba, setAba] = useState<Aba>('tendencia');
  /**
   * As TAGs do gráfico. `null` é "ninguém escolheu ainda".
   *
   * O estado mora aqui, e não dentro do detalhe, porque quem o muda é a linha
   * da tabela — que é do outro lado da grade. O sentinela `null` existe porque
   * a escolha inicial depende dos alarmes, que só chegam com a resposta: antes
   * dela não há lista para guardar, e uma lista vazia diria "o usuário tirou
   * todas", que é outra coisa.
   */
  const [escolhidas, setEscolhidas] = useState<readonly string[] | null>(null);

  const data = useResource(
    useCallback(
      async (signal: AbortSignal) => {
        /**
         * O dado fixo é buscado em toda seção, e não só no preparo.
         *
         * Ele é uma fixture local — sete variáveis do preparo e, hoje,
         * `alarms: []` —, então buscá-lo sempre não custa requisição nenhuma e
         * tira o `fixed: null` do tipo. Era esse `null` que obrigava cada uso a
         * escrever `fixed?.values ?? []`, e é o tipo de ramo que um dia alguém
         * esquece.
         */
        const [values, alarms, fixed, setpoints] = await Promise.all([
          gateway.processValues({}, signal),
          gateway.alarms({}, signal),
          gateway.fixedProcess(signal),
          gateway.setpointChanges({ limit: 100 }, signal),
        ]);
        return { values, alarms, fixed, setpoints, reload };
      },
      [gateway, reload],
    ),
    { isEmpty: (result) => variables.length === 0 && result.values.values.length === 0 },
  );

  /** A última hora de cada variável, para o minigráfico da linha. */
  const history = useResource(
    useCallback(
      async (signal: AbortSignal) => {
        const values = await gateway.processValues({}, signal);
        const now = Date.parse(values.ts);
        const query = { from: new Date(now - 3_600_000), to: new Date(now), buckets: 60 };
        const trends = await Promise.all(
          variables.map((v) =>
            (FIXED_TAGS.has(v.tag)
              ? (gateway.fixedTrend(v.tag, query, signal) as Promise<TagTrend>)
              : gateway.tagTrend(v.tag, query, signal)
            ).catch(() => null),
          ),
        );
        const out = new Map<string, number[]>();
        variables.forEach((v, i) => {
          const trend = trends[i];
          if (!trend) return;
          const points = seriesOf(trend, now);
          out.set(
            v.tag,
            Array.from(
              { length: 60 },
              (_, k) => valueAt(points, now - 3_600_000 + (k / 59) * 3_600_000) ?? Number.NaN,
            ),
          );
        });
        return out;
      },
      [gateway, variables],
    ),
  );

  return (
    <ResourceState
      resource={data}
      label="o processo"
      emptyMessage="A seção não tem variável no catálogo."
    >
      {({ values, alarms, fixed, setpoints }) => {
        const now = Date.parse(values.ts);
        const pv = new Map(values.values.map((v) => [v.tag, v]));
        for (const v of fixed.values) pv.set(v.tag, v);
        const standing: Alarm[] = [...alarms.alarms, ...fixed.alarms].filter(isStanding);
        const priorityOf = (t: string): DesignPriority | null =>
          worst(standing.filter((a) => a.tag === t).map((a) => designPriority(a.priority)));
        const outOf = (v: ProcessVariable) => {
          const value = pv.get(v.tag)?.value;
          const scale = tagScale(v.tag);
          return (
            priorityOf(v.tag) !== null ||
            (value !== undefined && scale !== null && isOut(scale, value))
          );
        };
        const outCount = variables.filter(outOf).length;
        // um link por mancal: VI e VE do mesmo mancal são o mesmo assunto
        const byBearing = new Map<string, string>();
        for (const a of standing) {
          const bearing = bearingOfProcessTag(a.tag);
          if (bearing && areaOfTag(a.tag) === area && !byBearing.has(bearing.assetTag)) {
            byBearing.set(bearing.assetTag, a.tag);
          }
        }
        const bearings = [...byBearing.values()];
        const shown = onlyOut ? variables.filter(outOf) : variables;
        const areaTags = new Set(variables.map((v) => v.tag));
        const loops = variables.filter((v) => v.controlled && !FIXED_TAGS.has(v.tag));
        const daSecao = setpoints.changes.filter((c) => areaTags.has(c.tag));
        const estados = sectionStates(standing);

        /** A escolha inicial: a TAG que veio de fora, depois as em alarme, depois as malhas. */
        const padrao = [
          ...new Set([
            ...(tag !== null && areaTags.has(tag) ? [tag] : []),
            ...standing.map((a) => a.tag).filter((t) => areaTags.has(t)),
            ...[...loops, ...variables].map((v) => v.tag),
          ]),
        ].slice(0, 3);
        const tags = escolhidas ?? padrao;

        /** Tira a variável do gráfico. É o × do chip, e só isso. */
        const remover = (which: string): void => {
          setEscolhidas((atual) => (atual ?? padrao).filter((item) => item !== which));
        };

        /**
         * Soma ou tira a variável do gráfico, pela linha da tabela.
         *
         * Somando, a TAG também passa a ser a da tela — é ela que o painel de
         * setpoint abre e que atravessa para a Simulação. Tirando, não: quem
         * acabou de tirar a variável do gráfico não está escolhendo mexer nela.
         */
        const alternar = (which: string): void => {
          const dentro = tags.includes(which);
          if (dentro) {
            remover(which);
            return;
          }
          setEscolhidas((atual) => [...(atual ?? padrao), which].slice(-MAX_TREND_TAGS));
          onSelectTag(which);
        };

        return (
          <>
            <PageHeader
              title="Processo"
              context={
                <>
                  {label} · <b className="font-mono font-semibold text-fg">{variables.length}</b>{' '}
                  variáveis ·{' '}
                  <span className={`font-mono ${outCount > 0 ? 'text-alarm-2' : ''}`}>
                    {outCount}
                  </span>{' '}
                  fora da faixa
                  {bearings.map((b) => {
                    const bearing = bearingOfProcessTag(b);
                    return (
                      <span key={b}>
                        {' · mancal '}
                        <button
                          type="button"
                          className="font-mono text-alarm-3 hover:underline"
                          onClick={() => {
                            if (bearing) onOpenBearing?.(bearing.assetTag);
                          }}
                        >
                          {b}
                        </button>
                        {' em Mancais'}
                      </span>
                    );
                  })}
                </>
              }
              index={[
                { id: 'p-var', label: 'Variáveis' },
                { id: 'p-malhas', label: 'Malhas' },
                { id: 'p-sp', label: 'Setpoints' },
              ]}
              actions={
                <>
                  <label className="flex items-center gap-2 text-[12px] text-fg-2">
                    <input
                      type="checkbox"
                      checked={onlyOut}
                      onChange={(event) => {
                        setOnlyOut(event.target.checked);
                      }}
                      className="size-4 accent-action"
                    />
                    Só fora da faixa
                  </label>
                  {/*
                    O botão não abre caixa nenhuma: ele rola até a seção que
                    tem o formulário. Uma janela por cima esconderia a tabela
                    de onde o valor atual está, que é o que alguém olha antes
                    de escrever um setpoint.
                  */}
                  <button
                    type="button"
                    onClick={() => {
                      document
                        .getElementById('p-sp')
                        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                    className="h-7 border border-action px-2.5 text-[12px] text-action-hover hover:bg-action/10"
                  >
                    Alterar setpoint
                  </button>
                </>
              }
            />

            {/*
              Os chips das seções: o nome inteiro e o ponto do pior alarme.

              Eles quebram para a linha de baixo quando a fila acaba, que é a
              regra "nomes de variável sempre inteiros" no caso mais fácil dela
              — a faixa de dez blocos de largura igual tinha de cortar
              "Pré-secagem", o chip não.
            */}
            <nav aria-label="Seções da máquina" className="mb-3.5 flex flex-wrap gap-1.5">
              {estados.map((estado) => (
                <Chip
                  key={estado.id}
                  label={estado.label}
                  priority={estado.out[0]?.priority ?? null}
                  count={estado.out.length > 0 ? estado.out.length : null}
                  selected={estado.id === area}
                  title={
                    estado.out.length === 0
                      ? `${estado.label}: nada fora`
                      : `${estado.label}: ${estado.out.map((item) => item.tag).join(', ')}`
                  }
                  onClick={() => {
                    onSelectArea?.(estado.id);
                  }}
                />
              ))}
            </nav>

            <PageSection id="p-var">
              <div className="grid grid-cols-[minmax(0,1100fr)_minmax(0,716fr)] items-start gap-4">
                <Panel
                  help="processo.variaveis"
                  label={label}
                  title={<span className="text-[17px]">{label}</span>}
                  bodyClassName="flex min-h-0 flex-col"
                  // as contagens e o filtro estão no cabeçalho da tela
                  context="faixa · PV · SP, e a última hora de cada uma"
                >
                  <div
                    role="table"
                    aria-label={`Variáveis de ${label}`}
                    className="flex min-h-0 flex-1 flex-col"
                  >
                    <div
                      role="row"
                      className={`${INSTRUMENT_GRID} border-b border-line pb-1.5 text-[11px] text-fg-3`}
                    >
                      <span role="columnheader" className="min-w-0 truncate">
                        Variável
                      </span>
                      <span
                        role="columnheader"
                        title="Faixa · PV ▾ SP"
                        className="min-w-0 truncate"
                      >
                        Faixa<span className="max-largo:hidden"> · PV ▾ SP</span>
                      </span>
                      <span role="columnheader" className="min-w-0 truncate text-right">
                        PV
                      </span>
                      <span role="columnheader" className="min-w-0 truncate" title="Última 1 h">
                        Última 1 h
                      </span>
                    </div>
                    <div className="min-h-0 flex-1">
                      {shown.length === 0 ? (
                        <p className="py-4 text-[12px] text-fg-2">
                          Nenhuma variável fora da faixa nesta seção.
                        </p>
                      ) : (
                        shown.map((v, index) => {
                          const group = groupOf(v);
                          const value = pv.get(v.tag);
                          const sp = value?.setpoint ?? null;
                          return (
                            <div key={v.tag} role="rowgroup">
                              {index === 0 ||
                              groupOf(shown[index - 1] as ProcessVariable) !== group ? (
                                <div className="border-b border-line pt-3 pb-1.5 text-[11px] font-semibold tracking-[0.05em] text-fg-2 uppercase">
                                  {group}
                                </div>
                              ) : null}
                              <InstrumentRow
                                name={v.name}
                                tag={v.tag}
                                unit={v.unit}
                                pv={value?.value ?? null}
                                pvText={tagValue(value?.value, v.unit)}
                                sp={sp}
                                spText={sp === null ? '–' : tagValue(sp, v.unit)}
                                mode={v.controlled ? 'malha' : null}
                                limits={{ min: v.min, max: v.max, ...v.limits, target: v.target }}
                                history={history.data?.get(v.tag) ?? []}
                                priority={priorityOf(v.tag)}
                                selected={tags.includes(v.tag)}
                                onSelect={() => {
                                  alternar(v.tag);
                                }}
                              />
                            </div>
                          );
                        })
                      )}
                    </div>
                    <p className="border-t border-line py-2.5 text-[11px] text-fg-3">
                      Faixa clara = L–H · marcas = LL/HH · ▾ = SP · clique soma ou tira a variável
                      do gráfico
                    </p>
                  </div>
                </Panel>

                <Detalhe
                  gateway={gateway}
                  area={area}
                  now={now}
                  aba={aba}
                  onAba={setAba}
                  tags={tags}
                  variables={variables}
                  standing={standing}
                  setpoints={setpoints.changes}
                  onRemove={remover}
                  onAdd={(t) => {
                    setEscolhidas((atual) => [...(atual ?? padrao), t].slice(-MAX_TREND_TAGS));
                  }}
                />
              </div>
            </PageSection>

            <PageSection id="p-malhas">
              <SectionTitle
                title="Malhas de controle"
                hint="PV × SP, saída da malha de campo e saturação"
              />
              <Malhas loops={loops} values={pv} priorityOf={priorityOf} />
            </PageSection>

            <PageSection id="p-sp">
              <SectionTitle
                title="Setpoints alterados no turno"
                hint="registro auditado · motivo obrigatório"
              />
              <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,620px)] items-start gap-4">
                <Setpoints changes={daSecao} onSelectTag={onSelectTag} />
                <SetpointPanel
                  gateway={gateway}
                  loops={loops}
                  /*
                    A malha do formulário é a que a tela está olhando.

                    Primeiro a TAG que veio de fora, depois a primeira das
                    escolhidas no gráfico que seja malha — que começam pelas em
                    alarme — e só então a primeira malha do catálogo da seção.
                    É a regra que o painel tinha quando morava na coluna
                    lateral, e ela importa: a primeira malha do catálogo do
                    preparo é a FIC-105, que o motor do simulador não move, e
                    com ela o "Simular esta malha" abria a Simulação em outra
                    malha sem dizer nada. O e2e da ida e volta pegou isso.
                  */
                  tag={
                    tag && loops.some((l) => l.tag === tag)
                      ? tag
                      : (tags.find((t) => loops.some((l) => l.tag === t)) ?? loops[0]?.tag ?? null)
                  }
                  onTag={onSelectTag}
                  proposal={proposal}
                  onSimulate={onSimulate}
                  onWritten={() => {
                    setReload((n) => n + 1);
                  }}
                />
              </div>
            </PageSection>
          </>
        );
      }}
    </ResourceState>
  );
}

/**
 * O detalhe fixo ao lado da tabela, com as duas abas.
 *
 * `sticky top-0`: a tabela de variáveis tem dezenas de linhas e a página rola
 * inteira; sem isso, rolar para ver a décima variável levaria o gráfico dela
 * para fora da tela. É o que o protótipo faz (`.panel.sticky`), e é o par
 * natural de "só a página rola" — nada rola por dentro, mas o que serve de
 * referência acompanha.
 *
 * A aba "Efeito na folha" existe onde há efeito medido na folha, que hoje é o
 * refino: `JIC-101` contra Gurley e tração MD. Nas outras seções ela aparece
 * desligada, com o motivo no `title` — esconder a aba faria parecer que o
 * detalhe tem uma aba só, e escondê-la em silêncio é pior que mostrá-la
 * desligada com a razão escrita.
 */
function Detalhe({
  gateway,
  area,
  now,
  aba,
  onAba,
  tags,
  variables,
  standing,
  setpoints,
  onRemove,
  onAdd,
}: {
  readonly gateway: DataGateway;
  readonly area: string;
  readonly now: number;
  readonly aba: Aba;
  readonly onAba: (aba: Aba) => void;
  readonly tags: readonly string[];
  readonly variables: readonly ProcessVariable[];
  readonly standing: readonly Alarm[];
  readonly setpoints: readonly SetpointChange[];
  /** O × do chip tira a TAG do gráfico, e não mexe na TAG da tela. */
  readonly onRemove: (tag: string) => void;
  readonly onAdd: (tag: string) => void;
}) {
  const folha = area === 'preparo';

  /*
    Os segmentados são o cabeçalho do painel, e não uma linha acima dele.

    Eram: uma barra com "Tendência · Efeito na folha" e, logo abaixo, um painel
    cujo título dizia "Tendência" outra vez — a mesma palavra duas vezes em
    dezesseis pixels de distância. O protótipo põe os segmentados dentro do
    `h2` do painel (`<h2><div class="seg" id="ptabs">…`), que é um cabeçalho só:
    a aba escolhida *é* o título. O nome acessível da região continua o nome do
    painel, pelo `label` de cada um.
  */
  const abas = (
    <Seg
      size="sm"
      label="Detalhe da variável"
      value={aba}
      onChange={onAba}
      options={[
        { value: 'tendencia', label: 'Tendência' },
        {
          value: 'folha',
          label: 'Efeito na folha',
          disabled: !folha,
          title: folha
            ? 'A energia de refino contra os ensaios que ela move'
            : 'O efeito medido na folha existe para o refino (JIC-101 × Gurley e tração MD). Nesta seção não há ensaio de laboratório ligado às variáveis.',
        },
      ]}
    />
  );

  return (
    <div className="sticky top-0 flex flex-col gap-3">
      {aba === 'folha' && folha ? (
        <RefiningEffect
          gateway={gateway}
          now={now}
          setpoints={setpoints}
          title={abas}
          className="min-h-[420px]"
        />
      ) : (
        /*
          A Tendência não tem piso de altura.

          Com `min-h-[420px]` as faixas — 70 px cada, quatro no máximo — ficavam
          encostadas no topo e o eixo de tempo no rodapé do painel, com um vão
          vazio entre eles quando havia uma ou duas TAGs escolhidas. O painel
          agora tem a altura do que ele desenha: o eixo fica logo abaixo da
          última faixa, como no protótipo. Quem precisa de piso é a dispersão do
          refino, que sem ele desenharia pontos num quadrado de 80 px.
        */
        <TrendStack
          gateway={gateway}
          tags={tags}
          now={now}
          fixedTags={FIXED_TAGS}
          options={variables.map((v) => ({ tag: v.tag, name: v.name }))}
          setpoints={setpoints}
          alarms={standing}
          onAdd={onAdd}
          onRemove={onRemove}
          title={abas}
        />
      )}
    </div>
  );
}
