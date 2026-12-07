import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * As quatro seções que a Fase 7 pôs no Simulador, provadas no navegador.
 *
 * Um teste de unidade já prova a conta de cada uma. O que só o navegador prova
 * é o que liga uma à outra: a barra de reprodução movendo os números de três
 * painéis, o clique numa caixa do mapa filtrando uma pilha que está duas telas
 * abaixo, o modo objetivo carregando um cenário que a pilha então desenha. São
 * ligações entre estados de componentes diferentes, e é onde elas se quebram.
 *
 * O tempo aqui é de verdade: a reprodução anda a 10×, 30× ou 90× o relógio, e
 * um cenário de 30 min levaria 20 s no mais rápido. Então nenhum teste espera a
 * reprodução acabar: eles arrastam o cursor, que é a mesma leitura.
 */

const CARREGAMENTO = 60_000;

const abrir = async (page: Page) => {
  // sem API, como no GitHub Pages: a tela não lê nada de fora
  await page.route('**://127.0.0.1:3333/**', (route) => route.abort());
  await page.goto('/#simulacao');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: CARREGAMENTO });
};

const mapa = (page: Page) => page.getByRole('region', { name: 'Mapa de propagação' });
const curvas = (page: Page) => page.getByRole('region', { name: 'Resposta no tempo' });
const barra = (page: Page) => page.getByRole('group', { name: 'Reprodução do cenário' });
const enroladeira = (page: Page) => page.getByRole('region', { name: 'Papel na enroladeira' });

/**
 * Põe um `<input type="range">` num valor, de um jeito que o React escute.
 *
 * As duas coisas óbvias não funcionam. `fill()` recusa um controle deslizante
 * ("Malformed value"), porque ele não é um campo de texto. E atribuir
 * `input.value` direto não dispara o `onChange` do React: o React guarda o
 * último valor num rastreador escondido no próprio nó, e a atribuição comum
 * atualiza esse rastreador junto — então, quando o evento chega, o React compara
 * valor com rastreador, vê que são iguais e descarta o evento como repetido. O
 * resultado é um teste que parece mover o cursor e não move nada: foi o que
 * aconteceu aqui, e os dois testes do cenário 2 falharam lendo o instante 00:00
 * enquanto diziam ler 01:40.
 *
 * O jeito que funciona é chamar o `set` do protótipo de `HTMLInputElement`, que
 * escreve no DOM sem passar pelo rastreador, e só então disparar o evento.
 */
