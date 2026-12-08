# Acabamento depois da Fase 8

Sete itens pedidos depois de fechado o ciclo das Fases 0 a 8. Nenhum deles é
funcionalidade nova: são defeitos de tela que as capturas da Fase 8 mostraram,
um número errado no cabeçalho e a remoção do caminho morto que a Fase 6 deixou
registrado como pendência.

Tudo em `main`, **sem push**. As regras do modo contínuo valeram iguais:
verificação completa antes de commitar, capturas conferidas contra
`reference/design/papertwin-layout-v2.html`, até cinco commits, mensagem curta
em português sem prefixo de fase.

## 1. Mapa de propagação: a fila voltou a ser uma fila

O protótipo põe as nove seções **lado a lado**, da esquerda para a direita, na
ordem em que a folha as atravessa, apoiadas na linha do papel, com a frente de
propagação andando nessa linha e o eixo "Quando chega em cada seção" embaixo.
A Fase 6 tinha trocado isso por uma grade de duas ou três colunas, com a linha
do papel como uma barra de progresso solta depois dela.

A grade era um erro de leitura, não só de estilo. Numa grade de três colunas,
"Pré-secagem" aparece **à esquerda** de "Speed Sizer" na segunda linha, que é o
contrário do que a máquina faz; e a linha do papel, separada por um `gap` do
painel, deixava de ser o chão das caixas para virar um indicador abaixo delas.
O mapa existe para mostrar tempo morto andando por uma máquina, e uma tabela
não tem sentido de folha.

O que entrou:

- `ul` de nove itens com `flex-1 basis-0` e `min-w-0`, que reparte a largura em
  partes iguais seja qual for ela, sem consulta de mídia nenhuma — foi isto que
  tirou daqui o `@container` que a grade precisava;
- a linha do papel logo abaixo, no **mesmo** `div`, com um marcador por seção
  posicionado pela mesma estrutura de `flex` das caixas (e não por porcentagem),
  de modo que marcador e caixa ficam alinhados por construção;
- a frente de propagação como barra sobre essa linha, com a largura em `calc()`
  até o centro da última seção alcançada: `b·(i + ½) + vão·i`, com
  `b = (100% − 8·vão)/9`. É a única conta de geometria que sobrou, e o vão vive
  numa constante só (`GAP_PX` / `GAP`) para a classe e o `calc()` não
  discordarem;
- as pontas escritas — "celulose", "sentido da folha →", "bobina" —, que são o
  que faz a linha ser a folha e não uma barra de progresso.

Em 1.280 a fila continua uma só, com as caixas mostrando **só TAG e Δ**, um
sobre o outro. O nome por extenso e a unidade saíram da caixa: eles estão na
pilha de curvas logo abaixo e na barra da enroladeira ao lado, e numa caixa de
~55 px o que importa é onde e quanto.

### O que isso obrigou a mexer no layout

Com as laterais em 340 e 380 px, a coluna do meio tinha ~430 px a 1.280 — 40 px
por caixa, menos que uma TAG. O protótipo já previa isto na sua
`@media (max-width:1500px)`: laterais de 280 e 300 px. A tela passou a fazer o
mesmo, com o ponto de corte em `2xl` (1.536 px) em vez de 1.500, porque é um
ponto que o Tailwind já tem e ordena certo — entre 1.500 e 1.536 px não há nada
que valha um ponto de corte só dele.

Encolher as laterais não lhes custa nada: "Mudanças do cenário" tem um cartão
por mudança, tão largo quanto a coluna for, e a barra de especificação da
enroladeira é uma régua, que lê igual em 300 ou 380 px. Custou dois ajustes
pequenos, que estão nos itens 2 e 4.

## 2. Cartão de mudança: os botões de instante cabem

Os cinco botões de instante (`00:00` a `10:00`) estavam na mesma linha que o Δ.
Cinco botões de "00:00" ocupam uns 230 px e o cartão tem ~300 px de dentro, então
o Δ empurrava a fila e o **"10:00" saía pela borda direita do cartão**, nas duas
larguras — o cartão tem a mesma largura em 1.280 e em 1.920.

O Δ passou para a sua própria linha e a fila ganhou o cartão inteiro, com
`flex-wrap` para o caso de uma unidade mais longa entrar no catálogo depois. Em
1.280 a fila ocupa duas linhas; em 1.920, uma. Nas duas, inteira e dentro da
borda.

O "+ Adicionar" do cabeçalho do painel também quebrava em duas linhas na coluna
de 280 px, com a segunda passando por cima do "?". Ganhou `whitespace-nowrap` e
um corpo um ponto menor.

## 3. A frase de resultado

Como estava, no cenário 2 em 01:40:

> Com Velocidade da máquina em 1.300 m/min, a gramatura · scanner final cai
> 2,78 g/m² no pico (em 01:40) e a malha traz de volta, e passa 3 min fora de
> especificação (no cursor, -2,78), e a umidade final sobe 0,73 % no pico (em
> 00:50) e a malha traz de volta, e passa 1 min fora de especificação (no
> cursor, 0,45).

Como ficou:

