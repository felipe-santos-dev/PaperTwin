import { expect, test, type Page } from '@playwright/test';

/**
 * A Tendência tem de desenhar, qualquer que seja a origem da série.
 *
 * A Fase 3 criou duas famílias de TAG que não ocupam linha no historiador: a
 * **autônoma**, que é função pura de (semente, passo, canal), e a **calculada
 * na leitura**, que é conta sobre quem já grava. A rota resolve as duas por
 * reconstrução, e a tela não deveria saber de onde a série veio — um gráfico
 * que desenha diferente conforme a origem é um gráfico que ensina a
 * desconfiar do dado certo.
 *
 * O teste roda no modo de demonstração de propósito: é onde o buraco estava.
 * O instantâneo só gravava a tendência de quem arquiva, então justamente as
 * duas famílias novas abriam vazias — e é assim que quase todo mundo vê o
 * projeto.
 */

/** Uma de cada família, as três no preparo. */
const CASOS = [
  { tag: 'FIC-105', familia: 'arquivada' },
  { tag: 'JI-111', familia: 'autônoma' },
  { tag: 'XI-161', familia: 'calculada na leitura' },
] as const;

const tendencia = (page: Page) => page.getByRole('region', { name: 'Tendência' });

async function soComAsTres(page: Page): Promise<void> {
  await page.goto('/#processo');
  await expect(tendencia(page)).toBeVisible({ timeout: 60_000 });

  /**
   * Esvazia o que a tela escolheu sozinha, menos o que já serve.
   *
   * Um por vez, relendo a lista a cada volta: o clique redesenha a linha das
   * TAGs, e um instantâneo dos botões feito antes do primeiro clique já está
   * velho no segundo.
   *
   * O clique é **despachado**, e não encenado. Tirar uma TAG redesenha a linha
   * inteira, então o botão que o Playwright acabou de resolver some do DOM no
   * meio da checagem de estabilidade — o teste ficava preso em "element was
   * detached, retrying" até o tempo acabar. Aqui isto é **preparo**, não a
   * asserção: o que se quer é chegar ao estado, e quem prova que o chip é
   * clicável de verdade é o teste "nenhuma TAG fica escondida". Depois de cada
   * clique, a volta só segue quando o chip sumiu.
   */
  for (let volta = 0; volta < 6; volta += 1) {
    const rótulos = await tendencia(page)
      .getByRole('button', { name: /^Tirar / })
      .evaluateAll((nós) => nós.map((nó) => nó.getAttribute('aria-label') ?? ''));
    const sobra = rótulos.find((rótulo) => !CASOS.some((caso) => rótulo.includes(caso.tag)));
    if (sobra === undefined) break;

    const alvo = tendencia(page).getByRole('button', { name: sobra, exact: true });
    /*
      O clique é disparado no nó, sem esperar por ele.

      `dispatchEvent` ainda espera o elemento estar **anexado**, e esse é
      justamente o instante em que ele não está: tirar uma TAG redesenha a
      linha inteira, e o botão que o Playwright resolveu some entre a
      resolução e o disparo. Sozinho o teste ganha a corrida; com a suíte
      inteira disputando a mesma CPU (um processo, cena 3D por software), ele a
      perde de vez em quando — e ficava preso até os 90 s estourarem.

      `evaluateAll` não espera nada: ou o nó está lá e recebe o clique, ou não
      está e a volta seguinte relê a lista. A asserção continua sendo o
      `toHaveCount(0)` logo abaixo.
    */
    await alvo.evaluateAll((nós) => {
      (nós[0] as HTMLElement | undefined)?.click();
    });
    await expect(alvo).toHaveCount(0);
  }

  for (const caso of CASOS) {
    const chip = tendencia(page).getByRole('button', { name: `Tirar ${caso.tag} da tendência` });
    if ((await chip.count()) > 0) continue;
    await tendencia(page).getByRole('button', { name: '+ TAG' }).click();
    await tendencia(page).getByLabel('TAG para a tendência').selectOption(caso.tag);
  }
}

