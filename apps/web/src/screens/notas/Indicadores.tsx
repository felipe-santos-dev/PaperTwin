import {
  assetByTag,
  MP1,
  NOTE_ORIGINS,
  NOTE_PRIORITIES,
  NOTE_PRIORITY_LABELS,
  type MaintenanceNote,
  type NoteOrigin,
} from '@mp1/shared';

import { num } from '../../ui/format';
import { Panel } from '../../ui/Panel';
import { bearingShort } from '../turno/Support';

/**
 * Indicadores do mês: três perguntas que a nota de hoje não responde.
 *
 * O quadro mostra o estado agora. Estas três mostram o hábito: de onde as notas
 * vêm, quanto tempo levam para encerrar e em que equipamento elas se repetem.
 * Nenhuma delas se lê num cartão — todas precisam de um mês inteiro de notas.
 *
 * ## A janela é o mês corrido, e não "junho"
 *
 * O protótipo escreve "junho · MP1". Aqui a janela são os 30 dias até a nota
 * mais recente, porque o instantâneo de demonstração não tem mês fechado e um
 * rótulo de mês sobre dados de quatro dias seria mentira. A janela vai escrita
 * no `hint` da seção.
 */

const DAY = 24 * 3_600_000;
const SEMANAS = 4;

const COR_ORIGEM: Readonly<Record<NoteOrigin, string>> = {
  alarme: 'var(--color-alarm-2)',
  ronda: 'var(--color-spec-out)',
  tendência: 'var(--color-action)',
  operação: 'var(--color-fg-3)',
};

export interface IndicadoresProps {
  readonly notes: readonly MaintenanceNote[];
  readonly now: number;
}

/** Quantos dias a janela dos indicadores cobre, para o `hint` da seção. */
export const JANELA_DIAS = SEMANAS * 7;

export function Indicadores({ notes, now }: IndicadoresProps) {
  const desde = now - JANELA_DIAS * DAY;
  const janela = notes.filter((note) => Date.parse(note.createdAt) >= desde);

  if (janela.length === 0) {
    return (
      <Panel help="notas.indicadores" title="Indicadores do mês">
        <p className="py-4 text-[12px] text-fg-3">
          Nenhuma nota nos últimos {JANELA_DIAS} dias. O instantâneo de demonstração guarda alguns
          dias de operação; com a API ligada a janela enche.
        </p>
      </Panel>
    );
  }

  return (
    <div className="grid gap-4 largo:grid-cols-3">
      <PorSemana notes={janela} now={now} />
      <AteEncerrar notes={janela} />
      <PorEquipamento notes={janela} />
    </div>
  );
}

/**
 * Notas abertas por semana, empilhadas por origem.
 *
 * Empilhadas, e não lado a lado: a pergunta é "quantas notas por semana", e a
 * origem é o detalhe de dentro dessa resposta. Quatro barras lado a lado por
 * semana dariam dezesseis barrinhas e nenhum total legível.
 */
