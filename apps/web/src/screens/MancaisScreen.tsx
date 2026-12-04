import { useCallback, useMemo, useState } from 'react';
import {
  assetByTag,
  DRYER_BEARING_ISO,
  DRYER_BEARING_TAGS,
  isoLimitsOf,
  monitoredAssets,
  MP1,
  type AssetTag,
  type IsoZone,
} from '@mp1/shared';

import type { DataGateway } from '../api/gateway';
import { BearingBar, TemperatureBar } from '../ui/BearingBar';
import { Sparkline } from '../ui/chart/Sparkline';
import { num } from '../ui/format';
import { PageHeader } from '../ui/PageHeader';
import { Panel } from '../ui/Panel';
import { ResourceState } from '../ui/ResourceState';
import { PageSection, SectionTitle } from '../ui/SectionTitle';
import { useResource } from '../ui/useResource';
import { BearingDetail } from './mancais/BearingDetail';
import { rank, TEMP_LIMITS, visible, zoneOf, type BearingRow } from './mancais/derive';
import { Dispersao } from './mancais/Dispersao';
import { MachinePanel } from './mancais/MachinePanel';
import { Sugestao } from './mancais/Sugestao';

/**
 * Mancais — os mancais monitorados, do pior para o melhor.
 *
 * Mancal de cilindro secador vem dos valores de processo (`VI-51nn`,
 * `TI-53nn`); os outros, que não têm TAG no catálogo, vêm da rota do ativo,
 * que traz a última leitura e a classe ISO. A lista mostra sempre os que estão
 * em zona B, C ou D e os dez de maior vibração; o resto fica atrás de "mostrar
 * todos". À direita, o mancal escolhido e a cena 3D sincronizada com a lista.
 */

export interface MancaisScreenProps {
  readonly gateway: DataGateway;
  /** O mancal aberto, pela tag do ativo, quando outra tela pediu. */
  readonly assetTag: string | null;
  readonly onSelect: (assetTag: string | null) => void;
  /** Abre a tendência de uma TAG na tela de Processo. */
  readonly onOpenTag: (tag: string) => void;
  /** Abre a nota na tela de Notas. */
  readonly onOpenNote: (number: string) => void;
  /** Mostra o mancal na cena da tela de Máquina. */
  readonly onOpenMachine: (assetTag: string) => void;
}

const DRYER_LIMITS = isoLimitsOf(DRYER_BEARING_ISO);
const DRYER = new Set<string>(DRYER_BEARING_TAGS.map((b) => b.assetTag));

