import type { TagTrend } from '../../api/process';

/** Um ponto de série: instante em ms e valor. */
export interface Point {
  readonly t: number;
  readonly v: number;
}

/**
 * Os pontos de uma tendência, na ordem do tempo e **dentro da janela pedida**.
 *
 * A tendência vem em colunas com primeiro, mínimo, máximo e último. Uma coluna
 * de uma amostra vira um ponto; uma de várias vira quatro, com o mínimo e o
 * máximo no meio na ordem em que a linha passa por eles — é o que mantém uma
 * queda de velocidade visível mesmo numa coluna larga. Depois da última amostra
 * o valor fica onde estava até `until` (o instante da leitura): o historiador
 * só arquiva quando o valor muda, então "nada arquivado" quer dizer "não mudou".
 *
 * ## Por que o recorte é aqui, e não em cada gráfico
 *
 * A resposta traz `before`: a última amostra **antes** do começo da janela. Ela
 * existe para que a linha não comece no meio do gráfico quando o historiador
 * não arquivou nada logo no início — sem ela, uma TAG parada há seis horas
 * abriria uma janela de uma hora vazia.
 *
 * Só que o instante dela é o instante real do arquivo, que pode ser horas antes
 * do começo da janela. Quem desenha mapeia tempo em x com o domínio da janela,
 * e um ponto anterior ao domínio dá **x negativo**: a linha sai pela esquerda
 * da área do gráfico. Nos painéis em que o SVG é `overflow-visible` — e são os
 * que precisam ser, porque os rótulos de marca ficam acima do desenho — ela
 * continua desenhando por cima da coluna dos nomes das variáveis, até a borda
 * do painel. Foi o que se viu na Tendência do Processo e na velocidade do
 * Turno, com a API no ar: 570 px de linha para fora do gráfico.
 *
 * Fosse resolvido em cada gráfico, seriam cinco recortes iguais e o próximo
 * gráfico nasceria com o defeito. Aqui é um só, e é onde o ponto de fora nasce.
 *
 * O ponto de fora não é jogado fora: ele vira o valor **na borda**, interpolado
 * entre ele e o primeiro ponto de dentro — a mesma conta que `valueAt` faz para
 * ler um instante qualquer entre dois pontos. Assim a linha começa colada na
 * borda esquerda, com o valor que a leitura do cursor daria ali.
 */
export function seriesOf(trend: TagTrend, until: number): Point[] {
  const out: Point[] = [];
  if (trend.before) out.push({ t: trend.before.t, v: trend.before.v });

  const width = trend.bucketS * 1000;
  for (const bucket of trend.buckets) {
    const start = Date.parse(bucket.bucketStart);
    if (bucket.samples <= 1) {
      out.push({ t: start, v: bucket.last });
      continue;
    }
    const falling = bucket.first >= bucket.last;
    out.push({ t: start, v: bucket.first });
    out.push({ t: start + width / 3, v: falling ? bucket.max : bucket.min });
    out.push({ t: start + (2 * width) / 3, v: falling ? bucket.min : bucket.max });
    out.push({ t: start + width * 0.999, v: bucket.last });
  }

  const last = out.at(-1);
  if (last && last.t < until) out.push({ t: until, v: last.v });
  out.sort((a, b) => a.t - b.t);

  /*
    A janela é a que a resposta declara, aberta até `until` quando a leitura é
    depois do fim dela: é esse o domínio que os gráficos usam, e é por ele que
    o cursor de "agora" cai dentro do desenho.
  */
  const from = Date.parse(trend.from);
  const to = Math.max(Date.parse(trend.to), until);
  return naJanela(out, from, to);
}

/** O valor em `t`, interpolado entre dois pontos. */
function entre(a: Point, b: Point, t: number): number {
  return b.t === a.t ? b.v : a.v + ((t - a.t) / (b.t - a.t)) * (b.v - a.v);
}

/**
 * Os pontos de dentro de `[from, to]`, com as pontas presas nas bordas.
 *
 * O ponto de fora não some: quando a linha atravessa a borda, ela ganha ali um
 * ponto com o valor interpolado, e é dele que o traço parte. Sem isso a série
 * começaria no primeiro ponto de dentro, que pode estar bem adiante — trocar
 * uma linha que sai do gráfico por uma linha que começa no meio dele não é
 * conserto.
 *
 * Fica exportada porque é ela que o teste cobra: nenhum ponto fora da janela,
 * e a linha ainda começando na borda.
 */
export function naJanela(points: readonly Point[], from: number, to: number): Point[] {
  const out: Point[] = [];

  points.forEach((p, index) => {
    const anterior = points[index - 1];
    if (anterior) {
      /*
        O segmento que atravessa uma borda ganha um ponto nela.

        As duas bordas, e nesta ordem, porque um segmento só pode atravessar as
        duas de uma vez: é o caso da TAG parada, em que `before` está antes do
        começo da janela e o ponto seguinte já é a leitura de agora. A linha
        então vira uma reta de ponta a ponta, que é o que ela é.
      */
      for (const borda of [from, to]) {
        const cruza = (anterior.t < borda && p.t > borda) || (anterior.t > borda && p.t < borda);
        if (cruza) out.push({ t: borda, v: entre(anterior, p, borda) });
      }
    }
    if (p.t >= from && p.t <= to) out.push(p);
  });

  return out;
}

/** O valor da série no instante `t`, interpolando entre os pontos. */
export function valueAt(series: readonly Point[], t: number): number | null {
  const first = series[0];
  if (!first || t < first.t) return null;
  for (let i = 1; i < series.length; i += 1) {
    const b = series[i];
    const a = series[i - 1];
    if (!a || !b) continue;
    if (t <= b.t) return b.t === a.t ? b.v : a.v + ((t - a.t) / (b.t - a.t)) * (b.v - a.v);
  }
  return series.at(-1)?.v ?? null;
}
