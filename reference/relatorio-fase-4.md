# Relatório da Fase 4

## Antes da fase: os 6 pontos da revisão da Fase 3

O Felipe apontou seis coisas nas capturas da Fase 3. Todas foram corrigidas
antes de começar as telas da Fase 4, e é o que esta seção registra. Cada ponto
traz o que estava errado, a medida que mostra isso e o que mudou.

### 1. Turno · o "≤1.000" em cima do "360"

O rótulo do piso da velocidade e o primeiro rótulo do eixo de produção caíam
encostados: o `≤1.000` ocupava de 233 a 249 px dentro da coluna de rótulos e o
`360` ocupava de 249 a 265 — zero pixel de ar entre dois números alinhados à
direita, que o olho lê como um bloco só.

O piso da velocidade subiu sete pixels, para dentro da faixa dele
(`Tick y={SPEED_TOP + SPEED_H - 7}`). Dentro da própria faixa ele continua
dizendo o que dizia, e sobram 14 px até o rótulo da faixa de baixo.

`apps/web/src/screens/turno/Timeline.tsx`

### 2. Processo · a Tendência

Três problemas num painel só.

**O nome cortado.** As faixas tinham uma coluna de 84 px para TAG e nome, e o
nome saía com `truncate`: "Dosagem de co…", "Consistência d…". A coluna foi para
132 px e o nome passou a quebrar em vez de cortar — a faixa tem 70 px de altura
mínima e o par TAG + nome em duas linhas ocupa 37, então nada estica.

A mesma regra ("nome de variável sempre inteiro") estava sendo quebrada em mais
dois lugares da mesma tela, que a sonda do navegador mediu: a tabela de
variáveis (`InstrumentRow`, "Dosagem de polímero de rete…", 195 px pedidos
contra 119) e os cartões de malha (`Malhas`, seis nomes cortados no `context` do
`Panel`, até 172 px contra 115). Nos dois o nome deixou de cortar: na tabela ele
quebra em duas linhas dentro da própria coluna; no cartão ele desceu do
cabeçalho para a primeira linha do corpo, onde tem a largura do cartão inteiro.
Depois disso a sonda não acha mais nenhum nome de variável cortado em 1.280.

**O "Tendência" repetido.** A tela tinha uma barra de abas dizendo "Tendência ·
Efeito na folha" e, dezesseis pixels abaixo, um painel cujo título dizia
"Tendência" de novo. O protótipo resolve isso pondo os próprios segmentados
dentro do `h2` do painel (`<h2><div class="seg" id="ptabs">…`): a aba escolhida
**é** o título. `TrendStack` e `RefiningEffect` ganharam um `title` opcional, o
Processo passa os segmentados por ele, e o nome acessível da região continua
sendo o nome do painel, pelo `label` — o que mantém de pé os testes que pedem a
região "Tendência" pelo nome.

**O vão até o eixo.** O painel tinha `min-h-[420px]`. Com uma ou duas TAGs
escolhidas as faixas (70 px cada) ficavam encostadas no topo e o eixo de tempo
no rodapé, com um vão vazio no meio. O piso saiu da Tendência: o painel agora
tem 301 px com três TAGs, e o eixo fica logo abaixo da última faixa. O piso
continua na dispersão do refino, que sem ele desenharia pontos num quadrado de
80 px.

`apps/web/src/screens/processo/TrendStack.tsx`,
`apps/web/src/screens/processo/RefiningEffect.tsx`,
`apps/web/src/screens/processo/Malhas.tsx`,
`apps/web/src/screens/ProcessoScreen.tsx`,
`apps/web/src/ui/InstrumentRow.tsx`

### 3. Laboratório · a linha do valor do sensor virtual

