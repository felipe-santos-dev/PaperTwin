import { describe, expect, it } from 'vitest';
import type { TagTrend } from '../../api/process';
import { linear } from './scale';
import { naJanela, seriesOf, valueAt, type Point } from './series';

/**
 * A série nunca sai da janela que o gráfico desenha.
 *
 * Este é o teste do defeito que apareceu com a API no ar e muito histórico: a
 * resposta traz `before`, a última amostra **antes** do começo da janela, e o
 * instante dela é o do arquivo — podia ser horas antes. Quem desenha mapeia
 * tempo em x com o domínio da janela, então aquele ponto dava x negativo e a
 * linha saía por cima da coluna dos nomes das variáveis.
 *
 * O recorte mora em `seriesOf`, e é aqui que ele é cobrado: nenhum ponto fora
 * da janela, e a linha ainda começando colada na borda esquerda — trocar uma
 * linha que sai do gráfico por uma que começa no meio dele não seria conserto.
 */

const T0 = Date.UTC(2026, 5, 15, 12, 0, 0);
const HORA = 3_600_000;

/** Uma tendência de uma hora, com uma coluna de uma amostra por minuto. */
function trend(extra: Partial<TagTrend> = {}): TagTrend {
  const buckets = [0, 1, 2].map((i) => ({
    bucketStart: new Date(T0 + i * 60_000).toISOString(),
    samples: 1,
    min: 10 + i,
    max: 10 + i,
    first: 10 + i,
    last: 10 + i,
  }));

  return {
    tag: 'FIC-105',
    unit: 'L/min',
    from: new Date(T0).toISOString(),
    to: new Date(T0 + HORA).toISOString(),
    bucketS: 60,
    buckets,
    before: null,
    after: null,
    timeWeightedAverage: null,
    limits: null,
    target: null,
    ...extra,
  };
}

/** A amostra de antes da janela, no formato do historiador. */
function before(msAntes: number, v: number) {
  return { t: T0 - msAntes, v, pointId: 1, reason: 'porta' as const };
}

describe('seriesOf', () => {
  it('não devolve ponto antes do começo da janela, mesmo com `before` distante', () => {
    const points = seriesOf(trend({ before: before(6 * HORA, 7) }), T0 + HORA);

    expect(points.length).toBeGreaterThan(0);
    for (const p of points) expect(p.t).toBeGreaterThanOrEqual(T0);
  });

  /**
   * O teste que fala a língua do defeito.
   *
   * A conta de x é a mesma dos gráficos: domínio da janela, imagem em pixels.
   * Com o ponto de fora, `x` dava −570 px num desenho de 1.100 px de largura;
   * recortado, nenhum ponto cai à esquerda do começo da área.
   */
  it('nenhum ponto cai à esquerda da área do gráfico', () => {
    const x = linear([T0, T0 + HORA], [0, 1100]);
    const points = seriesOf(trend({ before: before(6 * HORA, 7) }), T0 + HORA);

    for (const p of points) expect(x(p.t)).toBeGreaterThanOrEqual(0);
  });

  it('a linha começa na borda, e não no primeiro ponto de dentro', () => {
    const points = seriesOf(trend({ before: before(HORA, 7) }), T0 + HORA);

    expect(points[0]?.t).toBe(T0);
  });

  /**
   * O valor na borda é o da reta entre os dois pontos, e não o do arquivo.
   *
   * `before` vale 7 uma hora antes do começo; o primeiro ponto de dentro vale
   * 10 um minuto depois dele. Na borda, a reta entre os dois passa por
   * 7 + 3·(60/61) ≈ 9,95 — que é o que `valueAt` responderia ali, e é por isso
   * que o desenho e a leitura do cursor não discordam.
   */
  it('o valor na borda é o mesmo que a leitura do cursor daria', () => {
    const bruta: Point[] = [
      { t: T0 - HORA, v: 7 },
      { t: T0 + 60_000, v: 10 },
    ];
    const recortada = naJanela(bruta, T0, T0 + HORA);

    expect(recortada[0]?.v).toBeCloseTo(valueAt(bruta, T0) ?? 0, 10);
  });

  it('sem `before`, a série continua começando onde o arquivo começa', () => {
    const points = seriesOf(trend(), T0 + HORA);

    expect(points[0]?.t).toBe(T0);
    expect(points[0]?.v).toBe(10);
  });

  it('o ponto de fecho até a leitura continua dentro da janela', () => {
    const points = seriesOf(trend(), T0 + HORA);

    expect(points.at(-1)?.t).toBe(T0 + HORA);
    expect(points.at(-1)?.v).toBe(12);
  });
});

describe('naJanela', () => {
  it('deixa passar o que já está dentro', () => {
    const dentro: Point[] = [
      { t: T0, v: 1 },
      { t: T0 + 100, v: 2 },
    ];

    expect(naJanela(dentro, T0, T0 + HORA)).toEqual(dentro);
  });

  it('prende nas duas bordas o segmento que atravessa a janela inteira', () => {
    const reta: Point[] = [
      { t: T0 - HORA, v: 0 },
      { t: T0 + 2 * HORA, v: 3 },
    ];
    const recortada = naJanela(reta, T0, T0 + HORA);

    expect(recortada.map((p) => p.t)).toEqual([T0, T0 + HORA]);
    expect(recortada[0]?.v).toBeCloseTo(1, 10);
    expect(recortada[1]?.v).toBeCloseTo(2, 10);
  });

  it('corta o que passa do fim da janela', () => {
    const points: Point[] = [
      { t: T0, v: 1 },
      { t: T0 + 2 * HORA, v: 5 },
    ];

    for (const p of naJanela(points, T0, T0 + HORA)) expect(p.t).toBeLessThanOrEqual(T0 + HORA);
  });

  it('série inteira fora da janela não desenha nada', () => {
    const points: Point[] = [
      { t: T0 - 2 * HORA, v: 1 },
      { t: T0 - HORA, v: 2 },
    ];

    expect(naJanela(points, T0, T0 + HORA)).toEqual([]);
  });
});