> Com a velocidade da máquina em 1.300 m/min, a gramatura cai 2,78 g/m² no pico
> (em 01:40) e a malha traz de volta, com 3 min fora de especificação; a
> umidade final sobe 0,73 % e volta.

Cinco mudanças, cada uma com um motivo:

1. **Uma saída detalhada, a outra em resumo.** Com as duas no mesmo nível a
   frase passava de setenta palavras e quatro números por saída, que é mais do
   que alguém lê antes de saltar para a tabela. Agora a que mais se desviou leva
   a história inteira (pico, instante, malha, minutos fora) e a segunda vem como
   coda: nome, direção, tamanho e se voltou. Continuam sendo no máximo duas.
2. **O valor no cursor saiu.** Ele repetia, entre parênteses e em texto, o
   número que a barra da enroladeira mostra em posição no mesmo instante. Num
   parêntese dentro de uma oração ele lia-se como um segundo desvio em vez do
   mesmo visto noutro instante.
3. **O nome entra como se escreve no meio de uma frase**: em minúscula, com
   artigo, e sem a qualificação depois do ponto médio. "a gramatura · scanner
   final cai" faz tropeçar — o ponto médio não tem som, e a qualificação está na
   tabela, no mapa e na curva.
4. **O artigo é tabelado, não adivinhado.** `ARTIGOS` lista a primeira palavra
   de cada nome do catálogo do cenário, com o artigo dela, inclusive os plurais
   ("os sólidos") e os masculinos ("o curl", "o diferencial"). O que não estiver
   na lista sai **sem** artigo em vez de sair errado: uma regra por terminação
   erraria logo em "umidade" contra "diferencial", e um artigo errado numa frase
   em português chama mais atenção do que um artigo ausente.
5. **Sinal de menos de verdade.** O `-` que aparecia era o hífen do `Intl`.
   Onde a tela mostra um Δ, ela passou a usar `signedNum`, que já escrevia "−"
   (U+2212) e já apaga o sinal do zero arredondado. Entraram nisso o Δ do cartão
   de mudança, o dos acionamentos, o das caixas do mapa, os dois da enroladeira
   e o texto do pico da pilha de curvas.

Os testes acompanharam: a asserção do "no cursor" virou a contrária, e entraram
duas novas — uma que cobra o detalhe na primeira e o resumo na segunda, outra
que cobra o nome em minúscula e sem qualificação.

## 4. Papel na enroladeira: o marcador encosta, não sai

A posição já estava presa à régua (`Math.min`/`Math.max`), mas prender a
posição não bastava: o marcador é um disco de 10 px **centrado** no ponto
(`-translate-x-1/2`), então em 0 % metade dele ficava à esquerda da barra. Um
valor muito fora aparecia como um disco cortado pelo lado de fora — a tela
parecendo quebrada justamente quando tem a notícia mais importante para dar.

O deslocamento passou a ser proporcional: nenhum em 0 %, a largura toda em
100 %, interpolado no meio. É a mesma conta que o `-translate-x-1/2` fazia, só
que presa às duas pontas. Vale para o marcador e para o risco da base.

A conta da régua saiu do componente para `faixas.ts` como `naRegua`, que é a
única parte da barra que um teste cobra sem montar nada. Três testes novos: a
especificação no terço do meio, o marcador preso nas pontas com valores
absurdos, e uma faixa de largura zero sem `NaN`.

O cabeçalho do painel também mudou: "no instante do cursor" cortava em "no
instante d…" na coluna de 300 px, e virou `em 01:40` — o relógio diz mais em
menos espaço, e é o que se compara com a barra de reprodução logo acima. Os
nomes das propriedades passaram a quebrar em duas linhas em vez de cortar, e a
TAG não quebra, porque "AIC-" sobre "902" não é um identificador.

## 5. Cabeçalho em 1.280 sem "…"

A linha de contexto terminava em "malhas e…". Ela é `truncate` por desenho — é a
segunda coisa que cede no cabeçalho, depois do título —, então o conserto era
encurtar o que ela diz, não dar-lhe mais espaço.

Saiu a frase de abertura, "Mude uma ou várias variáveis e veja o efeito andar
pela máquina": ela é a mais longa e a menos informativa das quatro partes, e o
que ela diz os painéis logo abaixo mostram fazendo. Ficou:

```
1 mudança · 23 das 28 relações do modelo FOPDT · malhas em automático
```

Sessenta e nove caracteres contra cento e cinquenta. Cabe em 1.280 com folga, e
o número do fim — o modo das malhas, que muda o que a tela inteira mostra —
deixou de ser o que some.

A contagem "m usadas com fonte" não se perdeu: ela está no contexto do painel
"Relações usadas", em "n de 23 · m com fonte na pesquisa B", que é onde a lista
delas está.

## 6. "23 relações" × "27 relações": **o texto estava errado**

A pergunta era se o motor usava 27 e o texto estava errado, ou se faltavam 4.
**Era o texto.** Nenhuma relação falta.

A contagem, conferida no motor:

| conjunto | quantas | o que é |
| --- | --- | --- |
| `PROCESS_RELATIONS` | **28** | o que o modelo carrega |
| `scenarioRelations()` | **23** | o que o recorte do cenário usa |

