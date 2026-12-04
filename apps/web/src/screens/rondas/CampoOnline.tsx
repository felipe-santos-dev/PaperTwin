import { assetByTag, MP1, type Round } from '@mp1/shared';

import { num, signedNum } from '../../ui/format';
import { Panel } from '../../ui/Panel';
import { EXPECTED_OFFSET_C, TEMP_TOLERANCE_C, deltaOf, divergent } from './derive';

/**
 * Campo × online por ponto: um haltere por mancal.
 *
 * Cada ponto da ronda tem duas temperaturas — a que o inspetor mediu com o
 * termômetro na carcaça e a que o instrumento online lê. As duas nunca batem, e
 * não deveriam: a carcaça é mais fria que o ponto onde o sensor está, e a
 * diferença esperada é {@link EXPECTED_OFFSET_C} ± {@link TEMP_TOLERANCE_C} °C.
 * O que interessa é quando elas **deixam** de bater desse jeito.
 *
 * ## Por que haltere, e não duas barras
 *
 * Duas barras lado a lado mostram dois valores e deixam a diferença por conta
 * de quem olha — que é exatamente o número que importa aqui. No haltere a
 * diferença é o traço entre as duas bolinhas: ela tem comprimento, e um traço
 * mais longo que os vizinhos salta sem precisar de conta. A faixa cinza ao
 * fundo é o comprimento esperado, ancorado na leitura de campo, então um traço
 * que sai da faixa é um ponto divergente — e é o mesmo critério que o cartão do
 * ponto usa para dizer "achado".
 *
 * Pontos sem TAG online (mancais de prensa, Speed Sizer, calandra e Pope, que
 * não têm instrumento no catálogo) aparecem com a bolinha de campo sozinha e a
 * razão escrita, em vez de sumirem da seção.
 */

const ROW = 28;
const PAD = { top: 10, right: 16, bottom: 26, left: 150 };

export function CampoOnline({ round }: { readonly round: Round }) {
  const pontos = round.points;
  const temperaturas = pontos.flatMap((p) =>
    [p.fieldTempC, p.onlineValue].filter((v): v is number => v !== null),
  );

  if (temperaturas.length === 0) {
    return (
      <Panel help="rondas.campo-online" title="Campo × online">
        <p className="py-4 text-[12px] text-fg-3">Esta ronda não registrou temperatura.</p>
      </Panel>
    );
  }

  const lo = Math.min(...temperaturas) - 4;
  const hi = Math.max(...temperaturas) + 4;
  const H = PAD.top + pontos.length * ROW + PAD.bottom;
  const W = 900;
  const plotW = W - PAD.left - PAD.right;
  const x = (t: number) => PAD.left + ((t - lo) / (hi - lo)) * plotW;

  const marcas: number[] = [];
  for (let t = Math.ceil(lo / 10) * 10; t <= hi; t += 10) marcas.push(t);

  return (
    <Panel
      help="rondas.campo-online"
      title="Campo × online"
      aside={`diferença esperada ${String(EXPECTED_OFFSET_C)} ±${String(TEMP_TOLERANCE_C)} °C`}
    >
      <svg
        role="img"
        aria-label={`Temperatura de campo contra a online nos ${String(pontos.length)} pontos da ronda`}
        viewBox={`0 0 ${String(W)} ${String(H)}`}
        className="block h-auto w-full"
      >
        {marcas.map((t) => (
          <g key={t}>
            <line
              x1={x(t)}
              x2={x(t)}
              y1={PAD.top}
              y2={PAD.top + pontos.length * ROW}
              stroke="var(--color-line)"
            />
            <text
              x={x(t)}
              y={H - 10}
              textAnchor="middle"
              className="fill-[var(--color-fg-3)] font-mono text-[10px]"
            >
              {num(t, 0)}
            </text>
          </g>
        ))}
        <text
          x={W - PAD.right}
          y={H - 10}
          textAnchor="end"
          className="fill-[var(--color-fg-3)] text-[10px]"
        >
          °C
        </text>

        {pontos.map((p, index) => {
          const y = PAD.top + index * ROW + ROW / 2;
          const campo = p.fieldTempC;
          const online = p.onlineValue;
          const delta = deltaOf(p);
          const fora = divergent(delta);
          const nome = assetByTag(MP1, p.assetTag)?.label ?? p.assetTag;
          return (
            <g key={p.assetTag}>
              <text
                x={PAD.left - 8}
                y={y + 3}
                textAnchor="end"
                className="fill-[var(--color-fg-2)] text-[11px]"
              >
                {nome.replace(/^Mancal /, '')}
              </text>
              {/* a faixa da diferença esperada, ancorada na leitura de campo */}
              {campo !== null ? (
                <rect
                  x={x(campo + EXPECTED_OFFSET_C - TEMP_TOLERANCE_C)}
                  y={y - 6}
                  width={Math.max(
                    1,
                    x(campo + EXPECTED_OFFSET_C + TEMP_TOLERANCE_C) -
                      x(campo + EXPECTED_OFFSET_C - TEMP_TOLERANCE_C),
                  )}
                  height={12}
                  fill="var(--color-track)"
                />
              ) : null}
              {campo !== null && online !== null ? (
                <line
                  x1={x(campo)}
                  x2={x(online)}
                  y1={y}
                  y2={y}
                  stroke={fora ? 'var(--color-spec-out)' : 'var(--color-fg-3)'}
                  strokeWidth={2}
                />
              ) : null}
              {campo !== null ? (
                <circle cx={x(campo)} cy={y} r={4} fill="var(--color-fg)">
                  <title>{`${nome}: campo ${num(campo, 1)} °C`}</title>
                </circle>
              ) : null}
              {online === null ? (
                <text
                  x={campo === null ? PAD.left : x(campo) + 10}
                  y={y + 3}
                  className="fill-[var(--color-fg-3)] text-[10px]"
                >
                  sem sensor online
                </text>
              ) : (
                <>
                  <circle
                    cx={x(online)}
                    cy={y}
                    r={4}
                    fill={fora ? 'var(--color-spec-out)' : 'var(--color-fg-2)'}
                  >
                    <title>{`${nome}: online ${num(online, 1)} °C`}</title>
                  </circle>
                  <text
                    x={x(Math.max(campo ?? online, online)) + 10}
                    y={y + 3}
                    className={`font-mono text-[10px] ${fora ? 'fill-[var(--color-spec-out)]' : 'fill-[var(--color-fg-3)]'}`}
                  >
                    Δ {signedNum(delta, 1)}
                  </text>
                </>
              )}
            </g>
          );
        })}
      </svg>
      <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-fg-3">
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2 rounded-full bg-fg" /> campo
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2 rounded-full bg-fg-2" /> online
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="h-3 w-4 bg-track" /> diferença esperada
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="h-0.5 w-4 bg-spec-out" /> fora do esperado
        </span>
      </p>
    </Panel>
  );
}
