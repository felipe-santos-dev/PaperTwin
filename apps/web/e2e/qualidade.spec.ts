import { expect, test, type Page } from '@playwright/test';

/**
 * O sensor virtual de qualidade, no navegador.
 *
 * A API é bloqueada de propósito: o instantâneo tem a janela inteira com
 * laudos, viés e faixa, enquanto uma API recém-subida pode ter acabado de
 * acordar sem nenhuma bobina fechada. O caminho é o mesmo nas duas fontes.
 */

const sensor = (page: Page) => page.getByRole('region', { name: 'Sensor virtual de tração MD' });

test.beforeEach(async ({ page }) => {
  await page.route('**://127.0.0.1:3333/**', (route) => route.abort());
});

test('o Laboratório abre no ensaio que não é ilustrativo', async ({ page }) => {
  await page.goto('/#laboratorio');

  await expect(sensor(page)).toBeVisible({ timeout: 60_000 });
  // o número grande, a faixa e o veredito contra a especificação
  await expect(sensor(page)).toContainText(/\d,\d\d/);
  await expect(sensor(page)).toContainText('±');
  await expect(sensor(page)).toContainText(/dentro da faixa|fora da faixa/);
  await expect(sensor(page)).toContainText('laudos');
});

/**
 * A lista de jumbos diz qual ensaio é medido; o selo "ilustrativo" saiu.
 *
 * Na fase 1 o selo de dentro dos painéis saiu: o selo DEMONSTRAÇÃO da barra
 * diz, uma vez, o que dezoito selos repetiam. O que a lista ainda tem de dizer
 * é o contrário disso — qual ensaio é **medido**, com laudo, entre os que são
 * dado fixo —, e é isso que o teste cobra.
 */
test('a lista de jumbos diz qual ensaio é medido', async ({ page }) => {
  await page.goto('/#laboratorio');

  const jumbos = page.getByRole('region', { name: 'Jumbos' });
  await expect(jumbos).toBeVisible({ timeout: 60_000 });
  await expect(jumbos.getByText(/LAB-1206/)).toBeVisible();
  /*
    A legenda continua dizendo qual ensaio é medido; o "o resto é ilustrativo"
    saiu a pedido da revisão da fase 3, por repetir o que o selo de cada linha e
    o rodapé da tela já dizem. O que o teste cobra — que a tela nomeie o ensaio
    medido — é o mesmo.
  */
  await expect(jumbos.getByText(/LAB-1206 é medido/)).toBeVisible();
});

/**
 * Os chips trocam a propriedade da carta, e o sensor fica onde está.
 *
 * Na fase 1 os dois disputavam o mesmo painel: escolher outro ensaio **trocava**
 * o sensor virtual pela carta de controle. No layout novo cada um tem o seu
 * lugar — a carta no meio, o sensor na coluna da direita —, e por isso trocar a
 * propriedade da carta não pode mais apagar o sensor.
 */
test('o chip troca a propriedade da carta sem apagar o sensor', async ({ page }) => {
  await page.goto('/#laboratorio');
  await expect(sensor(page)).toBeVisible({ timeout: 60_000 });

  const carta = page.getByRole('region', { name: /Carta de controle/ });
  await expect(carta).toBeVisible();
  await expect(carta.getByText('LAB-1206')).toBeVisible();

  await carta.getByRole('button', { name: /^Cobb/ }).click();

  await expect(carta.getByText('LAB-1211')).toBeVisible();
  await expect(carta.locator('svg[aria-label*="Cobb"]')).toBeVisible();
  // e o sensor continua lá: ele não é uma aba da carta
  await expect(sensor(page)).toBeVisible();
});

/**
 * Clicar numa bobina destaca o laudo dela na carta.
 *
 * É o "clicar destaca a bobina na carta" do layout novo, e ele vale como teste
 * porque é a única ligação entre os dois painéis: sem o destaque, a lista e a
 * carta seriam dois gráficos lado a lado sem conversa.
 */
test('clicar numa bobina destaca o laudo dela na carta', async ({ page }) => {
  await page.goto('/#laboratorio');

  const jumbos = page.getByRole('region', { name: 'Jumbos' });
  await expect(jumbos).toBeVisible({ timeout: 60_000 });
  const carta = page.getByRole('region', { name: /Carta de controle/ });

  /*
    A carta vai para a espessura, que é ensaiada em **toda** bobina.

    A tração MD sai a cada duas, e metade das linhas da lista não tem ponto
    nela: o teste passaria ou falharia conforme a bobina que o instantâneo pôs
    no alto, que é a definição de teste instável.
  */
  await carta.getByRole('button', { name: /^Espessura/ }).click();
  const svg = carta.locator('svg[aria-label^="Carta de controle"]');
  await expect(svg).toBeVisible();

  /** O ponto em destaque é o azul de interação, e o `title` dele diz a bobina. */
  const destacada = async (): Promise<string> =>
    (await svg.locator('circle[fill="var(--color-action)"] title').first().textContent()) ?? '';

  const antes = await destacada();
  expect(antes).toMatch(/^bobina \d+/);

  // a segunda linha da lista: a primeira já é a destacada por padrão
  const segunda = jumbos.getByRole('listitem').nth(1).getByRole('button');
  /*
    O número sai da primeira célula da linha, e não do texto inteiro dela.

    A linha é "4487 · 16:20 · aprovada · …", e um `\d{3,}` sobre esse texto casa
    "448716" — o número da bobina colado na hora. O destaque estava certo; a
    conta do número era que estava errada.
  */
  const numero = ((await segunda.locator('span').first().textContent()) ?? '').trim();
  expect(numero).toMatch(/^\d+$/);
  await segunda.click();

  await expect.poll(async () => destacada()).toMatch(new RegExp(`^bobina ${numero}\\b`));
  expect(await destacada()).not.toBe(antes);
});