As 27 da decisão 5.1 são as 26 do CSV da pesquisa mais a estimada
`AIC-901 → AIC-903`. A 28ª é a herdada `5d` (`PIC-712 → AIC-903`), que nasceu
**depois** daquela decisão, na Fase 1, quando a observação da relação 5 virou
uma linha explícita para o vapor do G6 mexer na umidade final.

A decisão 5.1 pedia, com estas palavras, "carregar as 27 e deixar o filtro de
cenário esconder as que não participam". É exatamente o que o motor faz. As
cinco que o recorte deixa de fora:

| relação | por que fica fora |
| --- | --- |
| `ZIC-205 → AIC-902` | zonada; a própria decisão manda guardá-la só no motor, porque a tela não mostra perfil CD |
| `JIC-101 → AIC-102` (16) | a saída `AIC-102` (°SR) não está no catálogo do cenário |
| `FIC-107 → LAB-1211` (17) | nem a entrada nem a saída estão no catálogo do cenário |
| `WIC-405 → AI-407` (18) | a entrada `WIC-405` não está no catálogo do cenário |
| `PIC-712 → AIC-903` (`5d`) | a entrada `PIC-712` não está no catálogo do cenário |

O defeito era o cabeçalho dizer "modelo FOPDT com 23 relações" sobre um número
que é o tamanho do **recorte**. Os dois números agora aparecem juntos e dizem
qual é qual: "23 das 28 relações do modelo FOPDT". O 28 vem de
`MODEL_RELATIONS`, exportado do motor com a explicação inteira ao lado, para que
a próxima pessoa que comparar os dois números encontre a resposta onde ela é
calculada.

Nada mudou no recorte nem no motor. Alargá-lo para 27 seria trazer três entradas
e duas saídas novas para a tela — uma decisão de produto, não de acabamento, e
contra o que a decisão 5.1 escolheu.

## 7. O caminho morto da previsão pela rede

Apagados:

- `apps/web/src/api/whatif.ts` (99 linhas)
- `apps/web/src/api/whatif-worker.ts` (47 linhas)
- `whatIf` da interface `DataGateway` e das duas implementações (`LIVE_GATEWAY`
  e `DEMO_ROUTES`)
- `fetchWhatIf` e o tipo `WhatIfResponse` em `apps/web/src/api/process.ts`

A rota `/process/what-if` do `apps/api` **fica**, como pedido, com os seus 557
testes intactos. `WhatIfChange` — o tipo da proposta de setpoint que viaja do
Simulador para o Processo — também fica: é outra coisa, e tem chamador.

### Quanto o pacote encolheu

Medido nesta máquina, em build de produção, com as mudanças de tela dos itens 1
a 6 já dentro dos dois lados (a build "antes" foi tirada depois delas, para que
a diferença seja só a remoção):

| pedaço | antes | depois |
| --- | --- | --- |
| `whatif-worker-*.js` | 75,2 kB | **deixou de existir** |
| `index-*.js` | 413,4 kB | 411,9 kB |
| total de JS em `dist/assets` | 2.400,5 kB | 2.323,8 kB |

**−76,7 kB**, ou −3,2 % do JS gerado. Os números são bytes crus; o `index`
depois gzipa em 119,2 kB.

Vale separar as duas parcelas, porque elas doem de formas diferentes:

- os **1,5 kB** do `index` são o que todo mundo baixava na primeira tela;
- os **75,2 kB** do worker eram um pedaço que o empacotador gerava, publicava e
  **ninguém pedia** — não pesavam no carregamento, pesavam no repositório, no
  deploy e na cabeça de quem lesse o código achando que havia dois caminhos.

### O teste que guardava isso ficou mais forte

`e-se.spec.ts` tinha um teste cobrando que o pedaço do worker não entrasse no
**carregamento inicial**. Com o worker apagado, essa asserção passaria sozinha —
um teste que não pode mais falhar não guarda nada.

Ele virou outro, e mais forte: durante o **uso** do Simulador (abrir a tela e
carregar um cenário pronto), nenhum pedido pode ter "whatif" no nome e nenhum
pode ir a `/process/what-if`. Se um dia a ida à rede voltar, é aqui que aparece.

## Verificação

Tudo rodado nesta máquina, com uma sessão só e nada disputando a porta 4173.

| passo | resultado |
| --- | --- |
| `npx tsc --noEmit` (web) | limpo |
| `npm run lint` | limpo |
| `npm run format:check` | limpo |
| `npm test` — `packages/shared` | 372 passaram, 111 pulados |
| `npm test` — `apps/web` | 338 passaram |
| `npm test` — `apps/api` | 557 passaram |
| `npm run build` | verde |
| `npm run -w apps/web test:e2e:sem-cena` | 211 passaram |
| `npm run -w apps/web test:e2e:cena` | 5 passaram |
| `npm run -w apps/web capturas` | 24 PNG em `docs/capturas/` |

A contagem de testes de unidade da web subiu de 333 para 338: saiu uma asserção
(a do "no cursor") e entraram seis (duas da frase, três da régua, uma do cursor
reescrita contra o mapa).

