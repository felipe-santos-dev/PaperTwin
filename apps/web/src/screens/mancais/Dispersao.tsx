import { useMemo } from 'react';

import { num } from '../../ui/format';
import { Panel } from '../../ui/Panel';
import { useWidth } from '../../ui/useWidth';
import { TEMP_LIMITS, type BearingRow } from './derive';

/**
 * Vibração × temperatura: quem está quente **e** vibrando ao mesmo tempo.
 *
 * A lista por severidade ordena por vibração, e a coluna de temperatura fica
 * ao lado dela — o que a lista não mostra é a combinação. Um mancal em 2,0 mm/s
 * está no meio da lista, e um mancal em 2,0 mm/s **a 84 °C** é outro assunto:
 * as duas curvas subindo juntas são o padrão de mancal que vai travar, e
 * nenhuma das duas sozinha o denuncia.
 *
 * ## Por que um canto marcado, e não quatro quadrantes
 *
 * Quadrantes dariam quatro caixas com nome, e três delas não querem dizer nada
 * — "frio e parado" é a máquina funcionando. O que a dispersão tem a dizer é um
 * canto só, o de cima à direita, e é esse que ganha fundo e rótulo. O limite de
 * vibração é a fronteira C→D da classe ISO de cada mancal (por isso a linha é
 * desenhada na fronteira do cilindro secador, que é a maioria) e o de
 * temperatura é o de atenção, {@link TEMP_LIMITS}.
 *
 * Clicar num ponto escolhe o mancal, como clicar numa linha da lista.
 */

const H = 300;
const PAD = { top: 14, right: 16, bottom: 30, left: 44 };

export function Dispersao({
  rows,
  selected,
  onSelect,
}: {
  readonly rows: readonly BearingRow[];
  readonly selected: string | null;
  readonly onSelect: (assetTag: string) => void;
}) {
  const [ref, width] = useWidth<HTMLDivElement>(900);

  const pontos = useMemo(
    () =>
      rows.filter(
        (row): row is BearingRow & { rms: number; temperature: number } =>
          row.rms !== null && row.temperature !== null,
      ),
    [rows],
  );

  if (pontos.length === 0) {
    return (
      <Panel help="mancais.dispersao" title="Vibração × temperatura">
        <p className="py-4 text-[12px] text-fg-3">
          Nenhum mancal com vibração e temperatura na mesma leitura.
        </p>
      </Panel>
    );
  }

  const vMax = Math.max(5, ...pontos.map((p) => p.rms)) * 1.08;
  const tMin = Math.min(40, ...pontos.map((p) => p.temperature)) - 2;
  const tMax = Math.max(TEMP_LIMITS.alarm, ...pontos.map((p) => p.temperature)) + 3;

  const plotW = Math.max(120, width - PAD.left - PAD.right);
  const plotH = H - PAD.top - PAD.bottom;
  const x = (v: number) => PAD.left + (v / vMax) * plotW;
  const y = (t: number) => PAD.top + plotH - ((t - tMin) / (tMax - tMin)) * plotH;

  /*
    A fronteira de vibração é a do cilindro secador, que são 36 dos 98 mancais e
    a classe ISO mais comum da máquina. Os poucos mancais de outra classe têm
    fronteira própria, e por isso a cor do ponto vem da zona de cada um — a
    linha é a régua de leitura, a cor é o veredito.
  */
  const vLimite = pontos.find((p) => p.limits)?.limits?.cToD ?? 4.5;
  const tLimite = TEMP_LIMITS.attention;

  return (
    <Panel
      help="mancais.dispersao"
      title="Vibração × temperatura"
      aside="um ponto por mancal · clique para escolher"
    >
      <div ref={ref} className="min-w-0">
        <svg
          role="img"
          aria-label={`Vibração contra temperatura de ${String(pontos.length)} mancais`}
          width={width}
          height={H}
          className="block"
        >
          {/* o canto quente e vibrando */}
          <rect
            x={x(vLimite)}
            y={PAD.top}
            width={Math.max(0, PAD.left + plotW - x(vLimite))}
            height={Math.max(0, y(tLimite) - PAD.top)}
            fill="var(--color-alarm-1)"
            opacity={0.08}
          />
          <line
            x1={x(vLimite)}
            x2={x(vLimite)}
            y1={PAD.top}
            y2={PAD.top + plotH}
            stroke="var(--color-iso-d-line)"
            strokeDasharray="3 3"
          />
          <line
            x1={PAD.left}
            x2={PAD.left + plotW}
            y1={y(tLimite)}
            y2={y(tLimite)}
            stroke="var(--color-alarm-3)"
            strokeDasharray="3 3"
          />
          <text
            x={PAD.left + plotW - 6}
            y={PAD.top + 14}
            textAnchor="end"
            className="fill-[var(--color-alarm-1)] text-[10px]"
          >
            quente e vibrando
          </text>

          {/* eixos */}
          <line
            x1={PAD.left}
            x2={PAD.left + plotW}
            y1={PAD.top + plotH}
            y2={PAD.top + plotH}
            stroke="var(--color-line)"
          />
          <line
            x1={PAD.left}
            x2={PAD.left}
            y1={PAD.top}
            y2={PAD.top + plotH}
            stroke="var(--color-line)"
          />
          {[0, vLimite / 2, vLimite, vMax * 0.95].map((v) => (
            <text
              key={v}
              x={x(v)}
              y={H - 14}
              textAnchor="middle"
              className="fill-[var(--color-fg-3)] font-mono text-[10px]"
            >
              {num(v, 1)}
            </text>
          ))}
          <text
            x={PAD.left + plotW}
            y={H - 2}
            textAnchor="end"
            className="fill-[var(--color-fg-3)] text-[10px]"
          >
            vibração RMS · mm/s
          </text>
          {[tMin + 2, tLimite, TEMP_LIMITS.alarm].map((t) => (
            <text
              key={t}
              x={PAD.left - 6}
              y={y(t) + 3}
              textAnchor="end"
              className="fill-[var(--color-fg-3)] font-mono text-[10px]"
            >
              {num(t, 0)}
            </text>
          ))}
          <text x={2} y={PAD.top - 3} className="fill-[var(--color-fg-3)] text-[10px]">
            °C
          </text>

          {pontos.map((p) => {
            const ativo = p.assetTag === selected;
            const cor =
              p.zone === 'D'
                ? 'var(--color-iso-d-line)'
                : p.zone === 'C'
                  ? 'var(--color-iso-c-line)'
                  : 'var(--color-fg-3)';
            return (
              <circle
                key={p.assetTag}
                cx={x(p.rms)}
                cy={y(p.temperature)}
                r={ativo ? 5 : 3}
                fill={ativo ? 'var(--color-action)' : cor}
                stroke={ativo ? 'var(--color-action)' : 'none'}
                strokeWidth={ativo ? 2 : 0}
                className="cursor-pointer"
                onClick={() => {
                  onSelect(p.assetTag);
                }}
              >
                <title>{`${p.label}: ${num(p.rms, 1)} mm/s · ${num(p.temperature, 0)} °C`}</title>
              </circle>
            );
          })}
        </svg>
      </div>
      <p className="mt-1 text-[11px] text-fg-3">
        linhas tracejadas: fronteira C→D da classe ISO (
        <span className="font-mono">{num(vLimite, 1)}</span> mm/s) e temperatura de atenção (
        <span className="font-mono">{TEMP_LIMITS.attention}</span> °C)
      </p>
    </Panel>
  );
}
