import { expect, test, type Page } from '@playwright/test';

/**
 * O gêmeo sem API: o que o GitHub Pages serve.
 *
 * No Pages não existe servidor — existe a pasta `dist/`, e dentro dela o
 * instantâneo gerado no build (`public/demo/`). Tudo o que a aplicação sabe
 * fazer ali, ela faz lendo arquivo estático. Este arquivo é a prova disso, e
 * ele é o teste central da fase 2.
 *
 * ## Como o "sem API" é simulado
 *
 * Abortando no navegador tudo o que vai para a origem da API. É mais fiel do
 * que derrubar o processo: o `fetch` falha exatamente como falha em quem abre
 * o Pages de casa, e o teste continua rodando na mesma configuração do
 * Playwright, com o mesmo build de produção que o CI já constrói. É a técnica
 * que `capturas.spec.ts` já usa na tela de quebra.
 *
 * ## O que ele cobra, e por que cada coisa
 *
 * 1. **Nenhuma tela presa em "Carregando…".** Era o defeito que a fase 0
 *    diagnosticou, e ele tinha três mecanismos — a corrida do `coalesce`, o
 *    `enabled: false` que devolvia `loading` para sempre, e o `.catch` que não
 *    escrevia nem dado nem erro. Os três estão consertados; este teste é o que
 *    impede que voltem.
 * 2. **Nenhuma mensagem crua.** "Failed to fetch" e "signal is aborted without
 *    reason" são frases do motor do navegador. Quem lê um painel de operação
 *    não tem o que fazer com elas.
 * 3. **A rota inicial é `#maquina`.** Sem API, é a tela que se defende sozinha.
 * 4. **O "ao vivo ›" não aparece.** Ele é a oferta de trocar para a API; sem
 *    API, oferecer é mentir.
 */

const TELAS = [
  'turno',
  'processo',
  'laboratorio',
  'bobinas',
  'mancais',
  'rondas',
  'notas',
  'maquina',
  'simulacao',
];

/**
 * As frases que nunca podem chegar à tela.
 *
 * Todas são do motor do navegador ou do `DOMException`, e todas apareceram de
 * verdade no Pages antes da fase 2.
 */
const CRUAS = [
  'Failed to fetch',
  'signal is aborted',
  'aborted without reason',
  'NetworkError when attempting',
  'TypeError',
  'undefined',
  '[object Object]',
];

/** Corta tudo o que for para a API, como se ela não existisse. */
async function semApi(page: Page): Promise<void> {
  await page.route('**://127.0.0.1:3333/**', (route) => route.abort());
  await page.route('**://localhost:3333/**', (route) => route.abort());
}

/** O texto que a pessoa vê na página, numa linha só. */
async function textoDaPagina(page: Page): Promise<string> {
  return page.evaluate(() => (document.body.innerText || '').replace(/\s+/g, ' '));
}

