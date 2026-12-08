import { expect, test } from '@playwright/test';

/**
 * As nove telas, em 1280 e em 1920, para olhar lado a lado.
 *
 * Não é um teste: não há asserção sobre a imagem, e ele nunca falha por causa
 * de um pixel. É o jeito de produzir as capturas sem subir o servidor, montar o
 * build e navegar à mão nove vezes em duas larguras — o Playwright já faz as
 * três coisas para os testes de largura.
 *
 * Fica fora do `npm run test:e2e` de propósito (ver o `grep` no README): uma
 * suíte que grava 18 arquivos de 1 MB a cada execução de CI não é teste, é
 * efeito colateral. Roda-se quando se quer olhar:
 *
 *     npx playwright test capturas.spec.ts
 *
 * As imagens saem em `docs/capturas/` e estão no `.gitignore`: são artefato de
 * revisão, não fonte.
 */

const TELAS = [
  'turno',
  'processo',
  'laboratorio',
  'bobinas',
  'mancais',
  'rondas',
  'notas',
  'simulacao',
  'quebra',
];

/*
  As duas janelas das capturas do layout novo: 1920x1080 e 1280x800.

  A altura do 1280 subiu de 720 para 800 na fase 1. A pagina agora rola inteira,
  e a captura de tela cheia mostra o que cabe sem rolar — 80 px de diferenca sao
  uma secao a mais aparecendo, o que e justamente o que alguem quer conferir
  numa captura. As larguras garantidas continuam sendo quatro, e quem as cobre e
  `e2e/largura.spec.ts`; estas duas sao para olhar.
*/
const LARGURAS = [
  { nome: '1280', width: 1280, height: 800 },
  { nome: '1920', width: 1920, height: 1080 },
] as const;

const PASTA = '../../docs/capturas';

for (const largura of LARGURAS) {
  for (const tela of TELAS) {
    test(`captura ${tela} em ${largura.nome}`, async ({ page }) => {
      await page.setViewportSize({ width: largura.width, height: largura.height });

      /**
       * O replay mede o instantâneo, e não a API.
       *
       * A retomada tem teto de 4 h e a quebra do cenário é uma por dia: uma API
       * recém-subida quase nunca tem uma, e a tela abriria no estado vazio.
       */
      if (tela === 'quebra') {
        await page.route('**://127.0.0.1:3333/**', (route) => route.abort());
      }

      await page.goto(`/#${tela}`);
      await expect(page.locator('section').first()).toBeVisible({ timeout: 60_000 });
      // os gráficos só existem depois da resposta da API e da primeira medição
      await page.waitForTimeout(3_000);

      await page.screenshot({ path: `${PASTA}/${largura.nome}-${tela}.png` });
    });
  }
}

/**
 * O Simulador em três instantes do cenário 2, para a história caber em imagens.
 *
 * Uma captura só do Simulador mostra uma tela parada, e o que ele tem de
 * diferente é justamente o que acontece entre dois instantes: a gramatura cai,
 * sai da especificação e volta porque a malha abriu a vazão. São três momentos
 * dessa frase — o degrau no instante em que entra (00:00), o pico (01:40) e a
 * recuperação (07:00) —, e lado a lado eles contam o que a tela faz sem que
 * ninguém precise abri-la.
 *
 * Os instantes são do cenário "Subir a velocidade para 1.300 m/min", que é o
 * segundo cartão dos prontos.
 */
const INSTANTES = [0, 100, 420] as const;

for (const largura of LARGURAS) {
  test(`captura o cenário 2 em ${largura.nome}`, async ({ page }) => {
    await page.setViewportSize({ width: largura.width, height: largura.height });
    await page.goto('/#simulacao');
    await expect(page.getByRole('region', { name: 'Mapa de propagação' })).toBeVisible({
      timeout: 60_000,
    });

    const cartoes = page.getByRole('region', { name: 'Cenários prontos' });
    await cartoes.getByRole('button', { name: /Subir a velocidade para 1\.300/ }).click();

    // o cartão já reproduz: pausar, para o cursor ficar onde este teste o põe
    const barra = page.getByRole('group', { name: 'Reprodução do cenário' });
    await barra.getByRole('button', { name: /^Pausar/ }).click();
    /*
      De volta ao topo, e não a `window.scrollTo`.

      Clicar no cartão exigiu rolar até os prontos, que estão no fim da página, e
      a captura sairia cortada no meio de um painel. Quem rola aqui não é a
      janela: é o elemento da tela, pela regra do layout novo ("só a página
      rola", e a "página" é a `<section class="page">"). Mandar a janela ao topo
      não mexe nele, e foi o que as primeiras capturas mostraram.
    */
    await page.evaluate(() => {
      for (const alvo of document.querySelectorAll('.page, [data-page]')) alvo.scrollTop = 0;
      document.scrollingElement?.scrollTo({ top: 0 });
      window.scrollTo({ top: 0 });
    });
    await expect(page.getByRole('heading', { level: 1 })).toBeInViewport();

    for (const segundos of INSTANTES) {
      /*
        O `value` vai pelo `set` do protótipo, e não por atribuição comum.

        O React guarda o último valor num rastreador escondido no próprio nó; a
        atribuição comum o atualiza junto, e aí o evento chega e é descartado
        como repetido. O cursor não sairia de 00:00 e as três capturas sairiam
        iguais. É o mesmo cuidado de `e2e/simulador.spec.ts`.
      */
      await barra.getByRole('slider', { name: 'Instante do cenário' }).evaluate((el, valor) => {
        const input = el as HTMLInputElement;
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(
          input,
          String(valor),
        );
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }, segundos);
      await page.waitForTimeout(300);

      const minuto = String(Math.floor(segundos / 60)).padStart(2, '0');
      const resto = String(segundos % 60).padStart(2, '0');
      await page.screenshot({
        path: `${PASTA}/${largura.nome}-cenario2-${minuto}m${resto}.png`,
      });
    }
  });
}

/**
 * O Turno e o Processo também no instantâneo, para comparar as duas fontes.
 *
 * As capturas de cima saem com a API no ar — é o que o Playwright sobe —, e
 * com a API no ar a janela de cada gráfico depende de há quanto tempo o
 * servidor está de pé. O defeito da terceira rodada do acabamento (série
 * desenhada fora da área, em `e2e/janela.spec.ts`) só aparece quando há mais
 * arquivo do que janela: num servidor recém-subido, não aparece; no
 * instantâneo, sempre.
 *
 * Então estas duas telas saem nas duas fontes, com `-instantaneo` no nome. São
 * as duas que têm gráfico sobre janela de tempo pedida — e são as duas em que
 * o defeito se via.
 */
const COM_INSTANTANEO = ['turno', 'processo'] as const;

for (const largura of LARGURAS) {
  for (const tela of COM_INSTANTANEO) {
    test(`captura ${tela} em ${largura.nome} no instantâneo`, async ({ page }) => {
      await page.setViewportSize({ width: largura.width, height: largura.height });
      await page.route('**://127.0.0.1:3333/**', (route) => route.abort());
      await page.route('**://localhost:3333/**', (route) => route.abort());

      await page.goto(`/#${tela}`);
      await expect(page.locator('section').first()).toBeVisible({ timeout: 60_000 });
      await page.waitForTimeout(3_000);

      await page.screenshot({ path: `${PASTA}/${largura.nome}-${tela}-instantaneo.png` });
    });
  }
}