A linha levava cinco peças numa coluna de 300 px: o número de 28 px, a unidade,
o `± 0,09`, a caixa "dentro da faixa" e o "último laudo HH:MM" encostado à
direita. O `±` quebrava em duas linhas e a caixa aparecia espremida. Nenhuma das
cinco encolhe sem perder sentido, então a hora do laudo — que é contexto, não
medição — desceu para a linha de baixo, junto do que já era texto explicativo. A
linha do valor ficou com `whitespace-nowrap` e as quatro peças que medem.

`apps/web/src/screens/laboratorio/SensorVirtual.tsx`

### 4. Laboratório · "o resto é ilustrativo" na legenda dos jumbos

Saiu. A legenda continua dizendo qual ensaio é medido ("LAB-1206 é medido") e
para aí: o selo "ilustrativo" já está em cada linha que o é, e o rodapé da tela
já explica a origem de cada dado.

Dois testes cobravam a frase inteira — `qualidade.spec.ts` e
`screens.test.tsx`. Nos dois a asserção foi trocada pela parte que continua
valendo (a tela nomeia o ensaio medido), e não removida. No teste de unidade ela
virou duas asserções, porque o casador de texto padrão do Testing Library só
olha os nós de texto diretos do elemento e a TAG vive num `span` dentro da
legenda.

`apps/web/src/screens/laboratorio/Jumbos.tsx`,
`apps/web/e2e/qualidade.spec.ts`, `apps/web/src/screens/screens.test.tsx`

### 5. Bobinas · o "66,5 km" em cima da barra rosa

Da marca dos 72 % em diante o rótulo corre por dentro da barra, ancorado no fim
dela. A barra escura aguenta; a rosa, não — quando a bobina tem trecho fora de
especificação no fim, o `bg-spec-out` fica embaixo do rótulo e o cinza sobre o
rosa desaparece.

Das duas saídas que o Felipe ofereceu (tirar o rótulo ou mudar a cor), foi a
segunda, com um detalhe a mais: o rótulo que corre por dentro ganhou fundo
próprio, da cor do painel, e assume a cor do fora de especificação quando a
bobina tem trecho fora. Ele deixa de depender do que está embaixo e passa a
dizer, na cor, que aquela bobina tem trecho fora.

Medido no caso que falhava, a bobina 4478 em 1.280: barra de 224 a 1027 px,
rótulo de 899 a 1021, trecho rosa de 954 a 1027 — sobrepostos. Depois da
correção o rótulo está em `rgb(228, 95, 176)` sobre `rgb(18, 22, 28)` opaco, em
vez de cinza sobre rosa.

`apps/web/src/screens/BobinasScreen.tsx`

### 6. Laboratório · o subtítulo de "Ensaios em atraso e na fila"

"tempo decorrido × prazo" era o `aside` do `Panel`. O título já come o cabeçalho
inteiro da coluna de 360 px, e a legenda quebrava em duas linhas atrás do "?".
Ela desceu para o rodapé do painel, onde tem a largura toda e fica ao lado das
barras que explica: "a barra é o tempo decorrido contra o prazo do ensaio". O
cabeçalho voltou a ser uma linha.

`apps/web/src/screens/LaboratorioScreen.tsx`

### O que a conferência deixou anotado e não mexeu

A sonda que mede texto cortado em silêncio achou, nas quatro telas em 1.280,
outras caixas com `truncate` — a legenda "clique para ver na carta" dos jumbos,
os nomes dos ensaios na coluna de 43 px do histórico de laudos, os detalhes das
pendências do Turno. Todas cortam **com** reticências, que é o que o
`largura.spec.ts` permite, e nenhuma é nome de variável. Ficam anotadas aqui
para o revisor decidir, e não foram mexidas: não estão nos seis pontos.

## As telas 5 a 8

Feitas, mas **não verificadas até o fim** — ver "Onde parei", abaixo.

### 5 Mancais