test.describe('sem API', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await semApi(page);
  });

  test('sem hash, abre na Máquina', async ({ page }) => {
    await page.goto('/');

    // a sondagem da API tem prazo de 4 s antes de cair para o instantâneo
    await expect(page).toHaveURL(/#maquina$/, { timeout: 30_000 });
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Máquina', {
      timeout: 30_000,
    });
  });

  test('o hash pedido ganha do padrão', async ({ page }) => {
    // `#processo` colado numa conversa é escolha de quem chegou, e ela vale
    await page.goto('/#processo');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 30_000 });
    await expect(page).toHaveURL(/#processo$/);
  });

  test('o selo diz DEMONSTRAÇÃO e não oferece o ao vivo', async ({ page }) => {
    await page.goto('/#maquina');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 30_000 });

    const selo = page.getByRole('status').filter({ hasText: /Demonstração/i });
    await expect(selo).toBeVisible({ timeout: 30_000 });

    /*
      O "ao vivo ›" é a oferta de trocar de fonte, e ela depende de a API ter
      respondido. `useDataSource` segue sondando por trás de 15 em 15 s; com a
      origem cortada, nenhuma sondagem passa e a oferta não aparece nunca.
    */
    await expect(page.getByRole('button', { name: /ao vivo/i })).toHaveCount(0);
  });

  for (const tela of TELAS) {
    test(`${tela} mostra conteúdo, e não "Carregando…"`, async ({ page }) => {
      await page.goto(`/#${tela}`);

      // o `h1` do cabeçalho de tela só existe quando a tela tem o que desenhar
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 60_000 });

      /*
        Esperar o "Carregando…" sumir, e não um relógio.

        Um `waitForTimeout` fixo responde a pergunta errada: ele diz se a tela
        carregou **naquele** tempo, que depende da máquina, do cache e de a cena
        3D estar sendo desenhada por software. A pergunta certa é se ela carrega
        — e o defeito que este teste persegue é a tela que **nunca** sai do
        "Carregando…", não a que demora. Medido no navegador, sem API e com o
        instantâneo frio, Mancais (a mais pesada: 98 séries de vibração) leva
        menos de 300 ms.
      */
      await expect
        .poll(async () => await textoDaPagina(page), {
          timeout: 30_000,
          message: `${tela} não saiu de "Carregando…"`,
        })
        .not.toMatch(/Carregando/);

      // mais um instante, para o que desenha depois do primeiro dado
      await page.waitForTimeout(tela === 'maquina' ? 4_000 : 1_500);

      const texto = await textoDaPagina(page);

      expect(texto, `${tela} voltou para "Carregando…"`).not.toMatch(/Carregando/);
      expect(texto, `${tela} ficou em "Procurando a API"`).not.toMatch(/Procurando a API/);

      for (const crua of CRUAS) {
        expect(texto.includes(crua), `${tela} mostrou a mensagem crua "${crua}"`).toBe(false);
      }

      /*
        Conteúdo de verdade, e não só a moldura.

        A casca sozinha já tem umas 200 letras — trilha, barra, cabeçalho. O
        piso de 400 não é uma medida de qualidade; é o que separa "a tela
        desenhou" de "a tela abriu vazia e ninguém percebeu".
      */
      expect(texto.length, `${tela} abriu quase vazia: ${texto.slice(0, 200)}`).toBeGreaterThan(
        400,
      );
    });
  }

  /**
   * Nem API, nem instantâneo: o pior caso, e ele também tem de se explicar.
   *
   * É o que acontece quando o site é publicado sem a pasta `demo/` — o build
   * pulou o `npm run demo:data`. Não há dado nenhum para mostrar, e isso é
   * legítimo; o que não pode é a tela dizer "Failed to fetch" ou ficar
   * carregando para sempre. A mensagem precisa ter o alvo e o próximo passo.
   */
  test('sem API e sem instantâneo, o erro diz o motivo e o que fazer', async ({ page }) => {
    await page.route('**/demo/**', (route) => route.abort());
    await page.goto('/#turno');

    const erro = page.getByRole('alert').first();
    await expect(erro).toBeVisible({ timeout: 60_000 });
    await expect(erro).toContainText(/Sem resposta de/i);

    const texto = await erro.innerText();
    for (const crua of CRUAS) {
      expect(texto.includes(crua), `o erro mostrou a mensagem crua "${crua}"`).toBe(false);
    }

    // e a saída: o botão de tentar de novo continua ali
    await expect(erro.getByRole('button', { name: /tentar de novo/i })).toBeVisible();
  });

  /**
   * O que o instantâneo não faz, ele diz.
   *
   * `writeSetpoint` e `acknowledgeAlarm` voltam nulos no `demo-gateway`, de
   * propósito: um instantâneo não aceita escrita. O que não pode acontecer é o
   * botão ficar ali, clicável, sem resposta — então o painel desabilita os
   * campos e explica, em português, por que e o que fazer.
   */
  test('o painel de setpoint diz que o instantâneo não aceita escrita', async ({ page }) => {
    await page.goto('/#processo');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 60_000 });

    const painel = page.getByRole('region', { name: 'Alteração de setpoint' });
    await expect(painel).toBeVisible({ timeout: 30_000 });
    await expect(painel).toContainText(/não aceita escrita/i);
    await expect(painel.getByRole('button', { name: /Escrever|Aplicar|Enviar/i })).toBeDisabled();
  });

  /**
   * O console limpo é parte da entrega.
   *
   * Uma promessa rejeitada sem dono não quebra a tela, mas é exatamente o
   * sintoma que o "signal is aborted without reason" deixava para trás. Erros
   * de rede ficam de fora da conta: cortar a origem da API **é** um erro de
   * rede, e o navegador o registra por conta própria.
   */
  test('nenhum erro de JavaScript no console', async ({ page }) => {
    const erros: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() !== 'error') return;
      const texto = msg.text();
      if (/Failed to load resource|ERR_FAILED|ERR_CONNECTION/.test(texto)) return;
      erros.push(texto);
    });
    page.on('pageerror', (erro) => erros.push(erro.message));

    await page.goto('/#turno');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 60_000 });
    await page.waitForTimeout(4_000);

    expect(erros, `console sujo: ${JSON.stringify(erros, null, 2)}`).toEqual([]);
  });
});