export function MancaisScreen({
  gateway,
  assetTag,
  onSelect,
  onOpenTag,
  onOpenNote,
  onOpenMachine,
}: MancaisScreenProps) {
  const data = useResource(
    useCallback(
      async (signal: AbortSignal) => {
        const others = monitoredAssets(MP1).filter(
          (a) => a.kind === 'bearing' && !DRYER.has(a.tag),
        );
        const [values, details, rounds, notes, suggestions] = await Promise.all([
          gateway.processValues({ area: 'mancais' }, signal),
          Promise.all(others.map((a) => gateway.asset(a.tag, signal).catch(() => null))),
          gateway.rounds({ limit: 20 }, signal),
          gateway.notes({ limit: 100 }, signal),
          gateway.noteSuggestions({ status: 'sugerida', limit: 100 }, signal),
        ]);
        const byTag = new Map(values.values.map((v) => [v.tag, v.value]));
        const rows: BearingRow[] = [
          ...DRYER_BEARING_TAGS.map((b) => {
            const rms = byTag.get(b.vibration) ?? null;
            return {
              assetTag: b.assetTag,
              label: assetByTag(MP1, b.assetTag)?.label ?? b.assetTag,
              side: b.side,
              vibrationTag: b.vibration,
              temperatureTag: b.temperature,
              rms,
              temperature: byTag.get(b.temperature) ?? null,
              limits: DRYER_LIMITS,
              zone: zoneOf(rms, DRYER_LIMITS),
            };
          }),
          ...others.map((a, i) => {
            const detail = details[i];
            const rms = detail?.status.latest?.rmsMmS ?? null;
            const limits = detail?.limits ?? (a.iso ? isoLimitsOf(a.iso) : null);
            return {
              assetTag: a.tag,
              label: a.label,
              side: a.side,
              vibrationTag: null,
              temperatureTag: null,
              rms,
              temperature: detail?.status.latest?.tempC ?? null,
              limits,
              zone: zoneOf(rms, limits),
            };
          }),
        ];
        return {
          rows: rank(rows),
          rounds: rounds.rounds,
          notes: notes.notes,
          suggestions: suggestions.suggestions,
        };
      },
      [gateway],
    ),
    { isEmpty: (result) => result.rows.every((row) => row.rms === null) },
  );

  return (
    <ResourceState
      resource={data}
      label="os mancais"
      emptyMessage="Nenhuma leitura de mancal. A simulação precisa rodar um intervalo."
    >
      {({ rows, rounds, notes, suggestions }) => {
        const current = rows.find((row) => row.assetTag === assetTag) ?? rows[0] ?? null;
        const zones = new Map<AssetTag, IsoZone>();
        for (const row of rows) if (row.zone) zones.set(row.assetTag, row.zone);
        /**
         * A sugestão do mancal escolhido, se houver.
         *
         * Ela entra entre o detalhe e o mapa, e empurra a altura mínima da
         * coluna: em 1920 a tela continua sem rolar, e em 1440 a página rola,
         * como já rola na Simulação.
         */
        const sugestão = current
          ? (suggestions.find((item) => item.assetTag === current.assetTag) ?? null)
          : null;
        const naZona = (zone: IsoZone) => rows.filter((row) => row.zone === zone).length;
        return (
          <>
            <PageHeader
              title="Mancais"
              index={[
                { id: 'm-lista', label: 'Lista' },
                { id: 'm-mapa', label: 'Mapa 2D' },
                { id: 'm-disp', label: 'Vibração × temperatura' },
              ]}
              context={
                <>
                  <b className="font-mono font-semibold text-fg">{rows.length}</b> mancais ·{' '}
                  <span className="font-mono">{naZona('B')}</span> em B ·{' '}
                  <span className={`font-mono ${naZona('C') > 0 ? 'text-alarm-3' : ''}`}>
                    {naZona('C')}
                  </span>{' '}
                  em C ·{' '}
                  <span className={`font-mono ${naZona('D') > 0 ? 'text-alarm-1' : ''}`}>
                    {naZona('D')}
                  </span>{' '}
                  em D
                </>
              }
            />
            {/*
              Lista e detalhe em cima; mapa e dispersão são seções da página.

              Os três painéis dividiam a coluna da direita, e aí ou o mapa 2D
              encolhia até não mostrar mais a máquina, ou a coluna rolava por
              dentro — que é o que o layout novo não quer. Na Fase 4 o mapa e a
              dispersão desceram para seções de largura inteira, como o
              protótipo (`#m-mapa`, `#m-disp`): em cima fica o par lista +
              detalhe, e é a página que rola até o resto.
            */}
            <PageSection id="m-lista">
              <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-4">
                <Ranking
                  gateway={gateway}
                  rows={rows}
                  selected={current?.assetTag ?? null}
                  onSelect={onSelect}
                />
                {/*
                  O detalhe acompanha a rolagem, como no Processo: a lista tem
                  98 linhas, e quem rola até a nonagésima perde de vista o
                  gráfico do mancal que escolheu.
                */}
                <div className="sticky top-0 flex min-w-0 flex-col gap-4">
                  {current ? (
                    <BearingDetail
                      key={current.assetTag}
                      gateway={gateway}
                      row={current}
                      rounds={rounds}
                      notes={notes}
                      onOpenNote={onOpenNote}
                      onOpenMachine={onOpenMachine}
                      className="shrink-0"
                    />
                  ) : null}
                  {sugestão ? (
                    <Sugestao
                      key={sugestão.id}
                      gateway={gateway}
                      suggestion={sugestão}
                      onOpenTag={onOpenTag}
                      onOpenNote={onOpenNote}
                      onDecided={data.reload}
                      className="shrink-0"
                    />
                  ) : null}
                </div>
              </div>
            </PageSection>

            <PageSection id="m-mapa">
              <SectionTitle
                title="Mapa 2D dos mancais"
                hint="36 cilindros secadores · lado comando em cima, acionamento embaixo · clique num ponto"
              />
              {/*
                Piso de altura, e não altura fixa — nem `flex-1`.

                `flex-1` não serve: o painel pediria a altura do conteúdo, o
                conteúdo é uma cena que mede a altura do painel, e os dois se
                empurram. Medido antes: o canvas chegou a **5.072 px**, com a
                página rolando 2.820 px e os mancais todos fora da janela.

                A altura fixa de 320 px também não servia, e foi o que a Fase 4
                quebrou: o mapa é uma vista lateral, e a altura dela sai da
                largura. A 1.920 px o painel tem 1.767 px de largura e o desenho
                pede 353 px de altura — os 250 px que sobravam do cabeçalho
                cortavam o lado do acionamento. A 1.280 px o mesmo desenho pede
                250 px e caberia; era um defeito que só aparecia na tela larga.

                Com piso, a altura do painel é a natural do desenho (que a 1.920
                px dá os 353 px), e o piso garante o mínimo na tela estreita. O
                mapa não oscila: ele achata o exagero vertical até o limite de
                1,5× e a caixa medida vira exatamente a altura que ele pediu.
              */}
              <MachinePanel
                rows={rows}
                selected={current?.assetTag ?? null}
                onSelect={onSelect}
                zones={zones}
                className="min-h-[320px]"
              />
            </PageSection>

            <PageSection id="m-disp">
              <SectionTitle
                title="Vibração × temperatura"
                hint="quem está quente e vibrando ao mesmo tempo fica no canto de cima à direita"
              />
              <Dispersao rows={rows} selected={current?.assetTag ?? null} onSelect={onSelect} />
            </PageSection>
          </>
        );
      }}
    </ResourceState>
  );
}

