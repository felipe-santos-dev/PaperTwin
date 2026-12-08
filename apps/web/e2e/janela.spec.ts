import { expect, test, type Page } from '@playwright/test';

/**
 * Nenhuma série desenha fora da área do gráfico.
 *
 * ## O defeito
 *
 * A resposta de tendência traz `before`: a última amostra arquivada **antes**
 * do começo da janela, para a linha não começar no meio do gráfico quando o
 * historiador ficou calado no início. O instante dela é o do arquivo, e pode
 * ser horas antes. Quem desenha mapeia tempo em x com o domínio da janela, e
 * aquele ponto dava **x negativo**.
 *
 * Nos dois painéis em que o SVG é `overflow-visible` — e eles precisam ser,
 * porque os rótulos de marca ficam acima do desenho — a linha saía por cima da
 * coluna dos nomes das variáveis, até a borda do painel: na Tendência do
 * Processo e na velocidade do Turno, 570 px para fora.
 *
 * O conserto tem duas camadas, e este teste cobra o resultado das duas juntas:
 * `ui/chart/series.ts` não produz mais ponto fora da janela, e os três
 * desenhos recortam a série na área com `clipPath`.
 *
 * ## Por que no modo de demonstração
 *
 * Porque lá a condição é garantida e sempre a mesma: o instantâneo tem janela
 * de 4 h e `before` quase três horas antes dela. Com a API no ar o defeito
 * também aparece — foi assim que ele foi visto —, mas só depois de a simulação
 * acumular mais arquivo do que a janela pedida, o que um servidor recém-subido
 * não tem. Um teste que depende de quanto tempo a API está no ar passa verde
 * no CI e vermelho na mesa de quem usa.
 *
 * O primeiro caso confere que a condição existe mesmo: sem ela, os outros
 * passariam sem medir nada.
 */

const LARGURAS = [
  { nome: '1280', width: 1280, height: 800 },
  { nome: '1920', width: 1920, height: 1080 },
] as const;

/** Meio pixel: o arredondamento do navegador, e não mais que isso. */
const FOLGA_PX = 0.5;

async function semApi(page: Page): Promise<void> {
  await page.route('**://127.0.0.1:3333/**', (route) => route.abort());
  await page.route('**://localhost:3333/**', (route) => route.abort());
}

/**
 * Mede, para cada `<svg>` que casa com o seletor, de quanto cada `<path>`
 * ultrapassa a área do desenho de cada lado.
 */
async function vazamentos(page: Page, seletor: string) {
  return page.evaluate((css) => {
    const out: { onde: string; esquerda: number; direita: number; largura: number }[] = [];

    for (const svg of document.querySelectorAll<SVGSVGElement>(css)) {
      const area = svg.getBoundingClientRect();
      if (area.width <= 0) continue;

      for (const path of svg.querySelectorAll<SVGPathElement>('path')) {
        const caixa = path.getBoundingClientRect();
        // caminho vazio não ocupa nada e não diz nada
        if (caixa.width === 0 && caixa.height === 0) continue;

        out.push({
          onde: svg.getAttribute('aria-label') ?? css,
          esquerda: area.left - caixa.left,
          direita: caixa.right - area.right,
          largura: caixa.width,
        });
      }
    }

    return out;
  }, seletor);
}

test('o instantâneo tem mesmo mais arquivo do que a janela que ele declara', async ({
  request,
}) => {
  const resposta = await request.get('/demo/process~tags~SIC-1104~trend.json');
  expect(resposta.ok()).toBe(true);

  const trend = (await resposta.json()) as {
    from: string;
    before: { t: number } | null;
  };

  expect(trend.before, 'sem `before` não há ponto fora da janela para recortar').not.toBeNull();
  expect(trend.before?.t).toBeLessThan(Date.parse(trend.from));
});

for (const largura of LARGURAS) {
  test(`em ${largura.nome}, nenhuma linha da Tendência sai da área do gráfico`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: largura.width, height: largura.height });
    await semApi(page);
    await page.goto('/#processo');
    await expect(page.getByRole('region', { name: 'Tendência' })).toBeVisible({ timeout: 60_000 });
    // o desenho só existe depois da primeira medição da largura
    await page.waitForTimeout(2_000);

    const medidas = await vazamentos(page, 'svg[aria-label^="Tendência de"]');

    expect(medidas.length, 'nenhuma faixa de tendência desenhou').toBeGreaterThan(0);
    expect(
      medidas.some((m) => m.largura > 10),
      'as faixas desenharam vazias',
    ).toBe(true);
    expect(medidas.filter((m) => m.esquerda > FOLGA_PX || m.direita > FOLGA_PX)).toEqual([]);
  });

  test(`em ${largura.nome}, nenhuma linha do Turno sai da área do gráfico`, async ({ page }) => {
    await page.setViewportSize({ width: largura.width, height: largura.height });
    await semApi(page);
    await page.goto('/#turno');
    await expect(page.getByRole('region', { name: 'Linha do tempo do turno' })).toBeVisible({
      timeout: 60_000,
    });
    await page.waitForTimeout(2_000);

    const medidas = await vazamentos(page, 'section svg.overflow-visible');

    expect(medidas.length, 'nenhum gráfico do turno desenhou').toBeGreaterThan(0);
    expect(
      medidas.some((m) => m.largura > 10),
      'os gráficos desenharam vazios',
    ).toBe(true);
    expect(medidas.filter((m) => m.esquerda > FOLGA_PX || m.direita > FOLGA_PX)).toEqual([]);
  });

  /**
   * E o rótulo das bobinas, que é o outro jeito de a janela vazar.
   *
   * A pastilha de uma bobina que começou antes da janela é presa na borda
   * esquerda. Quando três bobinas chegavam ali — porque uma aberta de um turno
   * antigo era desenhada até agora —, os três rótulos caíam no mesmo ponto e
   * saía "44785 · rebaixada". Agora uma bobina termina onde a seguinte começa,
   * e nenhuma pastilha cobre outra.
   */
  test(`em ${largura.nome}, as pastilhas de bobina não se cobrem`, async ({ page }) => {
    await page.setViewportSize({ width: largura.width, height: largura.height });
    await semApi(page);
    await page.goto('/#turno');
    await expect(page.getByRole('region', { name: 'Linha do tempo do turno' })).toBeVisible({
      timeout: 60_000,
    });
    await page.waitForTimeout(2_000);

    const pastilhas = await page.evaluate(() =>
      [...document.querySelectorAll('button[title^="Bobina "]')]
        .map((botao) => {
          const caixa = botao.getBoundingClientRect();
          return {
            titulo: botao.getAttribute('title') ?? '',
            esquerda: Math.round(caixa.left),
            direita: Math.round(caixa.right),
            topo: Math.round(caixa.top),
          };
        })
        // a faixa é uma fila só: os marcadores de evento ficam em outra altura
        .filter((p, _i, todas) => p.topo === Math.max(...todas.map((o) => o.topo)))
        .sort((a, b) => a.esquerda - b.esquerda),
    );

    expect(pastilhas.length, 'nenhuma bobina na faixa').toBeGreaterThan(1);

    const sobrepostas = pastilhas.filter(
      (p, i) => i > 0 && p.esquerda < (pastilhas[i - 1]?.direita ?? 0) - 2,
    );
    expect(sobrepostas).toEqual([]);
  });
}
