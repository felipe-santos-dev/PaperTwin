import type { ReelHold } from '../../api/fixtures';
import type { ReelView } from '../../api/process';
import { num } from '../../ui/format';
import { Panel } from '../../ui/Panel';

/**
 * Destino das bobinas do dia: onde a produção fechada parou.
 *
 * A lista de cima mostra bobina por bobina; aqui o dia inteiro em quatro
 * números. É a leitura que responde "como foi o dia" sem contar pastilhas numa
 * tabela de 24 linhas.
 *
 * ## A retenção vem na frente do destino da API
 *
 * Uma bobina retida pelo laboratório ainda **tem** destino na API (`aprovada`,
 * em geral), porque a retenção é do cenário fixo e a API não a conhece. Contar
 * as duas coisas daria 25 bobinas em 24: o destino de cada bobina é um só, e o
 * que vale é o mais restritivo — se o laboratório a reteve, ela está retida,
 * não aprovada.
 */

/** Os destinos, na ordem do mais livre para o mais preso. */
const DESTINOS = [
  { id: 'aprovada', label: 'aprovada', color: 'var(--color-band)' },
  { id: 'rebaixada', label: 'rebaixada', color: 'var(--color-spec-edge-line)' },
  { id: 'avaliação', label: 'em avaliação', color: 'var(--color-alarm-2)' },
  { id: 'retida', label: 'retida', color: 'var(--color-spec-out)' },
  { id: 'segregada', label: 'segregada', color: 'var(--color-spec-out)' },
  { id: '—', label: 'sem destino', color: 'var(--color-line-strong)' },
] as const;

export function Destino({
  reels,
  holds,
}: {
  /** As bobinas **fechadas** do período: a em formação não tem destino. */
  readonly reels: readonly ReelView[];
  readonly holds: readonly ReelHold[];
}) {
  const holdOf = new Map(holds.map((hold) => [hold.reelNumber, hold]));
  const destinoDe = (reel: ReelView): string =>
    holdOf.get(reel.number)?.status ?? reel.disposition ?? '—';

  const total = reels.length;
  const linhas = DESTINOS.map((destino) => ({
    ...destino,
    quantas: reels.filter((reel) => destinoDe(reel) === destino.id).length,
  })).filter((linha) => linha.quantas > 0);

  /** O motivo mais repetido entre as bobinas que não foram aprovadas. */
  const motivos = new Map<string, number>();
  for (const reel of reels) {
    const hold = holdOf.get(reel.number);
    const motivo = hold?.reason ?? reel.dispositionReason;
    if (!motivo || destinoDe(reel) === 'aprovada') continue;
    motivos.set(motivo, (motivos.get(motivo) ?? 0) + 1);
  }
  const maisComum = [...motivos.entries()].sort((a, b) => b[1] - a[1])[0] ?? null;

  return (
    <Panel
      help="bobinas.destino"
      title="Destino das bobinas do dia"
      label="Destino das bobinas do dia"
      context={
        <>
          <span className="font-mono text-fg">{total}</span> fechadas
        </>
      }
    >
      {total === 0 ? (
        <p className="text-[12px] text-fg-2">Nenhuma bobina fechada no período.</p>
      ) : (
        <>
          <div
            role="img"
            aria-label={linhas
              .map((linha) => `${linha.label}: ${String(linha.quantas)}`)
              .join('; ')}
            className="mb-4 flex h-5.5 w-full overflow-hidden"
          >
            {linhas.map((linha) => (
              <span
                key={linha.id}
                title={`${linha.label}: ${String(linha.quantas)} de ${String(total)}`}
                style={{ flexGrow: linha.quantas, background: linha.color }}
              />
            ))}
          </div>
          <ul>
            {linhas.map((linha) => (
              <li
                key={linha.id}
                className="flex items-center justify-between border-b border-line py-1.5 text-[13px]"
              >
                <span className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="size-2 shrink-0"
                    style={{ background: linha.color }}
                  />
                  {linha.label}
                </span>
                <span className="font-mono text-[13px]">
                  {linha.quantas}{' '}
                  <span className="text-[11px] text-fg-3">
                    · {num((linha.quantas / total) * 100, 0)} %
                  </span>
                </span>
              </li>
            ))}
          </ul>
          {maisComum ? (
            <p className="mt-3 text-[12px] text-fg-3">
              Motivo mais comum hoje: {maisComum[0]} (
              <span className="font-mono">{maisComum[1]}</span>{' '}
              {maisComum[1] === 1 ? 'bobina' : 'bobinas'}).
            </p>
          ) : null}
        </>
      )}
    </Panel>
  );
}
