import { useState } from 'react';
import type { Alarm } from '@mp1/shared';

import { hhmm, tagValue } from '../../ui/format';
import { Panel, PriorityBadge } from '../../ui/Panel';
import { PRIORITY_COLOR, type DesignPriority } from '../../ui/priority';
import { tagScale } from '../../ui/tagScale';
import { alarmText } from './derive';
import { ago, textoDe, type HandoverItem, type StandingAlarm } from './Support';

/**
 * Precisa de atenção: os alarmes em pé e as pendências da passagem, numa lista.
 *
 * Eram dois painéis lado a lado, e a separação não resistia à pergunta que
 * alguém faz ao assumir o turno — "o que eu tenho de resolver?". A resposta
 * estava metade num painel e metade no outro, com duas contagens, dois
 * cabeçalhos e duas explicações. Agora é um bloco, com dois grupos dentro: o
 * que a máquina está gritando agora, e o que fica para quem entra.
 *
 * ## A caixinha é só da pendência
 *
 * Alarme não se dá baixa numa interface de leitura: ele sai quando o PV
 * normaliza, e um visto ao lado dele prometeria uma ação que esta tela não tem.
 * A pendência, sim — ela é uma lista de trabalho de quem está no turno, e o
 * visto risca a linha **na tela de quem marcou**, sem mandar nada para a API. O
 * rodapé diz isso com estas palavras.
 *
 * ## Listas longas mostram o começo
 *
 * Só a página rola, então um painel com dezoito linhas empurra a linha do tempo
 * ao lado para fora da primeira tela. Cada grupo mostra as primeiras linhas e um
 * "ver todas ›" que abre o resto no lugar — a regra de layout da casca nova.
 */

/** Quantas linhas cada grupo mostra antes do "ver todas ›". */
const PRIMEIRAS = 5;

export interface AtencaoProps {
  readonly alarms: readonly StandingAlarm[];
  readonly items: readonly HandoverItem[];
  readonly values: ReadonlyMap<string, number>;
  readonly now: number;
  readonly deliverAt: string;
  readonly onOpenTag: (tag: string) => void;
}

export function Atencao({ alarms, items, values, now, deliverAt, onOpenTag }: AtencaoProps) {
  const [done, setDone] = useState<ReadonlySet<string>>(new Set());
  const total = alarms.length + items.length;
  const abertas = items.filter((item) => !done.has(item.id)).length;

  return (
    <Panel
      help="turno.atencao"
      title="Precisa de atenção"
      label="Precisa de atenção"
      context={
        <>
          <span className="font-mono text-fg">{total}</span> {total === 1 ? 'item' : 'itens'} ·
          entrega <span className="font-mono">{deliverAt}</span>
        </>
      }
      bodyClassName="flex min-h-0 flex-col"
    >
      <Grupo titulo="Alarmes ativos" contagem={alarms.length} />
      {alarms.length === 0 ? (
        <p className="border-t border-line py-3 text-[12px] text-fg-2">Nenhum alarme em pé.</p>
      ) : (
        <Lista total={alarms.length} rotulo="alarmes">
          {(quantos) =>
            alarms
              .slice(0, quantos)
              .map(({ alarm, priority }) => (
                <AlarmeLinha
                  key={alarm.id}
                  alarm={alarm}
                  priority={priority}
                  pv={values.get(alarm.tag) ?? alarm.peakValue}
                  now={now}
                  onOpen={onOpenTag}
                />
              ))
          }
        </Lista>
      )}

      <Grupo
        titulo="Passagem de turno"
        contagem={abertas}
        sufixo={abertas === 1 ? 'pendência' : 'pendências'}
      />
      {items.length === 0 ? (
        <p className="border-t border-line py-3 text-[12px] text-fg-2">
          Nada pendente para o próximo turno.
        </p>
      ) : (
        <Lista total={items.length} rotulo="pendências">
          {(quantos) =>
            items.slice(0, quantos).map((item) => {
              const id = `atencao-${item.id}`;
              const riscada = done.has(item.id);
              return (
                <li
                  key={item.id}
                  className="flex min-h-12.5 items-center gap-2.5 border-t border-line py-2"
                >
                  <input
                    id={id}
                    type="checkbox"
                    checked={riscada}
                    onChange={() => {
                      setDone((atual) => {
                        const proximo = new Set(atual);
                        if (proximo.has(item.id)) proximo.delete(item.id);
                        else proximo.add(item.id);
                        return proximo;
                      });
                    }}
                    className="size-4 shrink-0 accent-action"
                  />
                  <label
                    htmlFor={id}
                    className={`flex min-w-0 flex-1 cursor-pointer flex-col gap-0.5 ${riscada ? 'opacity-50' : ''}`}
                  >
                    <span
                      title={textoDe(item.title)}
                      className={`line-clamp-2 text-[13px] ${riscada ? 'line-through' : ''}`}
                    >
                      {item.title}
                    </span>
                    <span title={textoDe(item.detail)} className="truncate text-[11px] text-fg-3">
                      {item.detail}
                    </span>
                  </label>
                  {item.chip}
                </li>
              );
            })
          }
        </Lista>
      )}

      <p className="mt-auto border-t border-line pt-2.5 text-[11px] text-fg-3">
        A caixinha risca a pendência só na tua tela: nada é escrito na API.
      </p>
    </Panel>
  );
}

