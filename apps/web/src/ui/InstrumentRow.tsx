import type { ReactNode } from 'react';

import { Sparkline } from './chart/Sparkline';
import { Num, Tag } from './Num';
import { ModeChip, PriorityBadge } from './Panel';
import { PRIORITY_COLOR, type DesignPriority } from './priority';
import { RangeBar } from './RangeBar';

/**
 * Linha de instrumento: a variável, a barra de faixa, o PV e a última hora.
 *
 * É o átomo da tela de Processo. As colunas são fixas para o olho correr a
 * coluna de PV de cima a baixo sem procurar onde o número está. Fora da faixa,
 * a linha inteira ganha um fundo tênue e o PV assume a cor da prioridade — o
 * resto continua cinza.
 *
 * ## Quatro colunas, e por que eram seis
 *
 * A fase 3 juntou o que eram seis colunas — variável, faixa, PV, SP, malha e
 * última hora — nas quatro do layout novo. O que saiu não foi informação, foi
 * repetição:
 *
 * - **o SP** já está na barra, como o triângulo que a legenda do painel
 *   explica. Em número ele aparecia duas vezes na mesma linha, e a coluna de
 *   60 px que ele ocupava era justamente a que faltava ao nome da variável — a
 *   regra do layout novo é "nomes de variável sempre inteiros; quando não
 *   cabem, a coluna sai, não o nome". O valor continua legível no `aria-label`
 *   da barra e no painel de alteração de setpoint, que é onde alguém o usa.
 * - **o modo** virou a terceira linha da primeira coluna, ao lado da TAG. Ele é
 *   uma propriedade da variável ("isto é malha"), não uma medição, e lido junto
 *   com a TAG ele diz o que dizia em 46 px de coluna própria.
 */
export interface InstrumentRowProps {
  readonly name: string;
  readonly tag: string;
  readonly unit: string;
  readonly pv: number | null;
  /** O PV já formatado; a linha não decide casas decimais. */
  readonly pvText: string;
  readonly sp: number | null;
  /** O SP já formatado, para o rótulo acessível da barra. */
  readonly spText: string;
  readonly mode: string | null;
  readonly limits: {
    readonly min: number;
    readonly max: number;
    readonly ll: number | null;
    readonly l: number | null;
    readonly h: number | null;
    readonly hh: number | null;
    readonly target: number | null;
  };
  readonly history: readonly number[];
  /** Prioridade do alarme ativo; `null` quando está dentro. */
  readonly priority: DesignPriority | null;
  /** Índices de ponto de laboratório no minigráfico. */
  readonly marks?: readonly number[];
  /** Selo ao lado da TAG (o "ilustrativo", por exemplo). */
  readonly badge?: ReactNode;
  readonly selected?: boolean;
  readonly onSelect?: () => void;
}

/**
 * Colunas da linha; o cabeçalho da tabela usa as mesmas.
 *
 * Com quatro colunas a tabela deixou de brigar por largura: em 1280 px ela tem
 * 653 px, e as mínimas aqui somam 110 + 120 + 76 + 84 = 390, mais três
 * espaçamentos de 8 px. Sobra para o nome da variável crescer, que é o que o
 * arranjo de seis colunas não tinha.
 *
 * ## A coluna do PV pede o que precisa
 *
 * Ela era 76 px fixos, e 76 px não cabem "43,69 kPa abs": a conferência das
 * capturas achou o número cortado em 93 px pedidos contra 76 — e cortado em
 * silêncio, porque a célula tem `overflow-hidden` e nenhuma reticência. Com
 * `minmax(76px, auto)` ela continua com o mesmo piso e cresce até o maior PV
 * da tabela; quem cede é a coluna do nome da variável — que não corta o nome,
 * e sim o quebra em duas linhas, porque nome de variável sai sempre inteiro.
 */
export const INSTRUMENT_GRID =
  'grid grid-cols-[minmax(130px,1fr)_minmax(120px,1.1fr)_minmax(76px,auto)_minmax(84px,0.7fr)] items-center gap-x-2 largo:grid-cols-[minmax(190px,1fr)_minmax(160px,1.1fr)_minmax(96px,auto)_minmax(120px,0.7fr)] largo:gap-x-4';

export function InstrumentRow({
  name,
  tag,
  unit,
  pv,
  pvText,
  sp,
  spText,
  mode,
  limits,
  history,
  priority,
  marks = [],
  badge,
  selected = false,
  onSelect,
}: InstrumentRowProps) {
  const color = priority ? PRIORITY_COLOR[priority] : 'var(--color-fg)';
  const band = limits.l !== null && limits.h !== null ? { lo: limits.l, hi: limits.h } : null;

  return (
    <div
      role="row"
      aria-selected={selected}
      onClick={onSelect}
      className={`${INSTRUMENT_GRID} min-h-[62px] border-b border-line px-0 ${
        priority ? 'bg-alarm-2/[0.06]' : ''
      } ${selected ? 'outline outline-1 -outline-offset-1 outline-action' : ''} ${
        onSelect ? 'cursor-pointer hover:bg-hover' : ''
      }`}
    >
      <div role="cell" className="min-w-0">
        {/*
          O nome por extenso, em duas linhas quando preciso.
          Com `truncate` ele saía como "Dosagem de polímero de rete…" nos 130 px
          da coluna em 1280 — e a regra do layout novo é nome sempre inteiro. A
          linha tem 62 px de altura mínima e o nome em duas linhas mais a linha
          da TAG ocupam 54, então a tabela não cresce por isso.
        */}
        <div className="text-[13px] leading-tight break-words text-fg" title={name}>
          {name}
        </div>
        <div className="mt-0.5 flex min-w-0 items-center gap-1.5">
          <Tag>{tag}</Tag>
          {mode ? <ModeChip mode={mode} /> : null}
          {priority ? <PriorityBadge priority={priority} /> : null}
          {badge}
        </div>
      </div>
      <div role="cell" className="min-w-0">
        <RangeBar
          min={limits.min}
          max={limits.max}
          ll={limits.ll}
          l={limits.l}
          h={limits.h}
          hh={limits.hh}
          target={limits.target}
          pv={pv}
          sp={sp}
          priority={priority}
          /*
            O rótulo carrega o PV e o SP por extenso.

            A barra é a única coisa na linha que mostra o SP, e ela o mostra como
            um triângulo. Para quem usa leitor de tela — e para um teste que
            cobra que a API devolveu setpoint — o triângulo não existe; o rótulo
            é onde o número fica dito.
          */
          label={`${name}: faixa, PV ${pvText}${sp === null ? '' : `, SP ${spText}`} ${unit}`}
        />
      </div>
      <div role="cell" className="min-w-0 overflow-hidden text-right whitespace-nowrap">
        <Num unit={unit} className="text-[16px]" unitClassName="">
          <span style={{ color }}>{pvText}</span>
        </Num>
      </div>
      <div role="cell" className="min-w-0">
        <Sparkline
          values={history}
          band={band}
          marks={marks}
          lastColor={color}
          className="h-[22px] w-full"
          label={`${name}: última hora`}
        />
      </div>
    </div>
  );
}
