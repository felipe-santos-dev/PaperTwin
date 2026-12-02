import type { LabResult, LabSpec, ReelHold } from '../../api/fixtures';
import type { ReelView } from '../../api/process';
import { num } from '../../ui/format';
import { Panel } from '../../ui/Panel';
import { digits } from '../../ui/tagScale';
import { cellOf } from './derive';

/**
 * Histórico de laudos: todas as propriedades, uma bobina por linha.
 *
 * É onde os dezenove ensaios voltam inteiros. A lista de cima mostra as seis
 * principais com espaço para o nome; aqui a tabela tem a largura da página, e
 * dezenove colunas de ~70 px cabem deitadas, com o nome e a unidade no
 * cabeçalho em vez de uma palavra de pé.
 *
 * O valor fora da especificação fica rosa; o ensaio que não saiu diz "atraso";
 * o que não era desta bobina fica em branco — a frequência de cada ensaio está
 * no `title` do cabeçalho da coluna.
 */

export function Laudos({
  rows,
  specs,
  results,
  holds,
  measured,
}: {
  readonly rows: readonly ReelView[];
  readonly specs: readonly LabSpec[];
  readonly results: readonly LabResult[];
  readonly holds: readonly ReelHold[];
  readonly measured: string | null;
}) {
  const holdOf = new Map(holds.map((hold) => [hold.reelNumber, hold]));
  const grid = {
    gridTemplateColumns: `58px repeat(${String(specs.length)}, minmax(0, 1fr)) 96px`,
  };

  return (
    <Panel
      help="laboratorio.laudos"
      title="Laudos por bobina"
      label="Histórico de laudos"
      context={`${String(specs.length)} ensaios · ${String(rows.length)} bobinas`}
      aside={
        measured ? (
          <span
            title={`${measured} vem da API; os outros ensaios são dado fixo`}
            className="truncate"
          >
            <span className="font-mono text-[10px]">{measured}</span> medido
          </span>
        ) : null
      }
    >
      <div role="table" aria-label="Histórico de laudos" className="min-w-0">
        <div
          role="row"
          className="grid gap-x-2 border-b border-line pb-1.5 text-[10px] text-fg-3"
          style={grid}
        >
          <span role="columnheader" className="font-mono">
            bobina
          </span>
          {specs.map((spec) => (
            <span
              key={spec.tag}
              role="columnheader"
              title={`${spec.label} · ${spec.tag} · espec. ${num(spec.lo, digits(spec.lo))}–${num(spec.hi, digits(spec.hi))} ${spec.unit} · a cada ${String(spec.everyReels)} bobina${spec.everyReels > 1 ? 's' : ''}`}
              className="min-w-0 truncate text-right"
            >
              {spec.label} <span className="text-fg-3">{spec.unit}</span>
            </span>
          ))}
          <span role="columnheader" className="font-mono">
            destino
          </span>
        </div>
        {rows.map((reel) => {
          const hold = holdOf.get(reel.number);
          const destino = hold ? hold.status : (reel.disposition ?? '—');
          return (
            <div
              key={reel.number}
              role="row"
              className="grid items-center gap-x-2 border-b border-line py-1.5"
              style={grid}
            >
              <span role="cell" className="font-mono text-[12px]">
                {reel.number}
              </span>
              {specs.map((spec) => {
                const cell = cellOf(spec, reel, results);
                const valor = cell.result?.value ?? null;
                return (
                  <span
                    key={spec.tag}
                    role="cell"
                    title={`${spec.label} · bobina ${String(reel.number)}: ${cell.state}`}
                    className={`min-w-0 truncate text-right font-mono text-[12px] ${
                      cell.state === 'fora'
                        ? 'text-spec-out'
                        : cell.state === 'limite'
                          ? 'text-spec-edge-fg'
                          : cell.state === 'dentro'
                            ? ''
                            : 'text-fg-3'
                    }`}
                  >
                    {valor === null
                      ? cell.state === 'atrasado'
                        ? 'atraso'
                        : ''
                      : num(valor, Math.max(1, digits(spec.lo)))}
                  </span>
                );
              })}
              <span role="cell" className="flex min-w-0">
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
            </div>
          );
        })}
      </div>
    </Panel>
  );
}