/** O título de um grupo dentro do painel: maiúsculas pequenas, como o protótipo. */
function Grupo({
  titulo,
  contagem,
  sufixo,
}: {
  readonly titulo: string;
  readonly contagem: number;
  readonly sufixo?: string;
}) {
  return (
    <h3 className="pt-3 pb-1 font-mono text-[10px] tracking-[0.1em] text-fg-3 uppercase first:pt-0">
      {titulo}
      {' · '}
      <span className="text-fg-2">{contagem}</span>
      {sufixo ? ` ${sufixo}` : ''}
    </h3>
  );
}

/**
 * Uma lista que começa cortada, com o "ver todas ›" embaixo.
 *
 * O botão abre no lugar em vez de levar a outra tela: as duas listas já estão
 * nesta página, e mandar alguém para outro lugar para ver a sexta linha de uma
 * lista de oito seria pior do que a rolagem que a regra tirou.
 */
function Lista({
  total,
  rotulo,
  children,
}: {
  readonly total: number;
  readonly rotulo: string;
  readonly children: (quantos: number) => React.ReactNode;
}) {
  const [tudo, setTudo] = useState(false);
  const quantos = tudo ? total : Math.min(PRIMEIRAS, total);

  return (
    <>
      <ul>{children(quantos)}</ul>
      {total > PRIMEIRAS ? (
        <button
          type="button"
          onClick={() => {
            setTudo((valor) => !valor);
          }}
          className="self-start border-t border-line py-1.5 text-[11px] text-action hover:text-action-hover"
        >
          {tudo ? '‹ mostrar menos' : `ver ${rotulo === 'alarmes' ? 'todos' : 'todas'} ›`}{' '}
          <span className="font-mono text-fg-3">
            {tudo
              ? `${String(total)} de ${String(total)}`
              : `${String(PRIMEIRAS)} de ${String(total)}`}
          </span>
        </button>
      ) : null}
    </>
  );
}

function AlarmeLinha({
  alarm,
  priority,
  pv,
  now,
  onOpen,
}: {
  readonly alarm: Alarm;
  readonly priority: DesignPriority;
  readonly pv: number;
  readonly now: number;
  readonly onOpen: (tag: string) => void;
}) {
  const scale = tagScale(alarm.tag);
  const texto = alarmText(alarm);

  return (
    <li>
      <button
        type="button"
        onClick={() => {
          onOpen(alarm.tag);
        }}
        className="grid min-h-12.5 w-full min-w-0 grid-cols-[18px_minmax(0,1fr)_auto] items-center gap-2.5 border-t border-line py-2 text-left hover:bg-hover"
      >
        <PriorityBadge priority={priority} />
        <span className="min-w-0">
          <span className="line-clamp-2 text-[13px]" title={texto}>
            {texto}
          </span>
          <span className="truncate font-mono text-[10px] text-fg-3">
            {alarm.tag} · há {ago(now - Date.parse(alarm.raisedAt))} · desde {hhmm(alarm.raisedAt)}
          </span>
        </span>
        <span className="text-right whitespace-nowrap">
          <span
            className="font-mono text-[13px] font-semibold"
            style={{ color: PRIORITY_COLOR[priority] }}
          >
            {tagValue(pv, scale?.unit ?? '')}
          </span>
          <span className="ml-1 text-[10px] text-fg-2">{scale?.unit ?? ''}</span>
        </span>
      </button>
    </li>
  );
}
