import { expect, test, type Page } from '@playwright/test';

/**
 * A tela de Simulação: a previsão que sai sozinha, sem rede nenhuma.
 *
 * ## Por que estes testes mudaram de alvo na Fase 6
 *
 * Até a Fase 5 esta tela tinha dois caminhos — pedia a previsão à API e, sem
 * ela, rodava o mesmo núcleo num Web Worker a partir do instantâneo. A Fase 6
 * tirou os dois: o cenário inteiro é calculado de forma síncrona no próprio
 * render (`runScenario`, dentro de um `useMemo`), porque é isso que torna a
 * barra de reprodução e o mapa de propagação possíveis — com uma ida à rede por
 * quadro não haveria cursor de tempo, haveria uma fila de pedidos.
 *
 * Então o que o navegador ainda tem de provar deixou de ser "o segundo caminho
 * existe" e passou a ser mais forte: **não existe caminho nenhum pela rede**.
 * Um teste de unidade não pegaria uma chamada que voltou por descuido, um
 * `useEffect` com estado de carregamento ou uma previsão que muda quando a API
 * está no ar. Os três estão aqui.
 *
 * As asserções não saíram: a de "a previsão aparece sozinha" mudou de região
 * (do painel das curvas para o mapa, que é onde a frase do cenário mora agora),
 * e as duas que falavam de servidor e de worker viraram a afirmação contrária,
 * que é o contrato novo. Está registrado em `reference/relatorio-fase-6.md`.
 */

/** O mapa, onde a frase do cenário mora desde a Fase 6. */
const mapa = (page: Page) => page.getByRole('region', { name: 'Mapa de propagação' });
/**
 * A pilha de faixas, que na Fase 7 substituiu o painel de curvas próprio.
 *
 * O painel trocou de nome ("Resposta prevista" → "Resposta no tempo") e o
 * desenho passou a ser um `Lanes` só, com um `aria-label` para a pilha inteira,
 * em vez de um SVG por variável. A asserção não enfraqueceu: ela continua
 * cobrando que a previsão apareça desenhada sem rede, e agora a contagem de
 * variáveis sai do próprio rótulo.
 */
const curvas = (page: Page) => page.getByRole('region', { name: 'Resposta no tempo' });

/** Quantas variáveis a pilha está desenhando, lido do rótulo do desenho. */
async function quantasFaixas(page: Page): Promise<number> {
  const rotulo = await curvas(page)
    .locator('svg[aria-label^="Resposta no tempo de"]')
    .getAttribute('aria-label');
  return Number(/de (\d+) vari/.exec(rotulo ?? '')?.[1] ?? '0');
}

/**
 * A frase do cenário, e só ela.
 *
 * `/sobe|cai/` sem as bordas de palavra pega também a linha de rodapé do mapa,
 * porque "Cada **cai**xa mostra quando o efeito chega ali" tem "cai" dentro de
 * "caixa" — e aí o modo estrito do Playwright acha dois elementos e para. As
 * bordas resolvem: "caixa" não casa, "cai 2,78 g/m²" casa.
 */
const frase = (page: Page) => mapa(page).getByText(/\b(sobe|cai)\b/);

test('a tecla 9 abre a Simulação já com uma previsão, sem clique nenhum', async ({ page }) => {
  await page.route('**://127.0.0.1:3333/**', (route) => route.abort());
  await page.goto('/#turno');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 60_000 });

  await page.keyboard.press('9');

  await expect(page).toHaveURL(/#simulacao$/);
  await expect(frase(page)).toBeVisible({ timeout: 60_000 });
  // e não existe botão de disparar a conta: ela sai sozinha
  await expect(page.getByRole('button', { name: /^Simular$/ })).toHaveCount(0);
});

test('a previsão não passa pela rede, nem com a API no ar', async ({ page }) => {
  // a API fica acessível de propósito: se a tela ainda pedisse, o pedido sairia
  const chamadas: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/process/what-if')) chamadas.push(request.method());
  });

  await page.goto('/#simulacao');
  await expect(frase(page)).toBeVisible({ timeout: 60_000 });

  expect(chamadas, 'a rota de previsão não foi chamada').toEqual([]);
  expect(await quantasFaixas(page), 'a pilha desenha a previsão').toBeGreaterThan(0);
});

test('a mesma previsão sai com a API no ar e sem ela', async ({ page }) => {
  // a API some: a aplicação fica como no GitHub Pages
  await page.route('**://127.0.0.1:3333/**', (route) => route.abort());

  await page.goto('/#simulacao');
  await expect(frase(page)).toBeVisible({ timeout: 60_000 });
  const semApi = await frase(page).innerText();
  const curvasSemApi = await quantasFaixas(page);
  expect(curvasSemApi).toBeGreaterThan(0);

  // e agora com ela de volta: a tela não lê dado de fora, então a frase é a mesma
  await page.unroute('**://127.0.0.1:3333/**');
  await page.goto('/#turno');
  await page.goto('/#simulacao');
  await expect(frase(page)).toBeVisible({ timeout: 60_000 });

  expect(await frase(page).innerText(), 'a frase do cenário é a mesma').toBe(semApi);
  expect(await quantasFaixas(page), 'a pilha tem as mesmas variáveis').toBe(curvasSemApi);
});

