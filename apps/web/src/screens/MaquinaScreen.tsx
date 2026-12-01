import { lazy, Suspense, useCallback, useMemo, useState } from 'react';

import { assetByTag, monitoredAssets, MP1, type AssetTag } from '@mp1/shared';

import type { DataGateway } from '../api/gateway';
import { DEFAULT_VIEW, SCENE_VIEWS, viewForAsset, type SceneView } from '../scene/views';
import type { SceneState } from '../scene/sceneState';
import { AssetPanel } from '../ui/AssetPanel';
import { PageHeader } from '../ui/PageHeader';
import { useAssetDetail, type AssetFetchers } from '../ui/useAssetDetail';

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
}

export function MaquinaScreen({ gateway, assetTag, onSelect }: MaquinaScreenProps) {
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

  return (
    <>
      <PageHeader
        title="Máquina"
        context={
          <>
            cena navegável, gerada do modelo declarativo ·{' '}
            <b className="font-mono font-semibold text-fg">{MP1.sections.length}</b> seções ·{' '}
            <span className="font-mono">{monitoredAssets(MP1).length}</span> ativos medidos
          </>
        }
      />
      <header className="mb-3 flex items-center gap-4">
        <button
          type="button"
          onClick={() => {
            setSteam((ligado) => !ligado);
          }}
          aria-pressed={steam}
          title="O vapor da capota esconde a secagem, que é o que mais se olha. Fica desligado até alguém pedir."
          className={`ml-auto h-8 border px-3 text-[13px] ${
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
          className="h-8 border border-line-strong px-3 text-[13px] text-fg-2 hover:border-action hover:text-fg"
        >
          {playing ? 'Pausar' : 'Animar'}
        </button>
      </header>

      <div className="flex min-h-0 flex-1 gap-4 max-lg:flex-col">
        <nav
          aria-label="Ir para"
          className="flex shrink-0 flex-col gap-0.5 text-sm max-lg:flex-row max-lg:flex-wrap"
        >
          {SCENE_VIEWS.map((candidate) => (
            <button
              key={candidate.id}
              type="button"
              onClick={() => {
                setView(candidate);
              }}
              aria-current={candidate.id === view.id}
              className={`flex min-h-10 items-center justify-between gap-3 border-l-2 px-2.5 py-1.5 text-left text-[13px] ${
                candidate.id === view.id
                  ? 'border-action bg-hover text-fg'
                  : 'border-transparent text-fg-2 hover:bg-hover hover:text-fg'
              }`}
            >
              {candidate.label}
              {candidate.hint && (
                <small className="font-mono text-[11px] text-fg-3">{candidate.hint}</small>
              )}
            </button>
          ))}
        </nav>

        <div className="relative min-h-80 min-w-0 flex-1 overflow-hidden border border-line">
          <Suspense fallback={<SceneLoading />}>
            <MachineScene view={view} state={sceneState} />
          </Suspense>

          {!selected && (
            <p className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 border border-line bg-panel/90 px-3 py-1.5 text-[12px] text-fg-2">
              Arraste para girar · role para zoom · clique num mancal
            </p>
          )}
        </div>

        {selected && (
          <div className="w-96 shrink-0 border-l border-line pl-4 max-lg:w-full max-lg:border-l-0 max-lg:pl-0">
            <AssetPanel
              asset={selected}
              data={assetData}
              onClose={() => {
                onSelect(null);
              }}
            />
          </div>
        )}
      </div>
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