## Conferência das capturas contra o protótipo

Olhadas as 24, com atenção nas quatro do Simulador (`1280-simulacao`,
`1920-simulacao`, `1280-cenario2-01m40`, `1920-cenario2-01m40`), procurando
texto cortado, sobreposição e vão vazio.

**Os sete itens, conferidos na captura:**

1. Fila única nas duas larguras, apoiada na linha do papel, com a frente azul
   parando no marcador do QCS em 01:40 e o eixo de chegada embaixo. Sem grade.
2. "10:00" dentro da borda do cartão nas duas larguras.
3. A frase saiu palavra por palavra como pedida.
4. Em 01:40 a gramatura está em 72,22 com especificação 73,50–76,50: o marcador
   encosta na ponta esquerda da barra, inteiro, com a banda à direita dele.
5. A linha de contexto termina em "malhas em automático" em 1.280.
6. O cabeçalho diz "23 das 28 relações do modelo FOPDT".
7. Sem o worker, a build tem cinco pedaços de JS em vez de seis.

**O que a conferência achou e foi corrigido no caminho:** o "+ Adicionar"
quebrando sobre o "?" na coluna estreita, o "no instante d…" cortado no
cabeçalho da enroladeira, os nomes das propriedades e as TAGs quebrando juntos
na coluna de 300 px, e dois travessões empilhados numa caixa do mapa sem hora de
chegada e sem variável mexida — que se liam como um erro em vez de como "nada".

**O que ficou como está, de propósito:** em 1.280 os nomes das seções ocupam
duas ou três linhas dentro da caixa, com hifenização ("Pré-seca-gem"). O
protótipo faz o mesmo (ele parte o nome em duas linhas na mão); a alternativa
seria abreviar, e um nome abreviado numa caixa de 55 px é um nome que ninguém
reconhece. Há altura de sobra na caixa, então a quebra não esconde nada.

## Decisões tomadas sozinho

**A coda da segunda saída.** O exemplo que o Felipe deu mostra a primeira saída
com pico, instante e minutos fora, e a segunda só com direção, tamanho e "e
volta". Li isso como regra, e não como acaso daquele cenário: a saída de maior
desvio leva a história, a segunda vem resumida. Se a leitura certa for outra —
as duas no mesmo detalhe, só mais curtas —, é uma linha em `coda()`.

**O artigo tabelado.** "Com **a** velocidade da máquina" estava no exemplo mas
não na lista de regras. Implementei, porque sem artigo a frase não é português;
mas implementei com tabela e com queda silenciosa para "sem artigo", que é o
pior caso aceitável.

**`2xl` em vez de 1.500 px** como ponto de corte das colunas laterais, pelo
motivo no item 1.

**Não alarguei o recorte para 27 relações.** O item 6 dava duas saídas, e a
conferência mostrou que a que valia era a do texto. Trazer `FIC-107`, `WIC-405`,
`PIC-712`, `AIC-102` e `LAB-1211` para o catálogo do cenário mudaria o que a
tela oferece — é decisão de produto, e contraria a decisão 5.1.

## O que não foi tocado

- A rota `/process/what-if` do `apps/api`, como pedido.
- O vão abaixo do painel mais curto nas seções de dois painéis (item 3 das
  pendências do `relatorio-final.md`): continua sendo escolha registrada.
- `docs/notas-para-readme.md`, seção 17.3, que registra o tamanho do pacote:
  **precisa do número novo**, e o item 6 do "o que conferir antes de dar push"
  do `relatorio-final.md` já previa isto. Está atualizado neste ciclo.

## Os commits

Cinco, o máximo da regra. A lista foi tirada **antes** do último, porque um log
não contém o próprio hash — o de cima, quando o Felipe rodar o comando, será
"registro de alteracoes".

| hash | mensagem | o que leva |
| --- | --- | --- |
| `ce6178b` | caminho morto da previsao pela rede apagado do front | item 7: os dois arquivos, o `gateway`, o `fetchWhatIf` e o teste de ponta a ponta mais forte |
| `e213697` | mapa de propagacao numa fila so, com a frase de resultado mais curta | itens 1 e 3 |
| `2f86e16` | marcador da enroladeira preso na barra e botoes de instante dentro do cartao | itens 4 e 2, com `naRegua` e os testes dela |
| `cbbbaa9` | cabecalho do simulador diz 23 do recorte de 28 relacoes do modelo | itens 6 e 5, mais as colunas laterais que a fila precisava |
| — | registro de alteracoes | este arquivo, `docs/progress.md` e a seção 17 das notas |

**Dois arquivos levaram mudanças de dois itens**, porque `git add` é por caminho
e não dá para partir um arquivo em dois commits:

- `screens.test.tsx` foi no primeiro: tirar o `whatIf: nunca` **tinha** de
  acompanhar a remoção do `gateway`, ou o arquivo não compila. A reescrita da
  asserção do cursor, que é do item 3, foi junto — ela não depende da frase
  nova, então o commit fica verde mesmo assim.
