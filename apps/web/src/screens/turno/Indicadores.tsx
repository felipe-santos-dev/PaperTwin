import type { ReactNode } from 'react';

import { fraction } from '../../ui/chart/scale';
import { int, num, signedInt } from '../../ui/format';
import { Panel } from '../../ui/Panel';
import {
  EFFICIENCY_BAND,
  SCRAP_TARGET_PCT,
  timeEfficiencyPct,
  type Production,
  type ReelTally,
  type Scrap,
} from './derive';

/**
 * Os quatro indicadores do turno, numa faixa só.
 *
 * Eram quatro placares empilhados num painel de um terço de largura — cada um
 * com rótulo, valor, nota, barra e três rótulos de escala, numa coluna de
 * 347 px. A faixa é a regra do layout novo ("os números vão em faixa, não em
 * caixas soltas"), e ela resolve o aperto de uma vez: cada indicador ganha um
 * quarto de 1.920 px em vez de um terço de 1.280, e os quatro ficam na mesma
 * linha de leitura, que é como alguém os compara.
 *
 * ## O que a faixa perdeu, e por que não faz falta
 *
 * Os rótulos de escala debaixo da barra ("0 · ritmo 324 · meta 360") saíram. A
 * posição continua marcada na barra, e o número que eles carregavam está na
 * nota à direita do valor — "+9 t vs. ritmo" diz o que "ritmo 324" dizia, sem
 * gastar uma terceira linha. O `title` de cada indicador continua com a conta
 * inteira, que é o que alguém abre quando desconfia do número.
 */

const pct = (value: number): string => `${(value * 100).toFixed(2)}%`;

export interface IndicadoresProps {
  readonly prod: Production;
  readonly breaks: number;
  readonly breakMinutes: number;
  readonly scrap: Scrap;
  readonly elapsedMin: number;
  readonly reels: ReelTally;
}

export function Indicadores({
  prod,
  breaks,
  breakMinutes,
  scrap,
  elapsedMin,
  reels,
}: IndicadoresProps) {
  const goal = Math.max(prod.goalT, 1);
  const delta = prod.nowT - prod.paceT;
  const efficiencyPct = timeEfficiencyPct(elapsedMin, breakMinutes);
  const gapMin = prod.gapMs / 60_000;
  const scrapMax = 8;
  const effLo = 85;
  const restritas = reels.held + reels.downgraded + reels.segregated;

  return (
    <Panel
      help="turno.placar"
      title="Indicadores do turno"
      label="Indicadores do turno"
      context="produção, tempo, refugo e bobinas até agora"
      aside={
        gapMin >= 1 ? (
          <span
            className="truncate"
            title={
              'A simulação retoma no máximo 4 h, então o início do turno pode não ter ' +
              'arquivo. A produção acumulada conta do primeiro instante arquivado, e o ' +
              'ritmo da meta cobra o mesmo tempo.'
            }
          >
            sem arquivo nos primeiros <span className="font-mono">{int(gapMin)}</span> min
          </span>
        ) : null
      }
      bodyClassName="grid grid-cols-4 divide-x divide-line"
    >
      <Kpi
        label="Produção"
        title={`Meta do turno: ${int(prod.goalT)} t (alvo de XI-0001 × 8 h). Ritmo da meta agora: ${int(prod.paceT)} t. Acumulado = integral de XI-0001 desde ${gapMin >= 1 ? 'o primeiro instante arquivado' : 'o início do turno'}.`}
        value={int(prod.nowT)}
        unit="t"
        note={
          <>
            <span className="font-mono">{signedInt(delta)} t</span> vs. ritmo
          </>
        }
        noteOut={delta < 0}
      >
        <Fill at={fraction(prod.nowT, 0, goal)} />
        {prod.projectedT > prod.nowT ? (
          <span
            className="absolute inset-y-0 border border-l-0 border-dashed border-tick"
            style={{
              left: pct(fraction(prod.nowT, 0, goal)),
              width: pct(fraction(prod.projectedT, 0, goal) - fraction(prod.nowT, 0, goal)),
            }}
          />
        ) : null}
        <Mark at={fraction(prod.paceT, 0, goal)} title={`ritmo da meta ${int(prod.paceT)} t`} />
      </Kpi>

      <Kpi
        label="Eficiência de tempo"
        title={`Eficiência de tempo = (tempo decorrido − tempo de folha quebrada) / tempo decorrido. Decorrido ${int(elapsedMin)} min, quebrado ${int(breakMinutes)} min. Faixa de referência ${String(EFFICIENCY_BAND[0])}–${String(EFFICIENCY_BAND[1])} % (meta do desenho).`}
        value={num(efficiencyPct, 1)}
        unit="%"
        note={
          <>
            {breaks === 1 ? '1 quebra' : `${String(breaks)} quebras`} ·{' '}
            <span className="font-mono">{int(breakMinutes)}</span> min
          </>
        }
        noteOut={efficiencyPct < EFFICIENCY_BAND[0]}
      >
        <Band
          from={fraction(EFFICIENCY_BAND[0], effLo, 100)}
          to={fraction(EFFICIENCY_BAND[1], effLo, 100)}
        />
        <Fill at={fraction(efficiencyPct, effLo, 100)} />
        <Mark
          at={fraction(efficiencyPct, effLo, 100)}
          title={`${num(efficiencyPct, 1)} % na escala de ${String(effLo)} a 100 %`}
        />
      </Kpi>

      <Kpi
        label="Refugo"
        title={`Refugo = (bobinas segregadas + papel ao pulper nas quebras) / produção bruta. Segregadas ${num(scrap.segregatedT, 1)} t; quebras ${num(scrap.breakT, 1)} t (duração × XI-0001 antes da quebra); bruta ${num(scrap.grossT, 1)} t. Meta ≤ ${num(SCRAP_TARGET_PCT, 1)} %.`}
        value={num(scrap.pct, 1)}
        unit="%"
        note={
          <>
            meta ≤ <span className="font-mono">{num(SCRAP_TARGET_PCT, 1)}</span> %
          </>
        }
        noteOut={scrap.pct > SCRAP_TARGET_PCT}
      >
        <Fill at={fraction(scrap.pct, 0, scrapMax)} out={scrap.pct > SCRAP_TARGET_PCT} />
        <Mark
          at={fraction(SCRAP_TARGET_PCT, 0, scrapMax)}
          title={`meta ${num(SCRAP_TARGET_PCT, 1)} %`}
        />
      </Kpi>

      <Kpi
        label="Bobinas"
        title={`Bobinas fechadas no turno: ${String(reels.closed)}. Retidas ${String(reels.held)} (dado ilustrativo do cenário), rebaixadas ${String(reels.downgraded)}, segregadas ${String(reels.segregated)}. A barra é a fração com alguma restrição.`}
        value={int(reels.closed)}
        unit={reels.closed === 1 ? 'bobina' : 'bobinas'}
        note={
          restritas === 0 ? (
            'todas aprovadas'
          ) : (
            <>
              {reels.held > 0 ? (
                <span className="text-spec-out">
                  <span className="font-mono">{reels.held}</span> retida
                  {reels.held > 1 ? 's' : ''}
                </span>
              ) : null}
              {reels.held > 0 && reels.downgraded + reels.segregated > 0 ? ' · ' : null}
              {reels.downgraded + reels.segregated > 0 ? (
                <>
                  <span className="font-mono">{reels.downgraded + reels.segregated}</span>{' '}
                  rebaixadas
                </>
              ) : null}
            </>
          )
        }
        noteOut={false}
      >
        <Fill at={fraction(restritas, 0, Math.max(1, reels.closed))} out={restritas > 0} />
      </Kpi>
    </Panel>
  );
}