test('desenha arquivada, autônoma e calculada na leitura', async ({ page }) => {
  await page.route('**://127.0.0.1:3333/**', (route) => route.abort());
  await soComAsTres(page);

  for (const caso of CASOS) {
    const svg = tendencia(page).locator(`svg[aria-label="Tendência de ${caso.tag}"]`);
    await expect(svg, `${caso.tag} (${caso.familia}) não tem gráfico`).toBeVisible({
      timeout: 60_000,
    });

    // um desenho de verdade: a linha tem mais de um ponto
    const d = await svg.locator('path').first().getAttribute('d');
    expect(
      (d ?? '').match(/L/g)?.length ?? 0,
      `${caso.tag}: a linha tem um ponto só`,
    ).toBeGreaterThan(1);

    // e a faixa tem altura: um painel espremido a zero não mostra nada
    const caixa = await svg.boundingBox();
    expect(caixa?.height ?? 0, `${caso.tag}: a faixa ficou sem altura`).toBeGreaterThan(30);
  }

  await expect(tendencia(page).getByText('sem série na janela')).toHaveCount(0);
});

/**
 * As TAGs escolhidas moram na primeira linha do corpo do painel.
 *
 * Elas já moraram no cabeçalho, e ali o que se cobrava era que **couberam numa
 * linha só**, com "+N" para o que sobrasse. Com as abas dentro do título (o
 * ponto 2 da revisão da Fase 3) o cabeçalho ficou com cinco coisas e espaço
 * para quatro: a 1.440 px a fila tinha 145 px e precisava de 156, e a 1.280 px
 * tinha 80. A decisão foi seguir o protótipo — a fila desceu para o topo do
 * corpo, com a largura inteira do painel, e com **todas** as TAGs visíveis.
 *
 * O que se cobra aqui é o mesmo de antes, no lugar novo: as TAGs e o "+ TAG"
 * aparecem, nada transborda, e o que está nos controles bate com o que está
 * desenhado. O que saiu foi o "+N" — não a afirmação, o mecanismo: com a
 * largura inteira não há TAG escondida para ele contar. O cabeçalho continua
 * sendo cobrado de uma linha só, com a janela dentro dele.
 */
const UMA_LINHA = 32;

for (const [largura, altura] of [
  [1920, 1080],
  [1440, 900],
] as const) {
  test(`em ${String(largura)}, as TAGs e o "+ TAG" cabem na linha delas`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura });
    await page.route('**://127.0.0.1:3333/**', (route) => route.abort());
    await page.goto('/#processo');

    const linha = tendencia(page).getByRole('group', { name: 'TAGs da tendência' });
    await expect(linha).toBeVisible({ timeout: 60_000 });

    await expect(linha.getByRole('button', { name: /^Tirar / }).first()).toBeVisible();
    await expect(linha.getByRole('button', { name: '+ TAG' })).toBeVisible();

    // a janela continua no cabeçalho, que continua de uma linha só
    const cabeçalho = tendencia(page).locator('header');
    await expect(cabeçalho.getByRole('group', { name: 'Janela da tendência' })).toBeVisible();
    const caixaCabeçalho = await cabeçalho.boundingBox();
    expect(caixaCabeçalho?.height ?? 99, 'o cabeçalho quebrou em duas linhas').toBeLessThanOrEqual(
      UMA_LINHA,
    );

    // e nada da linha das TAGs vaza para fora do painel
    const caixa = await linha.boundingBox();
    const painel = await tendencia(page).boundingBox();
    expect(caixa?.width ?? 0).toBeLessThanOrEqual((painel?.width ?? 0) + 1);
    expect((caixa?.x ?? 0) + (caixa?.width ?? 0)).toBeLessThanOrEqual(
      (painel?.x ?? 0) + (painel?.width ?? 0) + 1,
    );
  });
}

