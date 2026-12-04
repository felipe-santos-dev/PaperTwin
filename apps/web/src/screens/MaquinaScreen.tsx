import { lazy, Suspense, useCallback, useMemo, useState } from 'react';

import { assetByTag, monitoredAssets, MP1, type AssetTag } from '@mp1/shared';

import type { DataGateway } from '../api/gateway';
import { DEFAULT_VIEW, SCENE_VIEWS, viewForAsset, type SceneView } from '../scene/views';
import type { SceneState } from '../scene/sceneState';
import { AssetPanel } from '../ui/AssetPanel';
import { PageHeader } from '../ui/PageHeader';
import { sectionStates } from '../ui/sections';
import { PageSection, SectionTitle } from '../ui/SectionTitle';
import { useAssetDetail, type AssetFetchers } from '../ui/useAssetDetail';
import { useResource } from '../ui/useResource';

/**
 * Máquina — a cena 3D navegável.
 *
 * É a tela a que se volta: as outras seis respondem perguntas, esta mostra onde
 * as coisas estão. Clicar num mancal abre o painel de vibração dele, que é o
 * caminho curto entre "vi algo estranho na máquina" e "o que esse mancal está
 * fazendo".
 *
 * O three.js entra por `lazy`: é cerca de 1 MB, e quem abre a tela de Turno não
 * deve pagar por ele. O código da cena vem da Fase 2, gerado do modelo
 * declarativo em `mp1.ts` — nenhuma geometria é escrita à mão aqui.
 */

const MachineScene = lazy(() => import('../scene/MachineScene'));

export interface MaquinaScreenProps {
  readonly gateway: DataGateway;
  /** O ativo aberto, quando outra tela pediu. */
  readonly assetTag: string | null;
  readonly onSelect: (assetTag: string | null) => void;
  /** Leva ao simulador, pelo botão do canto da cena. */
  readonly onOpenSimulacao: () => void;
}

/**
 * De que seção da máquina é cada área do Processo, para a câmera.
 *
 * As dez áreas do Processo são o recorte de quem opera; os enquadramentos da
 * cena são o recorte de quem olha. Seis coincidem e têm vista própria. As
 * outras quatro — preparo, caixa de entrada, formação e prensas — não têm: o
 * preparo fica fora da máquina (é a casa de massa) e as três primeiras seções
 * ainda não foram modeladas em detalhe, então o cartão leva à visão geral em
 * vez de a um enquadramento que não existe.
 */
const VISTA_DA_AREA: Readonly<Record<string, string>> = {
  'pré-secagem': 'pre-dryer',
  'speed sizer': 'speed-sizer',
  'pós-secagem': 'post-dryer',
  calandra: 'calender',
  qcs: 'scanner-2',
  pope: 'pope-reel',
};