- `Propagacao.tsx` prendeu os itens 1 e 3 no mesmo commit: é ele que chama
  `fraseDoCenario`, e a chamada perdeu um argumento. Separá-los deixaria um dos
  dois commits sem compilar.

## O que conferir antes de dar push

1. **O autor de todos os commits**, e que nenhum mencione o Claude:

   ```
   git log origin/main..main --format='%h %an <%ae>%n%B' | grep -iE 'claude|co-authored|generated with'
   ```

   Tem de voltar vazio. Conferi depois de cada um, mas isso confere o lote.

2. **O Simulador, à mão.** Vale abrir `#simulacao` em 1.280 e em 1.920, clicar
   no segundo cartão ("Subir a velocidade para 1.300 m/min") e ver a frente de
   propagação andar pela linha do papel até o marcador do QCS ficar vermelho.
   As capturas `docs/capturas/*-cenario2-*.png` mostram os três instantes.

3. **O número do pacote no README**, se mais alguma coisa entrar antes do push:
   a seção 17.3 das notas está com os números desta build.

---

# Segunda rodada: duas correções sobre o acabamento

## 8. O marcador da enroladeira: **a régua é que estava invisível**

O ponto da gramatura continuava parecendo fora da barra no cenário 2, nas duas
larguras. A hipótese do Felipe era posicionamento relativo ao contêiner errado.
Não era: a conta e o contêiner estavam certos, e o marcador sempre esteve
dentro do seu elemento. **O que não aparecia era a régua.**

A régua tem três camadas: um traço de 2 px de ponta a ponta (`bg-line2`), a
banda da especificação por cima dele (`bg-band`, do 25 % ao 75 %) e o marcador.
`--color-line2` **não existe no tema**, e no Tailwind v4 uma classe de cor sem
variável de tema não gera nada — em silêncio. Então o traço de ponta a ponta
não era desenhado, e a única coisa que se via era a banda, no meio. Um marcador
em 3,7 % — correto, porque 72,22 g/m² está abaixo de uma faixa que começa em
73,50 — caía num pedaço de régua invisível, e lia-se como ponto solto fora da
barra.

### Não era só `line2`

Varri o resto: `--color-line2` e `--color-panel2` são usados em **19 lugares**
nos quatro painéis do Simulador (`bg-panel2` nos cartões de mudança e na barra
de reprodução, `border-line2` nos botões e nas bordas de dentro, `bg-line2` na
linha do papel e na régua), e nenhum dos dois estava declarado. Tudo isso saía
sem cor desde as Fases 6 e 7.

Os dois entraram no `@theme`, com os valores do protótipo levantados para a
nossa base: `--color-panel2: #161b23` e `--color-line2: #2a3340`.

### E um teste para a terceira vez não existir

É a **segunda** vez que esta falha chega à tela: a primeira foi
`--color-violet`, na Fase 6, consertada na Fase 7. Nenhuma ferramenta a pega —
o TypeScript não vê classes, o ESLint não vê classes, a build não reclama e um
teste de render passa, porque o elemento existe, só não tem cor.

`apps/web/src/ui/tema.test.ts` passou a varrer o código. Ele não tenta adivinhar
quais classes são cor — isso exigiria rodar o Tailwind. Ele olha só para o que
**se parece com uma cor do tema e não é uma delas**: `panel2` sobre `panel`,
`line2` sobre `line`. É exatamente a forma que o erro toma, alguém inventando a
variação de uma cor que já existe. E confere à parte os `var(--color-…)`
escritos à mão no TSX, que é por onde o violeta entrou.

Conferi que ele falha de verdade: tirando as duas variáveis do tema, ele acusa
os sete pares arquivo/cor, nomeando cada um.

### O teste que o Felipe pediu

`simulador.spec.ts` ganhou, nas duas larguras, no cenário 2 em 01:40 (o pico,
com a gramatura fora da faixa e encostada na ponta): para cada uma das nove
propriedades finais, o marcador do valor e o risco da base ficam dentro da
régua **nos quatro lados**, medido no DOM pintado, com meio pixel de tolerância.
O teste começa cobrando que o QCS esteja mesmo fora de especificação, para não
estar medindo o caso fácil.

Os marcadores ganharam `data-marca="valor"` e `data-marca="base"`, e a régua
`data-regua="<TAG>"`: o teste precisa de um nome estável para apontar, e uma
classe de estilo não é um — ela muda quando a cor muda.

Este teste cobre a correção da primeira rodada (o disco centrado que sobrava
meia largura na ponta). A falha desta rodada era de cor, e quem a cobre é o
`tema.test.ts`.

## 9. Mapa em 1280: nomes partidos onde se partem

`hyphens-auto` quebrava no meio da palavra: "Pre-paro", "Pré-seca-gem",
"Caixa e forma-ção". Hifenização automática está certa num parágrafo e errada
num rótulo de 50 px, que se lê de relance ou não se lê.

O catálogo (`SECOES_DO_MAPA`) ganhou `titulo`, o nome já partido em duas linhas
inteiras, e a caixa usa `whitespace-nowrap` para o navegador não ter o que
decidir:

| seção | linha 1 | linha 2 |
| --- | --- | --- |
| preparo | Preparo | |
| formação | Caixa e | formação |
| prensas | Prensas | |
| pré-secagem | Pré- | secagem |
| speed sizer | Speed | Sizer |
| pós-secagem | Pós- | secagem |
| calandra | Calandra | |
| qcs | QCS | enroladeira |
| laboratório | Lab. | |

Onde o nome já tem hífen de composição ("Pré-secagem", "Pós-secagem"), a quebra
usa esse hífen: ele é parte da palavra, não uma hifenização.

**`Laboratório` é a exceção, e vale dizer por quê.** São 49 px a 9 px de corpo
contra ~50 px úteis de caixa, e é uma palavra só — não há onde parti-la sem
hifenizar, que é justamente o que saiu. Vai como **"Lab."**, que é como a trilha
lateral já chama aquela tela: abreviatura que esta casa já usa, não uma
inventada aqui. O nome inteiro ficou no `aria-label` e no `title` do botão, então
leitor de tela e mouse continuam dizendo "Laboratório". Em 1.920 caberia
inteiro; fica "Lab." nas duas larguras, porque um rótulo que muda de nome com a
largura da janela é pior que um rótulo curto.

Para tudo caber, o vão entre caixas passou de 6 para 4 px e a caixa perdeu 2 px
de cada lado — a caixa foi de 54 para 56 px, e o texto de 44 para 50. A folga do
pior caso ("enroladeira", 49 px) é de **um pixel**, e é por isso que ela virou
teste: se uma fonte mudar e o pixel sumir, cai no `simulador.spec.ts`, que
agora também cobra que nenhum nome de seção saia cortado, nas duas larguras.

O corpo do nome é 9 px na caixa estreita e 11 px quando o painel passa de
800 px, por `@container` — a régua é o painel, que tem 576 px a 1.280 e ~1.060 a
1.920, e a janela não diria isso.

## Verificação da segunda rodada

| passo | resultado |
| --- | --- |
| `npx tsc --noEmit` (web) | limpo |
| `npm run lint` | limpo |
| `npm run format:check` | limpo |
| `npm test` — `packages/shared` | 372 passaram, 111 pulados |
| `npm test` — `apps/web` | 341 passaram |
| `npm test` — `apps/api` | 557 passaram |
| `npm run build` | verde |
| `npm run -w apps/web test:e2e:sem-cena` | **215 passaram** |
| `npm run -w apps/web test:e2e:cena` | 5 passaram |
| `npm run -w apps/web capturas` | 24 PNG em `docs/capturas/` |

A web foi de 338 para 341 testes (os três de `tema.test.ts`) e o e2e sem cena
de 211 para 215 (os dois novos, nas duas larguras).

## Conferência da segunda rodada

Conferidas as quatro capturas do Simulador contra o protótipo, com recorte
ampliado na régua da gramatura e na fila do mapa.

- A régua aparece de ponta a ponta, com a banda da especificação no meio, o
  risco da base e o marcador **sobre** o traço, encostado na ponta esquerda —
  que é onde 72,22 g/m² tem de ficar numa faixa que começa em 73,50.
- Os nove nomes vêm em duas linhas inteiras, sem hífen inventado em lugar
  nenhum, nas duas larguras.
- Os cartões de mudança e a barra de reprodução ganharam o fundo e as bordas
  que `panel2` e `line2` deviam ter dado desde a Fase 6 — é mudança visual em
  quatro painéis, e foi conferida: a tela ficou com os tons do protótipo, sem
  nada escurecer ou perder contraste.
- **Um resto, registrado:** "QCS"/"enroladeira" fica a um pixel da borda
  direita da caixa em 1.280. É o pior caso da fila e está medido por teste;
  mais folga só encurtando o nome, e "enroladeira" foi o que o Felipe pediu.

## Os commits da segunda rodada

| hash | mensagem | o que leva |
| --- | --- | --- |
| `6cc17c4` | cores que faltavam no tema: segundo tom de painel e de linha | `index.css` e `ui/tema.test.ts` |
| `c07213d` | nomes das secoes do mapa partidos em duas linhas inteiras | `cenario.ts` e `Propagacao.tsx` |
| `a18ae1f` | teste que mede o marcador da enroladeira dentro da regua | `Enroladeira.tsx` e `simulador.spec.ts` |
| — | registro de alteracoes | este arquivo, `relatorio-final.md` e `docs/progress.md` |

# Terceira rodada: o que apareceu com a API no ar

Três defeitos que o instantâneo recém-gerado não mostrava e o site com a API no
ar mostrou. O primeiro é um só defeito em dois lugares, e é o que importa.

## 10. Série desenhada fora da área do gráfico

### O que estava acontecendo

Na Tendência do Processo a linha de cada faixa começava na borda esquerda do
painel e riscava o nome da variável; no Turno a linha de velocidade atravessava
a coluna dos rótulos até a borda. Medido no DOM, com o instantâneo: o `path`
começava em **x = −570** num desenho cuja área começa em 0.

### A causa, que é de dado e não de desenho