async function moverControle(alvo: Locator, valor: number) {
  await alvo.evaluate((el, novo) => {
    const input = el as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(input, String(novo));
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, valor);
}

/** Põe o cursor num instante do cenário, sem esperar a reprodução. */
async function noInstante(page: Page, segundos: number) {
  await moverControle(barra(page).getByRole('slider', { name: 'Instante do cenário' }), segundos);
  await expect(barra(page).getByText(relogio(segundos), { exact: false })).toBeVisible();
}

/** "12:30" a partir de segundos, como a barra escreve. */
function relogio(segundos: number): string {
  const inteiro = Math.max(0, Math.round(segundos));
  return `${String(Math.floor(inteiro / 60)).padStart(2, '0')}:${String(inteiro % 60).padStart(2, '0')}`;
}

/**
 * O cenário 2 e o que ele ensina: a malha devolve o que a velocidade tirou.
 *
 * Subir para 1.300 m/min derruba a gramatura — mais papel por minuto com a mesma
 * vazão de massa — e a malha de gramatura abre a FIC-105 até recuperar. É a
 * única coisa deste simulador que uma tabela de ganhos não conta: o desvio
 * **passa**. Em 00:00 está dentro, no pico está fora, no fim voltou.
 */
test('o cenário 2 tira a gramatura da especificação e a malha a devolve', async ({ page }) => {
  await abrir(page);

  const cartoes = page.getByRole('region', { name: 'Cenários prontos' });
  await cartoes.getByRole('button', { name: /Subir a velocidade para 1\.300/ }).click();

  // carregar já reproduz: o botão virou "Pausar"
  await expect(barra(page).getByRole('button', { name: /^Pausar/ })).toBeVisible();
  await barra(page)
    .getByRole('button', { name: /^Pausar/ })
    .click();

  const qcs = mapa(page).getByRole('button', { name: /QCS · enroladeira/ });

  await noInstante(page, 0);
  await expect(qcs).not.toHaveClass(/border-spec-out/);

  // o pico da gramatura fica perto de 01:40 com este degrau
  await noInstante(page, 100);
  await expect(qcs).toHaveClass(/border-spec-out/);

  // e no fim do horizonte a malha já devolveu a gramatura ao setpoint
  await noInstante(page, 1800);
  await expect(qcs).not.toHaveClass(/border-spec-out/);
});

/**
 * Em manual a malha não devolve nada, e é esse o ponto do botão.
 *
 * O mesmo degrau, o mesmo horizonte, e a gramatura fica fora até o fim — porque
 * não há ninguém abrindo a vazão. É a comparação que justifica a palavra
 * "automático" aparecer no cabeçalho da tela.
 */
test('em manual, o mesmo cenário deixa a gramatura fora até o fim', async ({ page }) => {
  await abrir(page);

  const cartoes = page.getByRole('region', { name: 'Cenários prontos' });
  await cartoes.getByRole('button', { name: /Subir a velocidade para 1\.300/ }).click();
  await barra(page)
    .getByRole('button', { name: /^Pausar/ })
    .click();

  await barra(page).getByRole('button', { name: 'Manual' }).click();

  await noInstante(page, 1800);
  await expect(mapa(page).getByRole('button', { name: /QCS · enroladeira/ })).toHaveClass(
    /border-spec-out/,
  );
  // e a enroladeira conta isso em minutos fora de especificação
  await expect(enroladeira(page)).toContainText(/fora de especifica/i);
});

/**
 * O modo objetivo é o motor ao contrário, e a resposta certa é o setpoint.
 *
 * Pedir a umidade final em 4,60 % com as malhas em automático e receber
 * "abra mais vapor" seria um conselho ruim: a malha de umidade devolveria a PV
 * ao setpoint dela. A primeira opção da lista é o setpoint, e clicar nela
 * carrega o cenário — que a pilha de faixas então desenha.
 */
test('o modo objetivo sugere o setpoint primeiro, e simular carrega o cenário', async ({
  page,
}) => {
  await abrir(page);

  const controles = page.getByRole('region', { name: 'Quero mudar' });
  await controles.getByRole('button', { name: /Umidade final/ }).click();
  await moverControle(controles.getByRole('slider', { name: /Valor de objetivo/ }), 4.6);

  const primeira = page.getByRole('region', { name: 'Opções' }).getByRole('listitem').first();
  await expect(primeira).toContainText('AIC-903-SP');
  await expect(primeira).toContainText('setpoint');

  await primeira.getByRole('button', { name: /^Simular AIC-903-SP|^Simular Setpoint/ }).click();

  const mudancas = page.getByRole('region', { name: 'Mudanças do cenário' });
  await expect(mudancas.getByText('AIC-903-SP', { exact: true })).toBeVisible();
  await expect(curvas(page).locator('svg[aria-label^="Resposta no tempo de"]')).toBeVisible();
});

/**
 * "Fixar como B" congela o que está na tela para comparar com o próximo.
 *
 * O botão muda de nome porque é um interruptor, e a legenda ganha "B fixado"
 * porque uma curva âmbar tracejada sem legenda é um enfeite.
 */
test('"Fixar como B" congela o cenário, e o horizonte novo o apaga', async ({ page }) => {
  await abrir(page);

  const fixar = page.getByRole('button', { name: 'Fixar como B' });
  await expect(fixar).toBeVisible({ timeout: CARREGAMENTO });
  await fixar.click();

  await expect(page.getByRole('button', { name: 'Limpar B' })).toBeVisible();
  await expect(curvas(page)).toContainText('B fixado');

  // trocar o horizonte apaga o B, porque as duas séries deixariam de ser comparáveis
  await barra(page).getByRole('button', { name: '60 min' }).click();
  await expect(page.getByRole('button', { name: 'Fixar como B' })).toBeVisible();
});

/**
 * O clique no mapa filtra a pilha, e o chip com × é o caminho de volta.
 *
 * É a única ligação entre o mapa e as curvas, e ela atravessa a página: quem
 * clica na caixa está no alto da tela e o efeito acontece depois da dobra. Sem
 * o chip, voltar exigiria rolar e lembrar em qual caixa se clicou.
 */
test('clicar numa seção do mapa filtra a pilha de faixas', async ({ page }) => {
  await abrir(page);

  const pilha = curvas(page).locator('svg[aria-label^="Resposta no tempo de"]');
  await expect(pilha).toBeVisible({ timeout: CARREGAMENTO });

  const quantas = async () => {
    const rotulo = await pilha.getAttribute('aria-label');
    return Number(/de (\d+) vari/.exec(rotulo ?? '')?.[1] ?? '0');
  };

  const todas = await quantas();
  expect(todas).toBeGreaterThan(1);

  await mapa(page)
    .getByRole('button', { name: /QCS · enroladeira/ })
    .click();
  await expect(curvas(page).getByRole('button', { name: /QCS · enroladeira ×/ })).toBeVisible();
  expect(await quantas()).toBeLessThan(todas);

  await curvas(page)
    .getByRole('button', { name: /QCS · enroladeira ×/ })
    .click();
  expect(await quantas()).toBe(todas);
});

/**
 * A prestação de contas do modelo não é enfeite: os números têm de fechar.
 *
 * "n de 23 relações · m com fonte" é o que separa este simulador de uma
 * animação, e um número solto no cabeçalho envelheceria sem ninguém notar.
 */
test('a tabela de relações fecha com a contagem do cabeçalho', async ({ page }) => {
  await abrir(page);

  const causa = page.getByRole('region', { name: 'Relações usadas' });
  await expect(causa).toBeVisible({ timeout: CARREGAMENTO });

  const tabela = causa.getByRole('table', { name: 'Relações do modelo usadas neste cenário' });
  // a primeira linha é a dos cabeçalhos de coluna
  const linhas = (await tabela.getByRole('row').count()) - 1;
  expect(linhas).toBeGreaterThan(0);

  await expect(causa).toContainText(`${String(linhas)} de 23`);
  await expect(causa).toContainText('com fonte na pesquisa B');
});

/**
 * O marcador fica na régua: medido no DOM pintado, nas duas larguras.
 *
 * ## Por que este teste existe
 *
 * O ponto da gramatura aparecia à esquerda da barra, fora dela, no cenário 2.
 * A conta da posição (`naRegua`) estava certa e tem testes de unidade que o
 * provam; o que estava errado era o desenho — a linha de fundo da régua usava
 * `bg-line2`, e `--color-line2` não existia no tema, então ela não aparecia.
 * O que se via era só a banda da especificação, no meio, e um marcador fora da
 * banda lia-se como um ponto solto fora da barra.
 *
 * Nenhum teste de unidade pega isso: a conta estava certa. Nenhum teste de
 * tipos, de lint ou de build pega uma classe de cor sem variável de tema — no
 * Tailwind v4 ela não gera nada, em silêncio. Só medindo o retângulo pintado
 * do marcador contra o retângulo pintado da régua.
 *
 * ## O que ele mede
 *
 * Para cada uma das nove propriedades finais, nos quatro lados: o marcador do
 * valor e o risco da base ficam **dentro** da régua. O instante é 01:40 do
 * cenário 2, que é o pico — é onde a gramatura está em 72,22 g/m² contra uma
 * especificação que começa em 73,50, ou seja, abaixo da faixa e encostada na
 * ponta esquerda. Se o marcador puder sair da régua em algum lugar, é ali.
 *
 * A tolerância é de meio pixel, para arredondamento de subpixel não virar
 * falha; qualquer coisa além disso é desenho fora do lugar.
 */
const FOLGA_PX = 0.5;

for (const largura of [
  { nome: '1280×800', width: 1280, height: 800 },
  { nome: '1920×1080', width: 1920, height: 1080 },
]) {
  test(`em ${largura.nome}, todo marcador da enroladeira fica dentro da régua`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: largura.width, height: largura.height });
    await abrir(page);

    await page
      .getByRole('region', { name: 'Cenários prontos' })
      .getByRole('button', { name: /Subir a velocidade para 1\.300/ })
      .click();
    await barra(page)
      .getByRole('button', { name: /^Pausar/ })
      .click();
    await noInstante(page, 100);

    // o pico tem de estar fora da especificação, senão o teste mede o caso fácil
    await expect(mapa(page).getByRole('button', { name: /QCS · enroladeira/ })).toHaveClass(
      /border-spec-out/,
    );

    const defeitos = await enroladeira(page).evaluate((raiz, folga) => {
      const achados: { tag: string; marca: string; lado: string; px: number }[] = [];

      for (const regua of Array.from(raiz.querySelectorAll('[data-regua]'))) {
        const tag = regua.getAttribute('data-regua') ?? '?';
        const caixa = regua.getBoundingClientRect();

        if (caixa.width < 1 || caixa.height < 1) {
          achados.push({ tag, marca: 'régua', lado: 'sem tamanho', px: 0 });
          continue;
        }

        for (const marca of Array.from(regua.querySelectorAll('[data-marca]'))) {
          const nome = marca.getAttribute('data-marca') ?? '?';
          const r = marca.getBoundingClientRect();

          if (r.width < 0.5 || r.height < 0.5) {
            achados.push({ tag, marca: nome, lado: 'sem tamanho', px: 0 });
            continue;
          }

          const lados: [string, number][] = [
            ['esquerda', caixa.left - r.left],
            ['direita', r.right - caixa.right],
            ['topo', caixa.top - r.top],
            ['base', r.bottom - caixa.bottom],
          ];
          for (const [lado, fora] of lados) {
            if (fora > folga)
              achados.push({ tag, marca: nome, lado, px: Math.round(fora * 10) / 10 });
          }
        }
      }

      return achados;
    }, FOLGA_PX);

    expect(
      defeitos,
      `marcador fora da régua em ${largura.nome}: ${JSON.stringify(defeitos, null, 2)}`,
    ).toEqual([]);
  });

  /**
   * E o nome de cada seção do mapa cabe na caixa dela, sem corte.
   *
   * As nove caixas repartem a largura do painel, e a 1.280 sobram ~50 px de
   * texto por caixa. Os nomes vão partidos em duas linhas inteiras, escolhidas
   * no catálogo, com `whitespace-nowrap` — então "não caber" aqui quer dizer
   * "sair cortado em silêncio", que é o defeito que a hifenização automática
   * escondia trocando o corte por "Pré-seca-gem".
   *
   * A folga do pior caso ("enroladeira") é de um pixel. É pouco, e é por isso
   * que isto é um teste e não uma conta num comentário: se uma fonte mudar e o
   * pixel sumir, cai aqui, e não na tela de quem opera.
   */
  test(`em ${largura.nome}, o nome de cada seção do mapa cabe na caixa`, async ({ page }) => {
    await page.setViewportSize({ width: largura.width, height: largura.height });
    await abrir(page);
    await expect(mapa(page)).toBeVisible({ timeout: CARREGAMENTO });

    const cortados = await mapa(page).evaluate((raiz) => {
      const fora: { nome: string; pede: number; tem: number }[] = [];
      for (const botao of Array.from(raiz.querySelectorAll('li > button'))) {
        const nome = botao.querySelector('span');
        if (!nome) continue;
        if (nome.scrollWidth > nome.clientWidth) {
          fora.push({
            nome: botao.getAttribute('aria-label') ?? '?',
            pede: nome.scrollWidth,
            tem: nome.clientWidth,
          });
        }
      }
      return fora;
    });

    expect(
      cortados,
      `nome de seção cortado em ${largura.nome}: ${JSON.stringify(cortados, null, 2)}`,
    ).toEqual([]);
  });
}