/**
 * A grade da lista, larga ou estreita conforme a largura **do painel**.
 *
 * A versão larga pede 736 px (656 px de colunas mais os cinco vãos de 16 px), e
 * quem decide se eles existem é o painel, não a janela: com o detalhe ao lado, a
 * lista fica com pouco mais de metade da tela. Enquanto isto era `largo:`
 * (1.440 px de janela), a 1.440×900 a grade larga entrava num painel de 664 px
 * e empurrava a última coluna — a miniatura da vibração — 98 px para fora da
 * borda. A consulta de contêiner (`@min-[760px]:`, com o `@container` no corpo
 * do painel) mede o lugar certo, e o mesmo valor vale em qualquer janela.
 */
const GRID =
  'grid grid-cols-[minmax(108px,180px)_minmax(130px,1fr)_72px_minmax(72px,130px)_40px_minmax(76px,160px)] items-center gap-x-2 @min-[760px]:grid-cols-[minmax(150px,200px)_minmax(180px,1fr)_88px_minmax(90px,150px)_48px_minmax(100px,180px)] @min-[760px]:gap-x-4';

function Ranking({
  gateway,
  rows,
  selected,
  onSelect,
}: {
  readonly gateway: DataGateway;
  readonly rows: readonly BearingRow[];
  readonly selected: string | null;
  readonly onSelect: (assetTag: string | null) => void;
}) {
  const [all, setAll] = useState(false);
  const shortList = useMemo(() => visible(rows), [rows]);
  const shown = all ? rows : shortList;
  const hidden = rows.length - shortList.length;

  return (
    <Panel
      help="mancais.ranking"
      title={<span className="text-[16px]">Mancais por severidade</span>}
      label="Mancais por severidade"
      /*
        A contagem por zona subiu para o cabeçalho da tela.

        "98 mancais · 53 em B · 0 em C · 1 em D" é o retrato da tela inteira, não
        deste painel — o detalhe ao lado e o mapa embaixo falam dos mesmos 98. No
        cabeçalho ela é lida uma vez; aqui, era lida de novo a cada painel.
      */
      context="velocidade RMS 10–1.000 Hz"

      bodyClassName="@container flex min-h-0 flex-col"
    >
      <div
        role="table"
        aria-label="Mancais do pior para o melhor"
        className="flex min-h-0 flex-1 flex-col"
      >
        <div role="row" className={`${GRID} border-b border-line pb-1.5 text-[11px] text-fg-3`}>
          <span role="columnheader">Mancal</span>
          {/*
            O qualificador some; a palavra nunca se parte.

            Estes dois cabeçalhos tinham `truncate`, e a 1.280 px a coluna é
            estreita o bastante para o corte aparecer: "zonas A …" e
            "temperatura…". Cortar é o que a revisão da Fase 3 proibiu, e num
            rótulo cortado o que se perde é justamente a parte que explica (até
            que zona vai a escala, qual é o limite).

            Então o que é dispensável sai inteiro em vez de ser cortado pela
            metade: abaixo de 760 px de **painel** ficam só "ISO 20816-3" e
            "temperatura", e a régua é o mesmo `@container` que decide se a
            lista e o detalhe ficam lado a lado — o painel, não a janela.
          */}
          <span role="columnheader">
            ISO 20816-3<span className="hidden @min-[760px]:inline"> · zonas A B C D</span>
          </span>
          <span role="columnheader" className="text-right">
            vibração
          </span>
          <span role="columnheader">
            temperatura
            <span className="hidden @min-[760px]:inline">
              {' '}
              · {TEMP_LIMITS.attention} / {TEMP_LIMITS.alarm} °C
            </span>
          </span>
          <span role="columnheader" />
          <span role="columnheader">janela da API</span>
        </div>
        <div className="min-h-0 flex-1">
          {shown.map((row) => (
            <Row
              key={row.assetTag}
              gateway={gateway}
              row={row}
              active={row.assetTag === selected}
              onSelect={() => {
                onSelect(row.assetTag);
              }}
            />
          ))}
        </div>
        <div className="flex items-center gap-5 border-t border-line pt-2.5 text-[11px] text-fg-3">
          {hidden > 0 || all ? (
            <button
              type="button"
              onClick={() => {
                setAll((value) => !value);
              }}
              className="text-action hover:text-action-hover"
            >
              {all ? 'mostrar só os principais' : `mostrar todos (+${String(hidden)})`}
            </button>
          ) : null}
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-px bg-fg" /> valor no início da janela
          </span>
          <span>sempre visíveis: zona B, C ou D e os 10 de maior vibração</span>
        </div>
      </div>
    </Panel>
  );
}