/**
 * O caminho pela rede não existe mais, e este teste é o que impede a volta.
 *
 * Até o acabamento depois da Fase 8 a asserção era mais fraca: ela cobrava que
 * o pedaço do Web Worker não entrasse no **carregamento inicial**. Com
 * `api/whatif.ts`, `api/whatif-worker.ts`, `gateway.whatIf` e `fetchWhatIf`
 * apagados, essa asserção passaria sozinha — um teste que não pode mais
 * falhar não guarda nada.
 *
 * O que ela cobra agora é o contrato inteiro, e durante o uso do Simulador e
 * não só na abertura: nenhum script com "whatif" no nome, e nenhum pedido a
 * `/process/what-if`. A previsão é síncrona, dentro do render; se um dia
 * alguém reintroduzir a ida à rede, é aqui que isso aparece.
 */
test('o Simulador não baixa worker nem chama a rota da previsão', async ({ page }) => {
  const pedidos: string[] = [];
  page.on('request', (request) => {
    pedidos.push(request.url());
  });

  await page.goto('/#simulacao');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 30_000 });

  // exercita o cenário: carregar um pronto é o que mais recalcula de uma vez
  await page
    .getByRole('button', { name: /Subir a velocidade/ })
    .first()
    .click();
  await expect(frase(page)).toBeVisible();

  expect(
    pedidos.filter((url) => /whatif/i.test(url)),
    'nenhum pedaço do caminho antigo é baixado',
  ).toEqual([]);
  expect(
    pedidos.filter((url) => url.includes('/process/what-if')),
    'a rota da previsão não é chamada',
  ).toEqual([]);
});

/**
 * A ida e a volta entre as duas telas.
 *
 * É o caminho inteiro da feature: da malha que se quer mexer para a previsão,
 * e da previsão de volta para o único lugar que escreve. Se uma das duas
 * pontas se perder, a tela de Simulação vira um brinquedo separado do processo.
 */
test('"Simular esta malha" leva a malha, e "Levar ao Processo" traz o valor', async ({ page }) => {
  await page.route('**://127.0.0.1:3333/**', (route) => route.abort());
  await page.goto('/#processo');

  const setpoint = page.getByRole('region', { name: 'Alteração de setpoint' });
  await expect(setpoint).toBeVisible({ timeout: 60_000 });

  /*
    A malha é escolhida, e não a que o painel abre — e ela tem de mexer em algo.

    Duas condições, e as duas importam. A primeira: desde a Fase 6 a Simulação
    só honra a malha pedida quando ela está no recorte do cenário (16 entradas,
    de 90 e tantas variáveis do processo); fora dele ela cai na abertura de
    sempre, de propósito, porque chegar com um pedido e encontrar o nada é pior
    que encontrar outra coisa funcionando. A queda está coberta em
    `cenario.test.ts`.

    A segunda: a FIC-105, primeira malha do preparo e escolha óbvia, é a **MV da
    malha de gramatura** — em automático o motor não a move, porque quem escreve
    nela é o controle. Com ela o cenário fica inerte, a frase diz "nenhuma
    propriedade do papel se mexe" e o teste teria de aceitar duas respostas para
    passar. A FIC-106 está na mesma seção, está no recorte e o motor a move: a
    frase tem um final só, e a asserção volta a ser uma afirmação.
  */
  const malha = 'FIC-106';
  await setpoint.getByRole('combobox').first().selectOption(malha);

  await setpoint.getByRole('button', { name: 'Simular esta malha' }).click();

  await expect(page).toHaveURL(/#simulacao$/);
  // a malha pedida é a mudança com que o cenário abre: o cartão dela está lá
  const mudancas = page.getByRole('region', { name: 'Mudanças do cenário' });
  await expect(mudancas.getByText(malha, { exact: true })).toBeVisible({ timeout: 60_000 });
  // a frase tem um final só: o PCC move o cinzas, então ela diz "sobe" ou "cai"
  await expect(frase(page)).toBeVisible({ timeout: 60_000 });
  /*
    E ela fala da malha que veio de Processo, não de outra.

    A asserção mudou de alvo no acabamento depois da Fase 8: as caixas do mapa
    passaram a mostrar só TAG e Δ, porque são nove numa fila só e o nome por
    extenso não cabe em ~55 px. O nome continua dito, na frase do cenário logo
    acima — em minúscula, que é como ele entra no meio de uma oração —, e a
    TAG continua na caixa da seção dela.
  */
  await expect(frase(page)).toContainText(/dosagem de PCC/i);
  await expect(mapa(page).getByText(malha, { exact: true })).toBeVisible();

  const controle = mudancas.getByRole('slider').first();
  const proposto = await controle.inputValue();
  await page.getByRole('button', { name: 'Levar ao Processo' }).click();

  await expect(page).toHaveURL(/#processo$/);
  const volta = page.getByRole('region', { name: 'Alteração de setpoint' });
  await expect(volta).toBeVisible({ timeout: 60_000 });
  await expect(volta.getByLabel('Novo SP')).toHaveValue(proposto);
});