function PorSemana({
  notes,
  now,
}: {
  readonly notes: readonly MaintenanceNote[];
  readonly now: number;
}) {
  const semanas = Array.from({ length: SEMANAS }, (_, i) => {
    const fim = now - (SEMANAS - 1 - i) * 7 * DAY;
    const inicio = fim - 7 * DAY;
    const dentro = notes.filter((note) => {
      const t = Date.parse(note.createdAt);
      return t >= inicio && t < fim;
    });
    return {
      rotulo: i === SEMANAS - 1 ? 'esta' : `−${String(SEMANAS - 1 - i)}`,
      total: dentro.length,
      porOrigem: NOTE_ORIGINS.map((origem) => ({
        origem,
        quantas: dentro.filter((note) => note.origin === origem).length,
      })),
    };
  });
  const maior = Math.max(1, ...semanas.map((s) => s.total));

  return (
    <Panel help="notas.indicadores" title="Notas abertas por semana" aside="por origem">
      <ul className="flex h-[180px] items-end gap-3">
        {semanas.map((semana) => (
          <li key={semana.rotulo} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
            <span className="font-mono text-[12px] text-fg">{semana.total}</span>
            <span
              className="flex w-full max-w-14 flex-col-reverse"
              style={{ height: `${((semana.total / maior) * 120).toFixed(1)}px` }}
              title={semana.porOrigem
                .filter((p) => p.quantas > 0)
                .map((p) => `${p.origem}: ${String(p.quantas)}`)
                .join(' · ')}
            >
              {semana.porOrigem.map((parte) =>
                parte.quantas === 0 ? null : (
                  <span
                    key={parte.origem}
                    style={{
                      background: COR_ORIGEM[parte.origem],
                      height: `${((parte.quantas / Math.max(1, semana.total)) * 100).toFixed(1)}%`,
                    }}
                  />
                ),
              )}
            </span>
            <span className="text-[10px] text-fg-3">{semana.rotulo}</span>
          </li>
        ))}
      </ul>
      <ul className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-2 text-[11px] text-fg-2">
        {NOTE_ORIGINS.map((origem) => (
          <li key={origem} className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2 w-3"
              style={{ background: COR_ORIGEM[origem] }}
            />
            {origem}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/**
 * Tempo até encerrar, por prioridade, em mediana de dias.
 *
 * Mediana, e não média: uma nota P4 esquecida seis meses na fila puxa a média
 * da prioridade inteira e some com a informação. A barra só aparece onde houve
 * nota encerrada na janela — prioridade sem nota encerrada diz "nenhuma
 * encerrada", que é diferente de "zero dia".
 */
function AteEncerrar({ notes }: { readonly notes: readonly MaintenanceNote[] }) {
  const linhas = NOTE_PRIORITIES.map((prioridade) => {
    const dias = notes
      .filter(
        (note): note is MaintenanceNote & { closedAt: string } =>
          note.priority === prioridade && note.closedAt !== null,
      )
      .map((note) => (Date.parse(note.closedAt) - Date.parse(note.createdAt)) / DAY)
      .sort((a, b) => a - b);
    return { prioridade, mediana: mediana(dias), quantas: dias.length };
  });
  const maior = Math.max(1, ...linhas.map((l) => l.mediana ?? 0));

  return (
    <Panel help="notas.indicadores" title="Tempo até encerrar" aside="dias, mediana">
      <ul className="flex flex-col gap-3 py-1">
        {linhas.map((linha) => (
          <li
            key={linha.prioridade}
            className="grid grid-cols-[88px_minmax(0,1fr)_72px] items-center gap-2"
          >
            <span className="text-[11px] text-fg-2" title={NOTE_PRIORITY_LABELS[linha.prioridade]}>
              P{linha.prioridade}
            </span>
            <span className="h-3 bg-band">
              {linha.mediana === null ? null : (
                <span
                  className="block h-3 bg-fg-2"
                  style={{ width: `${((linha.mediana / maior) * 100).toFixed(1)}%` }}
                />
              )}
            </span>
            <span className="text-right font-mono text-[12px] text-fg">
              {linha.mediana === null ? (
                <span className="text-[10px] text-fg-3">nenhuma</span>
              ) : (
                `${num(linha.mediana, 1)} d`
              )}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2 border-t border-line pt-2 text-[11px] text-fg-3">
        só as notas encerradas na janela entram na conta
      </p>
    </Panel>
  );
}

function mediana(ordenados: readonly number[]): number | null {
  if (ordenados.length === 0) return null;
  const meio = Math.floor(ordenados.length / 2);
  return ordenados.length % 2 === 1
    ? (ordenados[meio] ?? null)
    : ((ordenados[meio - 1] ?? 0) + (ordenados[meio] ?? 0)) / 2;
}

/** Os equipamentos que mais aparecem — o mesmo mancal voltando é o sinal. */
function PorEquipamento({ notes }: { readonly notes: readonly MaintenanceNote[] }) {
  const contagem = new Map<string, { total: number; abertas: number }>();
  for (const note of notes) {
    const atual = contagem.get(note.assetTag) ?? { total: 0, abertas: 0 };
    contagem.set(note.assetTag, {
      total: atual.total + 1,
      abertas: atual.abertas + (note.status === 'encerrada' ? 0 : 1),
    });
  }
  const linhas = [...contagem.entries()]
    .map(([assetTag, conta]) => ({ assetTag, ...conta }))
    .sort((a, b) => b.total - a.total || b.abertas - a.abertas)
    .slice(0, 6);
  const maior = Math.max(1, ...linhas.map((l) => l.total));

  return (
    <Panel help="notas.indicadores" title="Equipamentos com mais notas">
      <ul className="flex flex-col">
        {linhas.map((linha) => (
          <li
            key={linha.assetTag}
            className="grid grid-cols-[minmax(0,1fr)_72px_40px] items-center gap-2 border-b border-line py-2 last:border-b-0"
          >
            <span className="min-w-0">
              <span className="block text-[12px] leading-tight break-words">
                {assetByTag(MP1, linha.assetTag)?.label ?? linha.assetTag}
              </span>
              <span className="font-mono text-[10px] text-fg-3">
                {bearingShort(linha.assetTag)}
              </span>
            </span>
            <span className="h-2 bg-band">
              <span
                className="block h-2 bg-fg-2"
                style={{ width: `${((linha.total / maior) * 100).toFixed(1)}%` }}
              />
            </span>
            <span className="text-right">
              <span className="font-mono text-[13px]">{linha.total}</span>
              {linha.abertas > 0 ? (
                <span className="ml-1 text-[10px] text-alarm-3" title="ainda abertas">
                  {linha.abertas}↑
                </span>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