A tela tinha três painéis dividindo a coluna da direita: detalhe, sugestão e
mapa. Ou o mapa encolhia até não mostrar mais a máquina, ou a coluna rolava por
dentro. Agora ela tem a forma do protótipo: em cima, `#m-lista`, com a lista por
severidade e o detalhe `sticky` ao lado; embaixo, duas seções de largura
inteira, `#m-mapa` e `#m-disp`.

- **Três números no detalhe**, como o prompt pede. Faltava o primeiro: o painel
  abria com dois prazos ("daqui a quantos dias") e nenhum valor presente, e para
  saber em quanto o mancal está era preciso voltar à linha dele na lista. Os
  rótulos dos prazos encurtaram para "até a zona D" e "até 85 °C" — com três
  caixas dividindo a largura, "próximo limite de temperatura" quebrava em duas
  linhas e empurrava o número para fora.
- **Os três botões**: "Abrir nota" leva à nota aberta deste mancal, e fica
  desligado com o motivo no `title` quando não há (quem propõe uma é o cartão de
  sugestão, logo abaixo); "Ver na máquina" põe a câmera da tela de Máquina neste
  mancal, por um `openMachine` novo no `App`; "Histórico de rondas" leva à tela
  de Rondas.
- **Vibração × temperatura** (`Dispersao.tsx`), a seção que não existia: um ponto
  por mancal, com o canto "quente e vibrando" marcado. A lista ordena por
  vibração e mostra a temperatura ao lado; o que ela não mostra é a combinação,
  e são as duas subindo juntas que denunciam mancal prestes a travar.
- O nome do mancal deixou de cortar ("Primeira prensa · rolo …").

`apps/web/src/screens/MancaisScreen.tsx`,
`apps/web/src/screens/mancais/BearingDetail.tsx`,
`apps/web/src/screens/mancais/Dispersao.tsx`, `apps/web/src/App.tsx`

### 6 Rondas

- Índice da página e **troca de ronda no cabeçalho**, em segmentados com as
  horas. Ela só existia no pé da lista "Rondas do turno", na coluna da direita:
  quem queria a ronda das 12:00 rolava a página inteira. A lista continua
  trocando também.
- O detalhe do ponto virou `sticky`, como no Processo e nos Mancais.
- **Campo × online por ponto** (`rondas/CampoOnline.tsx`), a seção que faltava:
  um haltere por mancal, com a faixa cinza da diferença esperada
  (−3 ± 2 °C) ancorada na leitura de campo. Duas barras lado a lado mostram dois
  valores e deixam a diferença por conta de quem olha — que é o número que
  importa aqui; no haltere ela é o traço entre as bolinhas, e um traço mais
  longo que os vizinhos salta sem conta. Ponto sem TAG online aparece com a
  bolinha de campo e a razão escrita, em vez de sumir.
- "Rondas do turno" desceu para a seção `#r-hist`, de largura inteira.

`apps/web/src/screens/RondasScreen.tsx`,
`apps/web/src/screens/rondas/CampoOnline.tsx`

### 7 Notas

O quadro de cinco colunas e o detalhe já estavam de pé desde a Fase 3 (o
empilhamento abaixo de 1.500 px é decisão daquela fase e continua). A Fase 4
acrescentou o índice da página e a seção **Indicadores do mês**
(`notas/Indicadores.tsx`), com os três painéis do protótipo:

- **notas por semana, empilhadas por origem** — empilhadas porque a pergunta é
  "quantas por semana" e a origem é o detalhe de dentro da resposta; quatro
  barras lado a lado por semana dariam dezesseis barrinhas e nenhum total;
- **tempo até encerrar, mediana por prioridade** — mediana e não média, porque
  uma nota esquecida meio ano na fila puxa a média da prioridade inteira; e só
  notas encerradas na janela entram, com "nenhuma" escrito onde não houve;
- **equipamentos com mais notas**, com quantas ainda estão abertas.