export function MaquinaScreen({
  gateway,
  assetTag,
  onSelect,
  onOpenSimulacao,
}: MaquinaScreenProps) {
  const selected = assetTag ? assetByTag(MP1, assetTag) : null;

  const [view, setView] = useState<SceneView>(() =>
    selected ? viewForAsset(selected) : DEFAULT_VIEW,
  );
  const [hoveredTag, setHoveredTag] = useState<AssetTag | null>(null);
  const [playing, setPlaying] = useState(true);
  const [steam, setSteam] = useState(false);

  const select = useCallback(
    (tag: AssetTag | null) => {
      onSelect(tag);
      const asset = tag ? assetByTag(MP1, tag) : null;
      if (asset) setView(viewForAsset(asset));
    },
    [onSelect],
  );

  const hover = useCallback((tag: AssetTag | null) => {
    setHoveredTag(tag);
  }, []);

  const sceneState: SceneState = useMemo(
    () => ({ selectedTag: assetTag, select, hoveredTag, hover, playing, steam }),
    [assetTag, select, hoveredTag, hover, playing, steam],
  );

  /**
   * As buscas vêm do portão, estáveis entre renders.
   *
   * O painel é o da Fase 3, com a tendência de 72 h e a estimativa de vida útil
   * restante já calculadas pelo servidor. Reescrevê-lo daria um segundo painel
   * do mesmo mancal — e dois painéis do mesmo mancal discordam na terceira casa
   * e depois na primeira.
   */
  const fetchers: AssetFetchers = useMemo(
    () => ({
      fetchAsset: (tag, signal) => gateway.asset(tag, signal),
      fetchVibration: (tag, _query, signal) => gateway.vibration(tag, undefined, signal),
    }),
    [gateway],
  );

  const assetData = useAssetDetail(assetTag, fetchers);

  const alarmes = useResource(
    useCallback((signal: AbortSignal) => gateway.alarms({}, signal), [gateway]),
  );
  const estados = sectionStates(alarmes.data?.alarms ?? []);

  /** Leva a câmera à seção, se ela tiver enquadramento próprio. */
  const focar = useCallback((area: string) => {
    const id = VISTA_DA_AREA[area];
    const vista = SCENE_VIEWS.find((candidate) => candidate.id === id) ?? DEFAULT_VIEW;
    setView(vista);
    globalThis.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  return (
    <>
      <PageHeader
        title="Máquina"
        index={[{ id: 'mq-secoes', label: 'Estado por seção' }]}
        context={
          <>
            cena navegável, gerada do modelo declarativo ·{' '}
            <b className="font-mono font-semibold text-fg">{MP1.sections.length}</b> seções ·{' '}
            <span className="font-mono">{monitoredAssets(MP1).length}</span> ativos medidos
          </>
        }
      />
      {/*
        A cena ocupa a largura inteira, e os controles ficam **dentro** dela.

        Antes havia uma coluna de navegação de 200 px à esquerda, uma barra de
        botões acima e um painel de 384 px à direita quando algo estava
        escolhido: a cena recebia o que sobrava, e numa tela de 1.280 px sobrava
        menos da metade. A Fase 4 pede o contrário — "3D em tela cheia, sem
        painéis por cima" —, e é o que o protótipo faz: os enquadramentos viram
        um seletor no canto de cima à esquerda, os três botões ficam no canto
        oposto, a dica fica embaixo, e o painel do ativo escolhido desce para
        **abaixo** da cena, onde não cobre nada.
      */}
      <section
        aria-label="Cena da máquina"
        className="relative h-[calc(100vh-170px)] min-h-[420px] overflow-hidden border border-line"
      >
        <Suspense fallback={<SceneLoading />}>
          <MachineScene view={view} state={sceneState} />
        </Suspense>

        <div className="absolute top-3.5 left-3.5 flex items-center gap-3">
          <label className="flex items-center gap-2 border border-line bg-chrome/90 px-2.5 py-1.5 text-[13px] text-fg">
            <span className="sr-only">Enquadramento da cena</span>
            <select
              value={view.id}
              onChange={(event) => {
                const escolhida = SCENE_VIEWS.find(
                  (candidate) => candidate.id === event.target.value,
                );
                if (escolhida) setView(escolhida);
              }}
              className="bg-transparent text-[13px] text-fg outline-none"
            >
              {SCENE_VIEWS.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.label}
                  {candidate.hint ? ` · ${candidate.hint}` : ''}
                </option>
              ))}
            </select>
          </label>
          <span className="text-[12px] text-fg-3 max-largo:hidden">
            clique num mancal · role a página para o estado das seções
          </span>
        </div>

        <div className="absolute top-3.5 right-3.5 flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSteam((ligado) => !ligado);
            }}
            aria-pressed={steam}
            title="O vapor da capota esconde a secagem, que é o que mais se olha. Fica desligado até alguém pedir."
            className={`h-8 border bg-chrome/90 px-3 text-[13px] ${
              steam
                ? 'border-action text-fg'
                : 'border-line-strong text-fg-2 hover:border-action hover:text-fg'
            }`}
          >
            Vapor
          </button>
          <button
            type="button"
            onClick={() => {
              setPlaying((running) => !running);
            }}
            aria-pressed={!playing}
            className="h-8 border border-line-strong bg-chrome/90 px-3 text-[13px] text-fg-2 hover:border-action hover:text-fg"
          >
            {playing ? 'Pausar' : 'Animar'}
          </button>
          <button
            type="button"
            onClick={onOpenSimulacao}
            className="h-8 border border-line-strong bg-chrome/90 px-3 text-[13px] text-fg-2 hover:border-action hover:text-fg"
          >
            Abrir no simulador
          </button>
        </div>

        <p className="pointer-events-none absolute bottom-3.5 left-1/2 -translate-x-1/2 border border-line bg-chrome/90 px-3 py-1.5 text-[12px] text-fg-2">
          Arraste para girar · role sobre a cena para zoom · ↓ role a página
        </p>
      </section>

      {selected ? (
        <div className="mt-4">
          <AssetPanel
            asset={selected}
            data={assetData}
            onClose={() => {
              onSelect(null);
            }}
          />
        </div>
      ) : null}

      <PageSection id="mq-secoes">
        <SectionTitle title="Estado por seção" hint="clique para focar a câmera" />
        <ul className="grid gap-2 grid-cols-2 largo:grid-cols-5">
          {estados.map((estado) => {
            const pior = estado.out[0]?.priority ?? null;
            const temVista = VISTA_DA_AREA[estado.id] !== undefined;
            return (
              <li key={estado.id}>
                <button
                  type="button"
                  onClick={() => {
                    focar(estado.id);
                  }}
                  title={
                    temVista
                      ? `Enquadrar ${estado.label} na cena`
                      : `${estado.label} ainda não tem enquadramento próprio: a câmera volta à visão geral`
                  }
                  className={`flex h-full w-full flex-col gap-1 border px-3 py-2.5 text-left hover:bg-hover ${
                    pior === 1 ? 'border-alarm-1/60' : pior ? 'border-alarm-3/60' : 'border-line'
                  }`}
                >
                  <span className="text-[13px] leading-tight break-words text-fg">
                    {estado.label}
                  </span>
                  <span
                    className={`text-[11px] ${estado.out.length > 0 ? 'text-alarm-3' : 'text-fg-3'}`}
                  >
                    {estado.out.length === 0
                      ? 'tudo dentro'
                      : `${String(estado.out.length)} fora da faixa`}
                  </span>
                  <span className="font-mono text-[10px] text-fg-3">
                    {estado.out
                      .slice(0, 2)
                      .map((item) => item.tag)
                      .join(' · ') || '—'}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </PageSection>
    </>
  );
}

function SceneLoading() {
  return (
    <div role="status" className="grid h-full place-items-center text-sm text-fg-2">
      Carregando a cena 3D…
    </div>
  );
}