/**
 * Um indicador da faixa: rótulo, número grande, nota e a barra embaixo.
 *
 * O filete que separa um do outro é a divisa do `divide-x` da faixa, e não um
 * espaçamento: quatro números em quatro colunas sem divisa viram uma frase, e
 * alguém lê "189 t 100 %" como se fosse uma coisa só.
 */
function Kpi({
  label,
  title,
  value,
  unit,
  note,
  noteOut,
  children,
}: {
  readonly label: string;
  readonly title: string;
  readonly value: string;
  readonly unit: string;
  readonly note: ReactNode;
  readonly noteOut: boolean;
  readonly children: ReactNode;
}) {
  return (
    <div title={title} className="min-w-0 px-4 first:pl-0 last:pr-0">
      <div className="truncate text-[12px] text-fg-3">{label}</div>
      <div className="mt-0.5 flex min-w-0 items-baseline gap-2">
        <span className="shrink-0 font-mono text-[26px] leading-tight font-semibold tracking-[-0.5px]">
          {value}
        </span>
        <span className="shrink-0 text-[12px] text-fg-2">{unit}</span>
        <span
          className={`min-w-0 truncate text-[12px] ${noteOut ? 'text-alarm-2' : 'text-fg-2'}`}
          /*
            A nota cede, e o número não.
            Num quarto de 1.280 px sobram ~290 px, e "+9 t vs. ritmo" com o
            número em 26 px disputa a linha. O que o olho procura aqui é o
            número; a nota tem reticências e o `title` do indicador guarda a
            conta inteira.
          */
        >
          {note}
        </span>
      </div>
      <div className="relative mt-2 h-1 bg-[#1c232d]">{children}</div>
    </div>
  );
}

/** A parte preenchida da barra, da esquerda até `at`. */
function Fill({ at, out = false }: { readonly at: number; readonly out?: boolean }) {
  return (
    <span
      className={`absolute inset-y-0 left-0 ${out ? 'bg-spec-out' : 'bg-fg-2'}`}
      style={{ width: pct(at) }}
    />
  );
}

/** A banda de referência ao fundo da barra. */
function Band({ from, to }: { readonly from: number; readonly to: number }) {
  return (
    <span
      className="absolute inset-y-0 bg-band"
      style={{ left: pct(from), width: pct(Math.max(0, to - from)) }}
    />
  );
}

/** O traço vertical de uma marca: o ritmo da meta, a meta de refugo, o valor. */
function Mark({ at, title }: { readonly at: number; readonly title: string }) {
  return (
    <span
      title={title}
      className="absolute -top-1 -ml-px h-3 w-0.5 bg-fg"
      style={{ left: pct(at) }}
    />
  );
}