A janela é corrida — os últimos 28 dias — e não "junho": o instantâneo de
demonstração não tem mês fechado, e um rótulo de mês sobre quatro dias de dados
seria mentira. Está escrito no `hint` da seção.

`apps/web/src/screens/NotasScreen.tsx`,
`apps/web/src/screens/notas/Indicadores.tsx`

### 8 Máquina

A cena dividia a tela com uma coluna de navegação de 200 px à esquerda, uma
barra de botões acima e um painel de 384 px à direita quando havia ativo
escolhido: numa tela de 1.280 px sobrava menos da metade para o 3D. A Fase 4
pede o contrário, e é o que o protótipo faz:

- a cena ocupa a largura inteira, com altura de janela;
- os enquadramentos viraram um **seletor no canto de cima à esquerda**;
- **Vapor, Pausar e "Abrir no simulador"** no canto oposto — o terceiro é novo,
  com um `openSimulador` no `App` que abre o simulador sem malha escolhida;
- a dica de manuseio embaixo, no meio;
- o painel do ativo escolhido **desceu para abaixo da cena**, que é como
  "sem painéis por cima" se resolve sem perder o painel;
- seção **Estado por seção** (`#mq-secoes`), dez cartões a partir de
  `sectionStates(alarmes)`, com o que está fora da faixa em cada seção; clicar
  foca a câmera.

Quatro das dez áreas — preparo, caixa de entrada, formação e prensas — não têm
enquadramento próprio na cena: o preparo fica fora da máquina e as outras três
ainda não foram modeladas em detalhe. O cartão delas leva à visão geral, e o
`title` diz isso em vez de fingir um enquadramento que não existe.

O `h1` "Máquina" continua: o `sem-api.spec.ts` o cobra, e o cabeçalho de tela é
regra do layout. O que a Fase 4 tirou de cima da cena foram os painéis.

`apps/web/src/screens/MaquinaScreen.tsx`, `apps/web/src/App.tsx`

## Decisões tomadas sozinho

- **"Nova nota" não entrou.** O protótipo tem o botão no cabeçalho da tela de
  Notas; o prompt da Fase 4 não o pede, e não há rota de criação de nota na API.
  Um botão que não cria nota é pior que a ausência dele. Fica para quando houver
  a rota.
- **Os nomes cortados fora dos seis pontos.** A tela de Replay de quebra mostra
  "Carga linear da prens…" no componente `Lanes`, que é compartilhado e vai ser
  retrabalhado nas Fases 6 e 7 (ele é o desenho do simulador). A correção vai
  junto com esse retrabalho, e não antes dele.

## O que o e2e pegou, e que eu não tinha visto

A suíte inteira acusou **5 falhas em 210**, todas da Fase 4 — e três delas são
defeitos de verdade que só aparecem numa largura, o que nenhuma conferência de
captura pegaria. Vale escrever o que cada uma era, porque o padrão se repete:
**a janela não é a régua do painel**.

### 1. Processo, 1280×720: o "×" do chip cortado em 7 px

`largura.spec.ts › 1280×720 › sem texto sobreposto ou cortado em processo`

O cabeçalho da Tendência passou a carregar as abas (correção nº 2 da revisão),
e a 1.280 px sobram **80 px** para a fila de TAGs — espaço para o "+3" e o
"+ TAG", e nada mais. A fila media isso certo e dizia "nenhuma cabe"; quem
estourava era um piso de uma TAG que existia no código, com o argumento de que
um cabeçalho só com "+3" não diz o que está no gráfico.

O piso saiu. Entre cortar um nome e não mostrá-lo, esta tela já tinha escolhido:
nome inteiro ou nome nenhum. E o argumento do piso não se sustenta na medida —
cada faixa do gráfico tem a TAG **e** o nome dela escritos ao lado do desenho
(`FIC-107 · Dosagem de cola AKD`), então o que está no gráfico continua dito.
Medido depois, a 1.920 px: `clientWidth` 333 px, peças de 71 / 71 / 71 / 27 /
47 px, três TAGs mostradas. A 1.280 px: 80 px, nenhuma, e zero cortes.

