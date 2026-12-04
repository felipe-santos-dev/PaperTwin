import type { LabResult, LabSpec, ReelHold } from '../../api/fixtures';
import type { ReelView } from '../../api/process';
import { hhmm, num } from '../../ui/format';
import { Panel } from '../../ui/Panel';
import { digits } from '../../ui/tagScale';
import { cellOf, type CellState } from './derive';

/**
 * A lista de jumbos, com as seis propriedades principais em marcadores.
 *
 * Era uma matriz de 12 bobinas × 19 ensaios. Ela funcionava como mapa de calor
 * — dá para ver de longe onde está a mancha —, e pagava por isso um preço que a
 * revisão de 1280 px já tinha cobrado: dezenove colunas de 31 px, com o nome do
 * ensaio **de pé** e a TAG cortada em "1206". Dezenove colunas com uma palavra
 * vertical cada não são um cabeçalho; são dezenove perguntas.
 *
 * O layout novo separa as duas leituras. Aqui ficam as **seis propriedades
 * principais**, com espaço para o nome e o valor: é a lista de onde se escolhe
 * a bobina. As dezenove voltam inteiras na seção "Histórico de laudos", embaixo,
 * onde a tabela tem a largura da página e cada coluna cabe deitada.
 *
 * ## Três estados, três formas
 *
 * Quadrado rosa é fora; círculo cheio é dentro; círculo vazado é em atraso. As
 * formas são diferentes porque a diferença entre "fora da especificação" e "o
 * ensaio ainda não saiu" não pode depender de distinguir dois tons de cinza —
 * e porque um laudo em atraso é uma pendência de laboratório, não um resultado
 * ruim.
 */

/**
 * As seis propriedades da lista, na ordem do protótipo.
 *
 * `readonly string[]`, e não uma tupla de literais: quem a usa pergunta
 * "esta TAG está entre as principais?" sobre uma TAG qualquer do catálogo de
 * ensaios, e uma tupla literal obrigaria um `as never` em cada `includes`.
 */
export const PRINCIPAIS: readonly string[] = [
  'LAB-1201',
  'LAB-1202',
  'LAB-1203',
  'LAB-1206',
  'LAB-1211',
  'LAB-1204',
];

/** A sigla de duas letras de cada uma, para o cabeçalho das colunas. */
const SIGLA: Readonly<Record<string, string>> = {
  'LAB-1201': 'GR',
  'LAB-1202': 'UM',
  'LAB-1203': 'ES',
  'LAB-1206': 'TR',
  'LAB-1211': 'CB',
  'LAB-1204': 'LI',
};

export function Jumbos({
  rows,
  specs,
  results,
  holds,
  measured,
  selected,
  onSelect,
}: {
  readonly rows: readonly ReelView[];
  readonly specs: readonly LabSpec[];
  readonly results: readonly LabResult[];
  readonly holds: readonly ReelHold[];
  /** A TAG cujos resultados vêm da API, e não do dado fixo. */
  readonly measured: string | null;
  readonly selected: number | null;
  readonly onSelect: (reel: number) => void;
}) {
  const holdOf = new Map(holds.map((hold) => [hold.reelNumber, hold]));
  const principais = PRINCIPAIS.map((tag) => specs.find((spec) => spec.tag === tag)).filter(
    (spec): spec is LabSpec => spec !== undefined,
  );
  return (
    <Panel
      help="laboratorio.jumbos"
      title="Jumbos"
      label="Jumbos"
      context="clique para ver na carta"
      aside={
        <span
          title={principais.map((spec) => `${SIGLA[spec.tag] ?? ''} ${spec.label}`).join(' · ')}
          className="min-w-0 truncate font-mono text-[10px] tracking-[0.5px]"
        >
          {principais.map((spec) => SIGLA[spec.tag] ?? '').join(' ')}
        </span>
      }
      bodyClassName="flex min-h-0 flex-col"
    >
      <ul>
        {rows.map((reel) => {
          const hold = holdOf.get(reel.number);
          const destino = hold ? hold.status : (reel.disposition ?? '—');
          const ativa = reel.number === selected;
          return (
            <li key={reel.number}>
              <button
                type="button"
                aria-pressed={ativa}
                onClick={() => {
                  onSelect(reel.number);
                }}
                className={`grid w-full grid-cols-[46px_44px_minmax(0,1fr)_120px] items-center gap-x-2 border-b border-line py-2 text-left ${
                  ativa
                    ? 'bg-hover outline outline-1 -outline-offset-1 outline-action'
                    : 'hover:bg-hover'
                }`}
              >
                <span className="font-mono text-[13px]">{reel.number}</span>
                <span className="font-mono text-[11px] text-fg-3">{hhmm(reel.endedAt)}</span>
                <span className="flex min-w-0">
                  <span
                    title={
                      hold ? `${hold.status}: ${hold.reason}` : (reel.dispositionReason ?? destino)
                    }
                    className={`min-w-0 truncate border px-1.5 text-[11px] leading-4 ${
                      hold?.status === 'retida'
                        ? 'border-spec-out bg-spec-out text-spec-out-fg'
                        : hold
                          ? 'border-spec-out text-fg'
                          : reel.disposition === 'aprovada'
                            ? 'border-band text-fg-2'
                            : 'border-spec-out text-fg'
                    }`}
                  >
                    {destino}
                  </span>
                </span>
                <span className="flex items-center justify-end gap-2">
                  {principais.map((spec) => {
                    const cell = cellOf(spec, reel, results);
                    const valor = cell.result?.value ?? null;
                    const medido = spec.tag === measured;
                    return (
                      <Marca
                        key={spec.tag}
                        state={cell.state}
                        title={`${spec.label}${medido ? ' (medido)' : ''} · bobina ${String(reel.number)}: ${
                          valor === null
                            ? cell.state
                            : `${num(valor, Math.max(1, digits(spec.lo)))} ${spec.unit} (${cell.state})`
                        }`}
                      />
                    );
                  })}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 border-t border-line pt-2 text-[11px] text-fg-2">
        <Marca state="dentro" title="dentro" /> dentro · <Marca state="fora" title="fora" /> fora ·{' '}
        <Marca state="atrasado" title="em atraso" /> em atraso
        {/*
          A legenda diz qual ensaio é medido, e para no ponto.

          Ela dizia "… é medido; o resto é ilustrativo", e o "o resto é
          ilustrativo" era a terceira vez que a mesma frase aparecia na tela: o
          selo "ilustrativo" está em cada linha que o é, e o rodapé da tela já
          explica a origem de cada dado. A revisão da fase 3 pediu que saísse.
        */}
        {measured ? (
          <>
            {' · '}
            <span className="font-mono text-[10px]">{measured}</span> é medido
          </>
        ) : null}
      </p>
    </Panel>
  );
}

/** O marcador de um resultado: forma pelo estado, não só cor. */
function Marca({ state, title }: { readonly state: CellState; readonly title: string }) {
  const comum = 'inline-block size-2.5 shrink-0 align-middle';
  if (state === 'fora') {
    return <span title={title} className={`${comum} rounded-[2px] bg-spec-out`} />;
  }
  if (state === 'limite') {
    return (
      <span
        title={title}
        className={`${comum} rounded-full border border-spec-edge-line bg-spec-edge`}
      />
    );
  }
  if (state === 'dentro') {
    return <span title={title} className={`${comum} rounded-full bg-fg-2`} />;
  }
  return <span title={title} className={`${comum} rounded-full border border-tick`} />;
}
