import { expect, test } from '@playwright/test';

/**
 * A busca da moldura, no aplicativo de verdade.
 *
 * Os testes de componente já cobrem o teclado e a ordem dos resultados. O que
 * só o navegador prova é a ligação: que o campo existe na moldura de todas as
 * telas, que a barra `/` chega nele, e que escolher um resultado leva à tela
 * certa **com o item aberto** — que é a promessa da fase.
 */

const campo = 'Buscar tela, TAG, mancal, bobina ou nota';

test('a barra abre a busca e a tela escolhida', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 30_000 });

  await page.keyboard.press('/');
  await expect(page.getByRole('combobox', { name: campo })).toBeFocused();

  await page.keyboard.type('rondas');
  await page.keyboard.press('Enter');

  await expect(page).toHaveURL(/#rondas$/);
});

/**
 * Duas larguras, e a segunda é a do CI.
 *
 * 1920 é a largura para a qual a tela foi desenhada; 1280 × 720 é o padrão do
 * `Desktop Chrome`, que é o que o CI usa quando o teste não troca a janela. É
 * em 1280 que a promessa da busca — a TAG escolhida fica à vista — é mais fácil
 * de quebrar, e foi lá que ela quebrou de verdade: enquanto os chips moravam no
 * cabeçalho, cabia um só e os outros viravam "+N".
 */
for (const [largura, altura] of [
  [1920, 1080],
  [1280, 720],
] as const) {
  test(`escolher uma TAG abre a tendência dela em Processo · ${String(largura)}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: largura, height: altura });
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 30_000 });

    /*
      Abaixo de 1500 px a busca nao fica na linha do topo.

      O layout novo tira gramatura, velocidade e o campo de busca da barra
      abaixo de 1500 px, como no prototipo. O campo nao desaparece: ele vira o
      botao da lupa e abre numa faixa logo abaixo da barra, porque 1280 px e
      largura que o projeto garante e uma busca que nao se alcanca no piso nao
      e busca. A tecla `/` abre do mesmo jeito, e e por ela que o teste entra —
      e o caminho que alguem usa de verdade nas duas larguras.
    */
    if (largura < 1500) {
      await page.keyboard.press('/');
    }

    await page.getByRole('combobox', { name: campo }).click();
    await page.keyboard.type('PIC-514');
    await expect(page.getByRole('listbox')).toBeVisible();
    await page.keyboard.press('Enter');

    await expect(page).toHaveURL(/#processo$/);

    /**
     * A seção da TAG abre junto, e a TAG entra na tendência.
     *
     * Duas provas, e as duas importam. A primeira é o **gráfico**: é isso que a
     * busca promete. A segunda é o **chip**, que é como alguém vê que a TAG
     * está ali e pode tirá-la.
     *
     * O chip mudou de lugar na Fase 4, e esta é a **mudança de seletor** que
     * veio com ela: ele morava no cabeçalho do painel, de onde o "+N" escondia
     * o que não cabia, e agora mora na linha das TAGs, no topo do corpo do
     * painel, com a largura inteira e todas visíveis. Com isso o caminho do
     * "+N" não existe mais — e não precisa: o chip está sempre na linha, nas
     * duas larguras. A afirmação é a de antes, no lugar novo.
     *
     * O chip continua procurado **por papel**, e não por texto, que é o que
     * tinha quebrado este teste no CI quando havia uma régua invisível com uma
     * cópia de cada peça: ela vinha antes no DOM e um `getByText(...).first()`
     * pegava a cópia escondida. A régua também se foi com a mudança, mas a
     * consulta por papel fica — ela é a certa de qualquer jeito.
     */
    const tendencia = page.getByRole('region', { name: 'Tendência' });
    await expect(tendencia.locator('svg[aria-label="Tendência de PIC-514"]')).toBeVisible({
      timeout: 30_000,
    });

    const linha = tendencia.getByRole('group', { name: 'TAGs da tendência' });
    await expect(linha.getByRole('button', { name: 'Tirar PIC-514 da tendência' })).toBeVisible();
  });
}

test('o "?" de um bloco explica o bloco', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/');
  /*
    O bloco é a faixa de indicadores do Turno, que na fase 3 deixou de ser
    "Placar do turno" e passou a se chamar "Indicadores do turno" — quatro
    células de um quarto da largura em vez de quatro placares empilhados. O que
    o teste cobra continua sendo o "?": ele abre a explicação **daquele** bloco,
    e o Esc fecha.
  */
  const placar = page.getByRole('region', { name: 'Indicadores do turno' });
  await expect(placar).toBeVisible({ timeout: 30_000 });

  await placar.getByRole('button', { name: 'Ajuda: Indicadores do turno' }).click();

  const ajuda = page.getByRole('dialog', { name: 'Ajuda: Indicadores do turno' });
  await expect(ajuda).toContainText('Produção, eficiência de tempo, refugo e bobinas');

  await page.keyboard.press('Escape');
  await expect(ajuda).toBeHidden();
});