`apps/web/src/screens/processo/TrendStack.tsx`

### 2. Mancais, 1440×900: a miniatura 98 px fora do painel

`largura.spec.ts › 1440×900 › nenhum gráfico passa da borda do painel em mancais`

A grade da lista tem uma versão larga que pede **736 px** (656 px de colunas
mais os cinco vãos de 16 px) e usava o breakpoint `largo:`, que é de **janela**
de 1.440 px. Só que a lista divide a tela com o detalhe: a 1.440×900 o painel
tem **664 px**. A grade larga entrava num painel 72 px menor do que ela, e a
última coluna — a miniatura da vibração, de 100 px — saía 98 px pela borda.

Passou a ser consulta de contêiner: `@container` no corpo do painel e
`@min-[760px]:` na grade. Agora quem decide é a largura do painel, que é o que
de fato limita a grade, e o mesmo valor vale em qualquer janela. A 1.280 e a
1.366 a falha não aparecia porque ali o `largo:` nem entrava.

Medido depois, nos dois lados do corte — e medindo o CSS gerado, não só o
resultado, porque uma variante que o Tailwind não reconhecesse ficaria inerte e
a grade larga simplesmente nunca entraria, "passando" o teste por omissão:

| janela | corpo do painel | grade aplicada                                  |
| ------ | --------------- | ----------------------------------------------- |
| 1.920  | 855 px          | larga: 189,6 / 180 / 88 / 129,6 / 48 / 139,6 px |
| 1.440  | 615 px          | estreita: 133,5 / 130 / 72 / 97,5 / 40 / 101,5  |

A 1.920 a soma dá 774,8 px de colunas mais 80 px de vão = 855 px, a largura
exata do painel. O CSS tem `@container{container-type:inline-size}` e
`@container (min-width:760px){…}`, e o corpo do painel reporta
`container-type: inline-size`. Nada fora da borda em nenhuma das duas.

`apps/web/src/screens/MancaisScreen.tsx`

### 3. Mancais, 1920×1080: o mapa 2D cortado em 103 px

`rolagem.spec.ts › 1920×1080 › nada transborda a própria caixa em mancais`

O painel do mapa ficou com `h-[320px]`, com um comentário explicando por que
não podia ser `flex-1` (o painel pede a altura do conteúdo, o conteúdo mede a
altura do painel, e os dois se empurram — já teve canvas de 5.072 px aqui).

A altura fixa tem o mesmo defeito, por outro caminho: **o mapa é uma vista
lateral, e a altura dela sai da largura**. A 1.920 px o painel tem 1.767 px e o
desenho pede 353 px; sobravam 250 px depois do cabeçalho, e o lado do
acionamento ficava fora. A 1.280 px o mesmo desenho pede 250 px e caberia —
defeito só da tela larga.

Virou `min-h-[320px]`: a altura é a natural do desenho, com piso para a tela
estreita. E não oscila, porque o mapa achata o exagero vertical até o limite de
1,5× e aí a caixa medida é exatamente a altura que ele pediu — ponto fixo, não
laço. Medido depois, a 1.920: svg 1.767×353, caixa 353, nenhum transbordo.

`apps/web/src/screens/MancaisScreen.tsx`

### 4. Notas: dois painéis com o nome "Aberta" — correção do lado do teste

`manutencao.spec.ts › a nota aberta do mancal em zona D pede parada`

Os indicadores do mês trouxeram um painel chamado "Notas abertas por semana", e
`getByRole('region', { name: 'Aberta' })` passou a casar com ele também: *strict
mode violation*, dois acertos.

**Esta é a única correção do lado do teste, e está dita como tal.** O seletor
ganhou `exact: true` e aponta a coluna "Aberta" do quadro. As duas verificações
seguintes — que a coluna contém "CS23" e que os números estão em português —
continuam as mesmas, palavra por palavra. Nenhuma afirmação foi afrouxada.