function Row({
  gateway,
  row,
  active,
  onSelect,
}: {
  readonly gateway: DataGateway;
  readonly row: BearingRow;
  readonly active: boolean;
  readonly onSelect: () => void;
}) {
  const history = useResource(
    useCallback(
      (signal: AbortSignal) => gateway.vibration(row.assetTag, {}, signal),
      [gateway, row.assetTag],
    ),
  );
  const values = history.data?.buckets.map((b) => b.rmsAvgMmS) ?? [];
  const color =
    row.zone === 'D'
      ? 'var(--color-alarm-1)'
      : row.zone === 'C'
        ? 'var(--color-alarm-3)'
        : 'var(--color-fg)';

  return (
    <div
      role="row"
      data-asset={row.assetTag}
      aria-selected={active}
      onClick={onSelect}
      className={`${GRID} min-h-14 cursor-pointer border border-b-line px-1 ${
        active ? 'border-action bg-hover' : 'border-transparent border-b-line hover:bg-hover'
      }`}
    >
      <div role="cell" className="min-w-0">
        {/* o nome do mancal sai inteiro, em duas linhas quando não cabe */}
        <div className="text-[13px] leading-tight break-words" title={row.label}>
          {row.label.replace(/^Mancal (LA|LC) · /, '')}
        </div>
        <div className="font-mono text-[10px] text-fg-3">
          {row.vibrationTag ?? row.assetTag}
          {row.side ? ` · ${row.side}` : ''}
        </div>
      </div>
      <div role="cell">
        {row.limits ? (
          <BearingBar
            value={row.rms}
            limits={row.limits}
            weekAgo={values[0] ?? null}
            label={`${row.label}: zona ${row.zone ?? '—'}`}
          />
        ) : (
          <span className="text-[11px] text-fg-3">sem classe ISO</span>
        )}
      </div>
      <div role="cell" className="text-right">
        <span className="font-mono text-[16px]" style={{ color }}>
          {row.rms === null ? '—' : num(row.rms, 1)}
        </span>
        <span className="ml-1 text-[11px] text-fg-2">mm/s</span>
      </div>
      <div role="cell">
        <TemperatureBar value={row.temperature} />
      </div>
      <div role="cell" className="text-right">
        <span className="font-mono text-[13px]">
          {row.temperature === null ? '—' : num(row.temperature, 0)}
        </span>
        <span className="ml-1 text-[10px] text-fg-2">°C</span>
      </div>
      <div role="cell" className="min-w-0">
        <Sparkline
          values={values}
          band={row.limits ? { lo: row.limits.bToC, hi: row.limits.cToD } : null}
          bandColor="color-mix(in srgb, var(--color-iso-c-line) 22%, transparent)"
          lastColor={color}
          className="h-[22px] w-full"
          label={`${row.label}: vibração na janela`}
        />
      </div>
    </div>
  );
}