A rota de tendência devolve `before`: a última amostra arquivada **antes** do
começo da janela. Ela existe por um bom motivo — o historiador só grava quando
o valor muda, então uma TAG parada há seis horas abriria uma janela de uma hora
vazia, e `before` é o que diz "o valor era este, e continuou sendo".

O instante dela, porém, é o instante real do arquivo. No instantâneo, `before`
está **2 h 46 min** antes do começo da janela de 4 h. Quem desenha mapeia tempo
em x com o domínio da janela; um ponto anterior ao domínio dá x negativo.

Não aparecia antes por dois motivos somados. O desenho só escapa onde o SVG é
`overflow-visible` — e são três, de propósito, porque os rótulos de marca ficam
acima do retângulo. E a API recém-subida tem menos arquivo do que a janela
pedida (o teto de retomada é de 4 h), então não existe `before` nenhum: o
defeito nasce justamente quando a simulação acumula mais histórico do que a
janela, que é o estado de quem deixa o servidor de pé.

### O conserto, na origem

`seriesOf` (`ui/chart/series.ts`) é por onde todo ponto de série passa, nas oito
telas que desenham tendência. É lá que o recorte entra, e não em cada gráfico:

- nenhum ponto fora de `[trend.from, max(trend.to, leitura)]`;
- o ponto de fora não é jogado fora — o segmento que atravessa a borda ganha um
  ponto **nela**, com o valor interpolado. A linha continua começando colada na
  borda esquerda, e não no meio do gráfico, que era a razão de `before` existir.

O valor na borda é o mesmo que `valueAt` responderia ali: o desenho e a leitura
do cursor não discordam. Isso está cobrado por teste.

De quebra, a conta da produção do turno ficou mais honesta: `coveredFrom` lia o
instante de `before` como "de quando o arquivo vale", e agora lê a borda da
janela — que é a verdade quando existe amostra anterior.

### E o `clipPath`, que é o cinto

Os três desenhos `overflow-visible` — as faixas da Tendência, a velocidade e a
produção do Turno — passaram a recortar a série num `clipPath` da área. A conta
corrigida já basta; o recorte é o que garante que o próximo erro de domínio
fique dentro da moldura em vez de atravessar o painel.

**Uma diferença do que foi pedido, e a razão.** O pedido era `clipPath` em
todos os gráficos que usam esse cálculo. Os outros cinco (`RefiningEffect`,
`SensorVirtual`, `BearingDetail`, `SignalChart`, `Linha` da quebra) já estão
recortados: o `<svg>` externo recorta no próprio retângulo por padrão, e a
largura dele **é** a área do gráfico. Pôr `clipPath` neles seria código que não
muda pixel nenhum. Se algum deles ganhar `overflow-visible` um dia, ganha o
recorte junto.

### Os testes

- **unidade** (`ui/chart/series.test.ts`, 10 casos): nenhum ponto antes do
  começo da janela mesmo com `before` seis horas atrás; nenhum x negativo com a
  mesma conta que os gráficos usam; a linha começa na borda; o valor na borda é
  o da leitura; o segmento que atravessa a janela inteira é preso nas duas
  pontas; série inteira fora não desenha nada.
- **ponta a ponta** (`e2e/janela.spec.ts`): mede no DOM, nas duas larguras, que
  nenhum `path` de série ultrapassa a área do seu `<svg>` em nenhum dos quatro
  lados, na Tendência e no Turno.

O e2e roda no modo de demonstração de propósito: lá a condição é garantida e
sempre a mesma (janela de 4 h, `before` quase três horas antes). Com a API no ar
ela depende de há quanto tempo o servidor está de pé — um teste assim passa
verde no CI e vermelho na mesa de quem usa. O primeiro caso do arquivo confere
que o instantâneo **tem** mesmo mais arquivo do que a janela que declara; sem
ele, os outros poderiam passar sem medir nada.

**Conferido que o teste pega o defeito:** com os quatro arquivos do conserto
guardados de lado e o resto igual, os seis casos de medição falham; com eles,
passam.

## 11. Turno: o "≤1.000" é da velocidade, e a faixa dela encolheu

O rótulo é a última marca do eixo da **velocidade** — o "≤" diz que abaixo dali
a linha encosta no fundo em vez de continuar descendo. Ele parecia solto porque
estava no meio de um vazio: a escala da velocidade vai do máximo do catálogo até
três faixas abaixo do mínimo, para a queda de uma quebra caber inteira, e com a
máquina em regime a linha mora no terço de cima. Eram 100 px de nada entre a
linha e a faixa da produção, com o rótulo do piso caindo a 23 px do "420" — dois
números alinhados à direita com pouco ar entre eles leem-se como uma coluna só.

- a faixa da velocidade foi de 160 px para **128**: é a mesma escala, mais
  curta, e as três marcas de cima ficam com 21 px entre elas, que é onde um
  número de 11 px ainda respira;
- o vão entre as duas faixas foi de 16 px para **26**: o rótulo do piso precisa
  de mais ar até a faixa de baixo do que até a sua própria linha de base;
- o "≤1.000" ficou a **33 px** do "420", colado na linha de base da velocidade,
  que é desenhada e se vê.