`apps/web/e2e/manutencao.spec.ts`

### 5. Máquina, 1920×1080: o `page.evaluate` estourou os 90 s

`rolagem.spec.ts › 1920×1080 › nada rola por dentro da página em maquina`

Este não é defeito de layout: é carga. O teste não falhou numa medida, ele
**não chegou a medir** — o `page.evaluate` que varre a página expirou. O mesmo
teste a 1.280 px passa em 14,3 s; a 1.920 px levou **19,7 min** e morreu no
tempo limite. A cena 3D a 1.920 px, com WebGL em software e um worker só, come
a máquina inteira.

É exatamente o caso que o Felipe previu, e a suíte foi separada como combinado:

```
npm run test:e2e:sem-cena --workspace @mp1/web   # --grep-invert maquina
npm run test:e2e:cena --workspace @mp1/web       # --grep maquina
```

Os dois números estão na tabela abaixo.

**Um aviso sobre o relógio da corrida inteira:** o Playwright reportou 6,8 h,
mas isso não é a suíte — é a máquina dividida. A soma das durações que ele
mesmo imprime por teste dá **0,64 h**, e os dois testes de `maquina` respondem
por 22 min disso. As outras ~6 h são contenção: eu rodei builds, `vitest` e um
navegador nesta máquina enquanto a suíte corria. Quem for cronometrar a suíte
precisa rodá-la sozinha; o número que vale é a soma por teste, não o relógio.

## A verificação

| passo              | resultado                                            |
| ------------------ | ---------------------------------------------------- |
| `typecheck`        | verde                                                |
| `lint`             | verde                                                |
| `format:check`     | verde                                                |
| `test` (unidade)   | verde — 372 + 263 + 403, com 111 pulados             |
| `build`            | verde, 18,3 s (OneDrive pausado: sem EBUSY)          |
| `e2e` (tudo)       | 205 de 210 — as 5 falhas acima; 0,64 h de teste      |
| `e2e` sem cena     | **205 de 205, em 14,8 min**                          |
| `e2e` só cena      | **5 de 5, em 2,7 min**                               |
| capturas           | **18 de 18, em 2,2 min** — conferidas uma a uma      |

As três últimas linhas são da corrida final, depois da mudança da Tendência e
das duas correções que as capturas pegaram. Somadas, são as mesmas 210 da linha
de base da Fase 3, agora todas verdes.

A separação resolveu a falha nº 5 sem tocar em código: o `rolagem.spec › 1920×1080
› nada rola por dentro da página em maquina`, que na corrida inteira levou 19,7 min
e morreu nos 90 s, passa na metade da cena junto com os outros quatro. Eram cinco
testes de `maquina` nas 210 — `largura.spec` não tem essa tela na lista dele.

## A linha das TAGs da Tendência: a decisão e a mudança de seletor

Esta foi a única coisa da fase que eu não decidi sozinho, e ela está contada
inteira porque a parte dos testes é **mudança de seletor**, não de afirmação.

### O conflito

O ponto 2 da revisão mandou tirar o "Tendência" repetido, e a correção foi pôr
as abas dentro do título do painel — como no protótipo. As abas ocupam 165 px da
linha. A Fase 3 havia deixado três afirmações fixando, na mesma linha de 32 px,
um chip de TAG, o "+ TAG" e o grupo "Janela da tendência". Com as abas, são
cinco coisas e espaço para quatro:

| largura | fila de TAGs | preciso para 1 chip + "+N" + "+ TAG" | falta |
| ------- | ------------ | ------------------------------------ | ----- |
| 1.440   | 145 px       | 156 px                               | 11 px |
| 1.280   | 80 px        | 156 px                               | 76 px |