/**
 * Todas as TAGs aparecem, e a contagem bate com os gráficos.
 *
 * Esta é a afirmação que antes era cobrada em duas partes — o que estava na
 * linha mais o que estava na lista do "+N" — e que agora é cobrada numa só,
 * porque não há mais lista. Ela é a que importa: se o controle mostrar menos
 * TAGs do que o painel desenha, o cabeçalho está mentindo sobre o que está na
 * tela; se mostrar mais, há chip de TAG que não tem gráfico.
 *
 * E vale nas duas larguras, o que antes não era possível pedir.
 */
for (const [largura, altura] of [
  [1920, 1080],
  [1440, 900],
] as const) {
  test(`em ${String(largura)}, nenhuma TAG fica escondida`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura });
    await page.route('**://127.0.0.1:3333/**', (route) => route.abort());
    await page.goto('/#processo');

    // os gráficos primeiro: é com eles que a contagem dos controles tem de bater
    await expect(tendencia(page).locator('svg[aria-label^="Tendência de"]').first()).toBeVisible({
      timeout: 60_000,
    });

    const linha = tendencia(page).getByRole('group', { name: 'TAGs da tendência' });
    const chips = linha.getByRole('button', { name: /^Tirar / });
    const gráficos = tendencia(page).locator('svg[aria-label^="Tendência de"]');
    expect(await chips.count()).toBe(await gráficos.count());

    // nenhum "+N" sobrou de quando a fila morava no cabeçalho
    await expect(tendencia(page).getByRole('button', { name: /^Mais \d+ TAG/ })).toHaveCount(0);

    // e cada chip está inteiro dentro da linha: nome de TAG não se corta
    const caixaLinha = await linha.boundingBox();
    const quantos = await chips.count();
    for (let i = 0; i < quantos; i += 1) {
      const caixaChip = await chips.nth(i).boundingBox();
      expect(caixaChip?.x ?? 0, `o chip ${String(i)} começa antes da linha`).toBeGreaterThanOrEqual(
        (caixaLinha?.x ?? 0) - 1,
      );
      expect(
        (caixaChip?.x ?? 0) + (caixaChip?.width ?? 0),
        `o chip ${String(i)} passa do fim da linha`,
      ).toBeLessThanOrEqual((caixaLinha?.x ?? 0) + (caixaLinha?.width ?? 0) + 1);
    }
  });
}

/**
 * O setpoint das malhas chega à tela, e a tabela o diz na barra de faixa.
 *
 * Era falta de dado na API: a rota de valores mandava `setpoint: null` fixo,
 * sem perguntar ao motor — que sabe, inclusive o que a cascata escreve na
 * escrava. O teste existe por causa disso, e continua existindo.
 *
 * Mudou **onde** o número aparece. A fase 3 juntou as seis colunas da tabela
 * nas quatro do layout novo, e o SP perdeu a coluna de número: ele já estava na
 * barra, como o triângulo, e em número aparecia duas vezes na mesma linha. O
 * rótulo acessível da barra é onde o valor fica dito por extenso — para quem usa
 * leitor de tela e para este teste.
 */
test('o setpoint das malhas chega à barra de faixa e ao formulário', async ({ page }) => {
  await page.route('**://127.0.0.1:3333/**', (route) => route.abort());
  await page.goto('/#processo');

  const tabela = page.getByRole('table', { name: /Variáveis de/ });
  await expect(tabela).toBeVisible({ timeout: 60_000 });

  const linha = tabela.getByRole('row').filter({ hasText: 'FIC-105' }).first();
  // Variável · Faixa · PV · Última 1 h
  await expect(linha.getByRole('cell')).toHaveCount(4);
  await expect(linha.getByRole('img', { name: /SP \d/ })).toBeVisible();

  const setpoint = page.getByRole('region', { name: 'Alteração de setpoint' });
  await expect(setpoint.getByText('SP atual').locator('..')).toHaveText(/\d/);
});