No total o desenho ficou 22 px mais baixo. Ticks normais na produção não eram a
saída: o rótulo nunca foi da produção.

## 12. Turno: um rótulo por bobina

### Por que havia três no mesmo ponto

A faixa desenhava cada bobina de `startedAt` a `endedAt`, presos à janela. Quem
começou antes do início da janela vai parar no mesmo lugar — a borda esquerda —
e o rótulo fica no começo da pastilha. Na captura saía `44785 · rebaixada`, que
são três rótulos impressos um sobre o outro.

Três bobinas chegavam à borda porque **uma delas não tem fim**: o instantâneo
tem a 4478 aberta no turno A e a 4489 aberta no turno B. Uma bobina sem
`endedAt` era desenhada até agora, e a do turno A atravessava o turno inteiro
por baixo de todas as outras.

### A regra nova

Uma bobina termina **onde a seguinte começa**. É o que a enroladeira faz: o
papel não para entre uma e outra, a troca é o fim de uma e o começo da próxima.
Só a última da fila fica em formação até agora — e aí "aberta" quer dizer aberta
mesmo. Com isso duas pastilhas nunca ocupam o mesmo instante.

A conta é `faixasDeBobina`, em `turno/derive.ts`, com cinco casos de teste.

### Duas medidas a mais, que o teste cobrou

- **A lasca não leva rótulo.** A bobina que começou antes da janela aparece como
  uma lasca de poucos pixels; abaixo de 30 px o que cabe não é um número
  cortado, é um pedaço de algarismo encostado na borda, que à distância se lê
  como parte do rótulo vizinho. A pastilha continua ali, clicável, e o `title`
  continua dizendo qual bobina é.
- **O recuo do texto sai junto com o rótulo.** `px-1.5` são 12 px somados, e
  numa caixa `border-box` eles são o **piso** da largura: a lasca de 6 px saía
  com 14 e cobria a vizinha. O piso da pastilha também caiu de 4 px para 2.

Sem isso o e2e das pastilhas continuava vermelho — foi ele que achou os 14 px.

### Nota sobre o dado

Deixar uma bobina aberta ao virar o turno é da API, não da tela: a 4478 está
assim no instantâneo e a tela de agora sabe conviver com isso. Fica registrado
como coisa para olhar no lado do servidor, não como pendência desta rodada.

## Verificação da terceira rodada

| passo | resultado |
| --- | --- |
| `npm run typecheck` | limpo |
| `npm run lint` | limpo |
| `npm run format:check` | limpo |
| `npm test` — `packages/shared` | 372 passaram, 111 pulados |
| `npm test` — `apps/web` | **357 passaram** |
| `npm test` — `apps/api` | 557 passaram |
| `npm run build` | verde |
| `npm run -w apps/web test:e2e:sem-cena` | **222 passaram** |
| `npm run -w apps/web test:e2e:cena` | 5 passaram |
| `npm run -w apps/web capturas` | 24 casos, **28 PNG** em `docs/capturas/` |

A web foi de 341 para 357 testes: dez de `ui/chart/series.test.ts` e seis de
`faixasDeBobina`. O e2e sem cena foi de 215 para 222: os seis de `janela.spec.ts`
nas duas larguras mais o caso que confere a condição no instantâneo. As capturas
foram de 24 para 28 PNG — Turno e Processo passaram a sair também no
instantâneo.

Tudo com a API local no ar, a mesma que estava de pé desde a manhã, com mais
arquivo do que qualquer janela das telas. É a condição em que os defeitos
apareceram.

## Conferência da terceira rodada

Conferidas as capturas do Turno e do Processo nas duas larguras e **nas duas
fontes** — API no ar e instantâneo —, com recorte ampliado na coluna dos
rótulos e na faixa de bobinas.

- Nenhuma linha passa da área do gráfico em nenhuma das oito capturas. A
  Tendência começa colada na borda esquerda do desenho, e o nome da variável
  está limpo.
- O "≤1.000" está dentro da faixa da velocidade, sobre a linha de base dela, e
  não encosta mais no "420".
- A faixa de bobinas tem um rótulo por pastilha nas duas fontes. No
  instantâneo, a lasca da 4484 — que começou 50 min antes do turno e entra 3
  min nele — aparece como um traço de 7 px sem rótulo, antes da 4485.
- O painel do Turno ficou 22 px mais baixo; nada abaixo dele mudou de lugar
  além disso, e a página continua rolando igual.

## Os commits da terceira rodada

| hash | mensagem | o que leva |
| --- | --- | --- |
| — | serie de tendencia recortada na janela do grafico | `ui/chart/series.ts` e o teste novo |
| — | tendencia do processo recorta a serie na area do grafico | `TrendStack.tsx` |
| — | faixa da velocidade menor e um rotulo por bobina no turno | `Timeline.tsx`, `turno/derive.ts`, `derive.test.ts` |
| — | teste da serie dentro da area e capturas do instantaneo | `e2e/janela.spec.ts` e `e2e/capturas.spec.ts` |
| — | registro de alteracoes | este arquivo, `relatorio-final.md` e `docs/progress.md` |