O código antigo escondia isso com um piso de "mostre sempre uma TAG": a 1.280 px
ele cortava o "×" de um chip em 7 px (a falha nº 1 do e2e), e a 1.440 px cortava
11 px, que passava por baixo da tolerância do detector. Tirar o piso tornou o
problema visível e derrubou dois testes de `tendencia.spec.ts` — o das TAGs na
linha do título e o `desenha arquivada`, que cai no ajudante `soComAsTres`: ele
conta o chip "Tirar X da tendência" para saber se a TAG já está na tendência, e
sem chip ele tentava adicioná-la de novo, num `select` que já não tem essa
opção. Os dois reproduzem isolados — não é carga.

Setenta e seis pixels não se ganham aparando rótulo, então eu parei e perguntei.

### A decisão do Felipe: seguir o protótipo

O cabeçalho fica com as abas, a janela (1 h / 8 h / 24 h / 7 d) e o "?". Os
chips e o "+ TAG" descem para **uma linha própria no topo do corpo do painel**,
com a largura inteira, quebrando linha se precisar, e com **todas** as TAGs
sempre visíveis — sem "+N".

Com a largura inteira, cabem. Medido depois, nas três larguras: cabeçalho de
26 px (uma linha), a linha das TAGs de 33 px (uma linha), os três chips inteiros
dentro dela, nada passando da borda do painel, zero rolagem horizontal e **zero
texto cortado em toda a tela de Processo**.

Isso apagou bastante código: a régua invisível que media as peças, a conta de
quantas cabem, o `ResizeObserver` e o botão "+N" com a lista dele. Tudo aquilo
existia para caber num espaço que não existe mais.

### O que mudou nos testes — lugar, não afirmação

Nenhuma afirmação saiu. Quatro testes passaram a procurar no lugar novo:

| antes                                                   | agora                                                        |
| ------------------------------------------------------- | ------------------------------------------------------------ |
| `header` → botão `/^Tirar /` visível                    | grupo `TAGs da tendência` → o mesmo botão                    |
| `header` → botão `+ TAG` visível                        | grupo `TAGs da tendência` → o mesmo botão                    |
| `header` → grupo `Janela da tendência`                  | **não mudou**: continua no cabeçalho                         |
| `header` de uma linha só (≤ 32 px)                      | **não mudou**                                                |
| nada vaza do painel (caixa do cabeçalho ≤ caixa painel) | o mesmo, medido na linha das TAGs, e agora também na direita |

Dois testes do mecanismo do "+N" viraram um: `as TAGs que não cabem viram "+N"`
e `em 1920 não sobra "+N"` eram as duas metades de uma afirmação só — *o que os
controles mostram bate com o que o painel desenha* (o que estava na linha mais o
que estava na lista do "+N" tinha de dar o número de gráficos). Com a lista
extinta, a afirmação é cobrada de uma vez, `chips === gráficos`, e agora nas
**duas** larguras, o que antes não era possível pedir. O teste novo ainda exige
que não exista nenhum "+N" sobrando e que cada chip esteja inteiro dentro da
linha — a verificação de corte que antes não havia.


## O que as capturas pegaram, e o e2e não

As 18 capturas (9 telas × 1920 e 1280) foram conferidas uma a uma contra
`reference/design/papertwin-layout-v2.html`. A Tendência saiu igual ao
protótipo nas duas larguras: cabeçalho de uma linha com as abas, a janela e o
"?", e a fila das TAGs logo abaixo, com a largura inteira do painel e os três
chips mais o "+ TAG" visíveis — inclusive a 1.280 px, onde antes cabia um só.

Duas coisas só aparecem quando se olha, e as duas são a 1.280 px. O detector de
texto cortado do `largura.spec` passou nas duas: ele cobra os **cabeçalhos de
painel**, e estas são legendas dentro do corpo. Nenhuma das duas é regressão da
fase — são decisões minhas de quando montei estas telas, e as duas fazem
exatamente o que o ponto 2 da revisão da Fase 3 proibiu.

