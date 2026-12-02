import { useState } from 'react';
import type { SetpointChange } from '@mp1/shared';

import { hhmm, tagValue } from '../../ui/format';
import { Panel } from '../../ui/Panel';
import { tagScale } from '../../ui/tagScale';

/**
 * Setpoints alterados no turno: o registro auditado, em seis colunas.
 *
 * Era a segunda metade do painel de escrita, debaixo do formulário, com o
 * título "Histórico da seção" em 11 px. Como seção da página ele ganha o que a
 * natureza dele pede — largura para o motivo por extenso, que é a coluna que
 * justifica o registro existir. Escrever e auditar são duas coisas: uma é um
 * formulário, a outra é uma lista que alguém lê de cima a baixo.
 *
 * As seis colunas são as do protótipo: hora, malha, de, para, quem e motivo. A
 * categoria que o formulário obriga entra no começo do motivo (`Equipamento:
 * …`), porque a API não tem campo para ela — ver `SetpointPanel`.
 */

/** Quantas linhas a lista mostra antes do "ver todas ›". */
const PRIMEIRAS = 8;

export function Setpoints({
  changes,
  onSelectTag,
}: {
  readonly changes: readonly SetpointChange[];
  /** Abre a malha alterada na tabela e na tendência. */
  readonly onSelectTag: (tag: string) => void;
}) {
  const [tudo, setTudo] = useState(false);
  const mostradas = tudo ? changes : changes.slice(0, PRIMEIRAS);

  return (
    <Panel
      help="processo.setpoints-turno"
      title="Registro de alterações"
      label="Setpoints alterados no turno"
      context="motivo obrigatório · quem e quando ficam gravados"
    >
      {changes.length === 0 ? (
        <p className="text-[12px] text-fg-2">
          Nenhuma alteração de setpoint registrada nesta seção.
        </p>
      ) : (
        <div role="table" aria-label="Setpoints alterados" className="min-w-0">
          <div
            role="row"
            className="grid grid-cols-[66px_minmax(0,200px)_80px_80px_minmax(0,110px)_minmax(0,1fr)] gap-x-3 border-b border-line pb-1.5 text-[11px] text-fg-3"
          >
            <span role="columnheader">Hora</span>
            <span role="columnheader">Malha</span>
            <span role="columnheader" className="text-right">
              De
            </span>
            <span role="columnheader" className="text-right">
              Para
            </span>
            <span role="columnheader">Quem</span>
            <span role="columnheader">Motivo</span>
          </div>
          {mostradas.map((change) => {
            const nome = tagScale(change.tag)?.name ?? change.tag;
            return (
              <div
                key={change.id}
                role="row"
                className="grid grid-cols-[66px_minmax(0,200px)_80px_80px_minmax(0,110px)_minmax(0,1fr)] items-center gap-x-3 border-b border-line py-2"
              >
                <span role="cell" className="font-mono text-[12px] text-fg-2">
                  {when(change.changedAt)}
                </span>
                <span role="cell" className="min-w-0">
                  <button
                    type="button"
                    title={`${nome} · abrir na tabela e na tendência`}
                    onClick={() => {
                      onSelectTag(change.tag);
                    }}
                    className="flex min-w-0 flex-col text-left hover:text-action-hover"
                  >
                    <span className="truncate text-[13px]">{nome}</span>
                    <span className="font-mono text-[10px] text-fg-3">{change.tag}</span>
                  </button>
                </span>
                <span role="cell" className="text-right font-mono text-[13px] text-fg-2">
                  {tagValue(change.previousValue, change.unit)}
                </span>
                <span role="cell" className="text-right font-mono text-[13px]">
                  {tagValue(change.newValue, change.unit)}
                  <span className="ml-1 text-[10px] text-fg-3">{change.unit}</span>
                </span>
                <span role="cell" className="truncate text-[12px] text-fg-2">
                  {change.changedBy}
                </span>
                <span role="cell" className="truncate text-[12px] text-fg-2" title={change.reason}>
                  {change.reason}
                </span>
              </div>
            );
          })}
          {changes.length > PRIMEIRAS ? (
            <button
              type="button"
              onClick={() => {
                setTudo((valor) => !valor);
              }}
              className="mt-2 text-[12px] text-action hover:text-action-hover"
            >
              {tudo ? '‹ mostrar as primeiras' : 'ver todas ›'}{' '}
              <span className="font-mono text-fg-3">
                {tudo
                  ? `${String(changes.length)} de ${String(changes.length)}`
                  : `${String(PRIMEIRAS)} de ${String(changes.length)}`}
              </span>
            </button>
          ) : null}
        </div>
      )}
    </Panel>
  );
}

/** Hora se for de hoje, dia e hora se for de antes. */
function when(iso: string): string {
  const date = new Date(iso);
  if (date.toDateString() === new Date().toDateString()) return hhmm(iso);
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')} ${hhmm(iso)}`;
}