**1. Mancais, cabeçalho da tabela.** `ISO 20816-3 · zonas A B C D` e
`temperatura · 85 / 95 °C` levavam `truncate`, e a 1.280 px liam
"ISO 20816-3 · zonas A …" e "temperatura…". O que o corte come é justamente a
parte que explica: até que zona vai a escala colorida, e qual é o limite da
temperatura. Agora o qualificador sai **inteiro**, em vez de pela metade:
abaixo de 760 px de painel ficam só "ISO 20816-3" e "temperatura". A régua é o
mesmo `@container` que decide se a lista e o detalhe ficam lado a lado — o
painel, não a janela, que é a lição da falha nº 1 desta fase.

**2. Rondas, linha do tempo da ronda.** A legenda de cada etapa passava por
`label.slice(0, 4) + '.'`, então as seis etapas liam "Pré-." e "Pós-." — que
não é abreviação, é a palavra partida, e as duas só se distinguem por uma
letra. Numa linha do tempo que existe para dizer por onde a ronda passou, isso
é o pior lugar possível para economizar espaço. A conta não precisava ser
feita: a 10 px "Pré-secagem" ocupa ~60 px e a etapa mais larga, "Preparo e
refino", ~85 px, enquanto a 1.280 px cada uma das seis tem ~93 px. O nome sai
inteiro, centrado, e quebra em duas linhas no que não couber.

A Simulação também corta nome a 1.280 px ("Velocidade da má…", "Gramatura ·
scan…", "Refugo da enro…"), e ali eu **não** mexi: é a tela 9, a única que
ainda está no layout antigo, e refazê-la é o trabalho das Fases 6 a 8. Fica
anotado para não se perder.

## Arquivos, por commit

Cinco commits, feitos depois da verificação verde. `Claude outputs/` fica fora —
não é da fase e não entra em commit nenhum. Os arquivos da Fase 5
(`packages/shared/`) também ficam fora daqui: são commits próprios dela.

**1. As regras de commit e os 6 pontos da revisão**

```
reference/MODO-CONTINUO.md
apps/web/src/screens/turno/Timeline.tsx
apps/web/src/screens/ProcessoScreen.tsx
apps/web/src/screens/processo/TrendStack.tsx
apps/web/src/screens/processo/RefiningEffect.tsx
apps/web/src/screens/processo/Malhas.tsx
apps/web/src/screens/laboratorio/SensorVirtual.tsx
apps/web/src/screens/laboratorio/Jumbos.tsx
apps/web/src/screens/LaboratorioScreen.tsx
apps/web/src/screens/BobinasScreen.tsx
apps/web/src/ui/InstrumentRow.tsx
```

**2. Telas 5 e 6 — Mancais e Rondas**

```
apps/web/src/screens/MancaisScreen.tsx
apps/web/src/screens/mancais/BearingDetail.tsx
apps/web/src/screens/mancais/Dispersao.tsx
apps/web/src/screens/RondasScreen.tsx
apps/web/src/screens/rondas/CampoOnline.tsx
```

**3. Telas 7 e 8 — Notas e Máquina, e as duas travessias**

```
apps/web/src/screens/NotasScreen.tsx
apps/web/src/screens/notas/Indicadores.tsx
apps/web/src/screens/MaquinaScreen.tsx
apps/web/src/App.tsx
apps/web/src/ui/help.ts
```

**4. Os testes no lugar novo, e o e2e separado por cena**

```
apps/web/src/screens/screens.test.tsx
apps/web/e2e/tendencia.spec.ts
apps/web/e2e/busca.spec.ts
apps/web/e2e/manutencao.spec.ts
apps/web/e2e/qualidade.spec.ts
apps/web/package.json
```

**5. O registro da fase**

```
reference/relatorio-fase-4.md
docs/progress.md
```
