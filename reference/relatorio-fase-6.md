# Fase 6 — tela do Simulador, parte de cima

A barra de reprodução, as três colunas e o mapa de propagação. É a fase em que
o motor que a Fase 5 escreveu vira tela.

## A mudança que manda em todas as outras

A tela pedia a previsão à API e esperava a resposta, com 320 ms de espera desde
a última mexida para não disparar trinta pedidos enquanto alguém arrastava um
controle. Agora ela não pede nada: `runScenario` roda no navegador, dentro de um
`useMemo`, e o cenário inteiro — 361 instantes de cada uma das 28 séries, no
horizonte de 30 min — existe antes de a barra andar o primeiro quadro.

Isso não é troca de encanamento. É o que torna a fase possível:

- **A barra de reprodução.** Um cursor que precisasse de uma ida à rede por
  posição não seria uma barra de reprodução, seria uma fila.
- **O controle que recalcula ao vivo.** Não há mais o que debouncear: cada passo
  do controle deslizante recalcula o cenário inteiro dentro do mesmo quadro.
- **Os números que acompanham o cursor.** Ler a gramatura em 03:04 é indexar um
  vetor que já está na memória.

O `gateway` saiu da assinatura da tela. Esta é a única tela do aplicativo que
não depende de fonte de dados nenhuma: ela funciona igual com API, com
instantâneo e sem nada.

## As três colunas

Elas respondem a três perguntas, nesta ordem: **o que eu mexi**, **por onde isso
anda e quando chega**, e **o que isso faz com o papel**. A do meio é a maior
porque é a única que não cabe em números; a da direita é a que paga a conta.

### Mudanças do cenário

Um cartão por mudança, e a cor é o tipo, porque o tipo muda o que a mudança
significa. Violeta é **setpoint** (uma ordem ao controle), azul é **atuador** (a
mão na válvula, por cima do controle), âmbar é **perturbação** (entra no
processo e ninguém controla). As três produzem curvas parecidas e querem dizer
coisas diferentes; mostrá-las iguais seria o cenário mentindo.

**O que não se pode escolher diz por quê.** Em automático, a MV de uma malha é
saída do controle, não escolha de quem simula — deixar escolhê-la daria um
cenário que o motor não pode honrar, porque a malha escreveria por cima no
primeiro passo. O seletor a desabilita **com o motivo ao lado** ("a malha
Gramatura MD escreve nesta saída enquanto estiver em automático") em vez de
escondê-la. Esconder faria parecer que a variável não existe; o motivo ensina
como o simulador funciona e aponta a saída, que é passar as malhas para manual.

**O cartão tracejado.** Em automático, metade do que acontece é a malha
corrigindo, e sem isto essa metade seria invisível: a tela mostraria a
perturbação entrando e a saída voltando ao lugar, sem dizer quem a trouxe. O
tracejado diz que aquilo não é escolha de ninguém — é consequência, desenhada ao
lado das escolhas, com a curva da MV e o valor no cursor.

### Mapa de propagação

É a tela inteira numa figura. O simulador não existe para dizer "a gramatura cai
1,11 g/m²" — isso um número dizia melhor. Ele existe para dizer que ela cai
**daqui a 45 s**, que até lá a prensa já mudou, e que o papel que está passando
agora pela calandra ainda é o de antes.

**As três cores não são uma escala.** "Mexeu", "efeito chegou" e "fora de
especificação" respondem a perguntas diferentes — o que você fez, o que o modelo
propagou, e o que isso custa — e uma seção pode ser as três ao mesmo tempo.
Quando é, a borda mostra a mais grave na ordem da legenda, e não uma mistura:
uma borda de cor média não seria lida como nada.

**O tempo de chegada é tempo morto de verdade.** Ele sai de
`analysis[tag].arrivalS`, medido na série integrada: é a soma dos atrasos das
relações que o efeito percorreu. Não é uma animação com um atraso escolhido para
ficar bonito — e por isso ele pode ser desencontrado, com uma seção perto da
mudança recebendo depois de uma longe, se o caminho até ela passar por uma
relação lenta.

**Os acionamentos são faixa, e não caixa.** A velocidade é a mesma em toda a
máquina por construção, e uma mudança nela chega a todo lugar ao mesmo tempo.
Numa caixa ao lado das outras ela seria um lugar; na faixa, ela é o chão por
onde as outras andam.

### Papel na enroladeira

A coluna que responde "e daí?". Ela não repete variável de processo nenhuma: só
produção, minutos fora de especificação, tempo até estabilizar e as propriedades
finais, cada uma com a barra de especificação, a base, o valor no cursor e o Δ.

**Fora de especificação é a união, e não a soma.** Duas propriedades fora ao
mesmo tempo são o mesmo papel ruim passando uma vez, não duas. Somar os segundos
de cada uma contaria o mesmo metro de papel tantas vezes quantas as propriedades
que erraram, e um cenário que desalinha tudo de uma vez mostraria um refugo
maior que o horizonte.

**A régua é mais larga que a especificação.** Meia faixa de folga de cada lado:
uma barra que terminasse nos limites não teria onde desenhar um valor que saiu —
ele encostaria na ponta e todo desvio fora pareceria do mesmo tamanho.

## Decisões tomadas sozinho

**A rolagem.** O protótipo rola dentro do painel das mudanças
(`overflow:auto`) e dá a `.simfold` uma altura fixa de `100vh` menos os
cabeçalhos. Aqui não: a regra do layout novo é que só a página rola, e o e2e
falha se um elemento dentro de `.page` tiver rolagem própria. A coluna cresce com
o conteúdo e a página rola. Isso também resolve 1.280×720, onde `100vh` menos os
cabeçalhos não deixaria altura para caixa nenhuma.

**A barra não usa a superfície de painel.** `border-line` com `bg-panel` é a
assinatura de um bloco, e todo bloco passa por `Panel`, com título e "?" — há um
teste que cobra isso. A barra não é um bloco: é um comando que vale para os três
painéis de baixo, e com cara de painel pareceria o primeiro deles. Ela usa a
superfície interna, `bg-panel2`.

**O espaço reproduz e pausa, menos onde o espaço é texto.** A checagem é pelo
elemento com foco, porque o foco é a única fonte que não mente sobre onde a tecla
ia parar. Saem do caminho: campos de texto, `textarea`, conteúdo editável, o
controle deslizante — e **qualquer botão**, senão quem chega de teclado até
"Manual" e aperta espaço dá play em vez de trocar o modo.

**O relógio anda em tempo de verdade, não de quadro em quadro.** Somar um passo
fixo por quadro amarraria a duração da reprodução à taxa de quadros: a mesma
simulação de 30 min levaria o dobro num monitor de 30 Hz.

**Encurtar o horizonte puxa o cursor junto.** Quem está em 28:00 e troca para
10 min ficaria apontando para um instante que o resultado novo não tem, e toda
leitura "no cursor" cairia no último ponto sem dizer por quê.

**A frase conta duas saídas, não doze.** O cenário alcança doze, e uma frase com
doze números é a tabela de baixo escrita pior. As duas são as de maior desvio
**medido na faixa de especificação de cada uma**, que é a única régua em que
0,3 g/m² e 0,2 % são comparáveis. E ela conta o **pico**, não o valor final: em
automático a malha devolve quase tudo, e uma frase que lesse só o fim diria "não
muda nada" sobre uma perturbação que jogou a umidade para fora da faixa por três
minutos — que é exatamente o papel que vira refugo.

**"A malha traz de volta" tem critério.** Vale quando o desvio no fim é menos de
um quinto do pico. Sem limiar, qualquer recuo de um por cento viraria "traz de
volta", e a frase estaria dizendo que a malha resolveu o que ela mal começou a
corrigir.

## Os dois pontos da revisão

Antes de commitar a fase, dois pontos vieram da conferência das capturas. Os dois
estavam no desenho, não na conta — e é isso que os torna interessantes: o motor
tem 557 testes com a física na mão, e nenhum deles vê uma figura que junta dois
relógios.

### 1. "QCS vermelho em 00:15 com gramatura −1,73"

A revisão fez a conta pela relação SIC-1104 → AIC-902 (K −0,06, θ 10 s, τ 32 s)
e cobrou: +50 m/min dá ~−0,4 g/m² aos 15 s, com o pico (~−2,8) perto de 01:40.
Ela estava certa, e o motor também:

| instante | Δ AIC-902 |
| -------- | --------- |
| 00:10    | 0,000     |
| 00:15    | −0,440    |
| 01:40    | −2,775 (pico) |
| 03:05    | −1,734    |

Os dois números da revisão são da tela, e de **relógios diferentes**: 00:15 é a
chegada no QCS (`analysis['AIC-902'].arrivalS`, que é exatamente 15 s), escrita
no canto da caixa, e −1,73 é o Δ no cursor, que estava em 03:05. Nenhuma série
trocada, nenhum índice de amostra lido como segundo: a caixa punha o tempo do
cenário e o tempo do cursor um ao lado do outro, sem nome, e a leitura natural
de quem olha é somar os dois numa frase que o modelo não disse.

Duas coisas eram defeito de verdade, e as duas foram corrigidas:

**O vermelho contava o futuro como presente.** `foraDeEspec` saía de
`outOfSpecS`, que mede o cenário inteiro: a borda do QCS acendia vermelha no
instante 00:00, quando a gramatura ainda estava dentro da faixa, por causa de um
pico que só vem em 01:40. Ao lado de linhas que são leitura do cursor, isso é a
figura dizendo que o papel já está ruim enquanto ele ainda está bom — e a fase
inteira se apoia em "tudo acompanha o cursor". Agora a borda é lida no mesmo
instante que o Δ, e o que vai acontecer continua dito onde ele cabe: no tempo de
chegada, na frase do pico e em `foraNoHorizonte`, que ficou no estado da seção
para quem precisar do horizonte inteiro.

**Os dois relógios ganharam nome.** O canto da caixa diz "chega 00:15", e uma
linha acima da grade diz que os Δ são do instante do cursor, com o instante
escrito. Ela ficou no corpo do painel, e não no cabeçalho: a 1.280 px o
cabeçalho divide ~460 px entre título, legenda de três cores e "?" — é onde a
dica já cortou uma vez nesta mesma fase.

**E entraram os testes que faltavam**, que é o que a revisão pediu: um compara,
em 0, 15, 100, 185, 600 e 1.800 s, o Δ de cada linha de cada caixa com
`valueAtS` da série do motor (saídas pela base da saída, entradas pela base da
entrada), outro cobra que o cursor em 00:15 lê a amostra de 15 s e **não** a de
índice 15 — que é o erro à mão, 5 s × segundos —, e um terceiro, na tela
montada, confere o valor desenhado na barra de especificação da enroladeira
contra o motor no mesmo segundo, em três instantes. Um adaptador que trocasse de
série, de base ou de índice passaria pelos 557 testes do motor intacto; por
estes, não.

### 2. O mapa agrupado pelo lugar do medidor

A cobrança era agrupar as saídas pelo lugar físico do medidor, e não pela coluna
`area` do catálogo: AI-407 → Prensas, AIC-306 → Formação, AIC-901 (scanner 1) →
fim da pré-secagem, XI-606A → Speed Sizer. **O catálogo do cenário já era assim**
desde a Fase 5 — conferido tag por tag —, e o efeito que a revisão esperava já
acontece: no cenário "economizar vapor no G4" (PIC-514 = 190), a pré-secagem
acende em 00:25 e o QCS em 01:00, na ordem da máquina.

O que estava errado era a nota embaixo do mapa. Ela dizia que "as seções do meio
da máquina têm as entradas, e não medições", e quatro delas têm: formação,
prensas, pré-secagem e Speed Sizer. A nota desmentia o próprio mapa — ela pedia
que se lesse como "não sei" justamente a caixa que sabe a hora. Agora ela fala
só de Preparo e Pós-secagem, e a lista sai do catálogo
(`SECOES_SEM_MEDICAO`, as seções do mapa sem nenhuma saída): uma saída nova numa
seção calada a tira de lá sozinha, em vez de a nota continuar avisando de um
problema que passou. Um teste fixa a lista nas duas, e outro fixa as sete seções
medidas.

A caixa vazia continua dizendo "nada se mexeu aqui", e não "sem efeito": a
primeira afirma que o modelo olhou, a segunda é ambígua com não haver o que
olhar.

## As asserções que mudaram de forma, e a única que saiu

Três testes guardavam os estados da ida à rede. O mecanismo que eles guardavam
deixou de existir. **Nenhuma garantia saiu**; duas ficaram mais fortes, porque
agora podem ser cobradas sem espera nenhuma.

| antes (Fase 4)                              | agora (Fase 6)                                | por quê                                          |
| ------------------------------------------- | --------------------------------------------- | ------------------------------------------------ |
| diz que está carregando antes da resposta    | **abre com o resultado pronto, sem espera**    | não há espera para mostrar                        |
| mantém o anterior enquanto a conta não chega | **trocar o horizonte não apaga o resultado**   | não há intervalo em que a tela pudesse ficar vazia |
| mostra a mensagem da API no erro             | **monta sem fonte de dados nenhuma**           | a tela não chama a API: não há erro de API         |

A terceira é a única que não tem como ser dita no desenho novo, e no lugar dela
entrou o que passou a ser verdade e vale garantir: a tela monta sem `gateway`,
sem rota e sem instantâneo. É o que a torna a única do aplicativo que funciona
igual nos três casos.

As outras quatro do bloco continuam, com os seletores no lugar novo: "não abre
vazia", "um valor novo recalcula sozinho", "clicar numa variável destaca o
gráfico dela" e "'Levar ao Processo' entrega a proposta em vez de escrever" (era
"Aplicar no processo"). Entraram quatro novas: o cursor move os números dos três
painéis, o seletor desabilita a MV de malha em automático com o motivo, em manual
a mesma MV entra, e clicar numa seção do mapa filtra as curvas.

### E no `e2e`: três do mesmo tipo

`e-se.spec.ts` existia para provar no navegador o que unidade nenhuma pega: que o
segundo caminho — o do Web Worker, sem API — existia de verdade. A Fase 6 não
tirou um dos dois caminhos, tirou os dois. Então o que o navegador tem de provar
virou o contrário, e mais forte:

| antes (Fase 4)                                   | agora (Fase 6)                                     | por quê                                                       |
| ------------------------------------------------ | -------------------------------------------------- | ------------------------------------------------------------- |
| a tecla 9 abre já com uma previsão, sem clique    | igual, só muda a região procurada                  | a frase do cenário mora no mapa, não no painel das curvas      |
| com a API no ar, a previsão vem do servidor       | **a previsão não passa pela rede, nem com a API no ar** | o mecanismo é o mesmo (ouvir `/process/what-if`); a expectativa inverteu, e o teste deixou de pular quando a API não está em pé |
| sem API, a mesma previsão roda no navegador       | **a mesma previsão sai com a API no ar e sem ela**  | com a tela sem fonte de dados, dá para cobrar a igualdade das duas frases, que é o que o teste antigo queria dizer de verdade |

A primeira é só mudança de seletor: `getByRole('region', { name: 'Resposta
prevista' })` virou `'Mapa de propagação'`. As outras duas mudaram de sentido, e
é de propósito — a asserção velha afirmava uma ida à rede que a fase removeu. Nos
dois casos o teste novo é mais difícil de passar do que o velho: um exige zero
pedidos com a API acessível, o outro exige que a frase do cenário e a contagem de
curvas sejam **idênticas** com a API no ar e com ela abortada.

O quarto teste do arquivo ("o pedaço do worker não entra no carregamento
inicial") fica como estava. Ele passa trivialmente agora, porque nada mais carrega
o worker, e continua valendo como guarda: se alguém religar aquele caminho, ele
cobra que seja sob demanda.

O quinto, a ida e a volta entre as telas, trocou só os lugares: região
"O que mexer" → "Mudanças do cenário", `getByLabel('Malha')` → o cartão da malha
pedida, `getByLabel('Novo valor de …')` → o controle deslizante do cartão, e o
botão "Aplicar no processo" → "Levar ao Processo". As duas pontas que ele guarda —
a malha que vem de Processo e o valor que volta para o painel de setpoint —
continuam exatamente as mesmas.

O caminho da API para a previsão (`api/whatif.ts`, `whatif-worker.ts`,
`gateway.whatIf`, `fetchWhatIf`) **não foi apagado**: ele ficou sem chamador, e
apagá-lo é mexer no `gateway` e na API, o que não é desta fase. Fica anotado para
a Fase 7, junto com o tradutor.

## O que as medições pegaram

Três coisas, nenhuma delas visível num teste.

**1. O nome cortado na pilha de curvas.** `Curvas.tsx` dava 112 px ao rótulo com
`truncate`, e "Gramatura · scanner final" precisa de 143: a faixa lia
"Gramatura · scan…". É o ponto 2 da revisão da Fase 3, e o `title` no elemento
não resolve — ele só aparece para quem passa o mouse e já sabe que há algo
escondido. São 150 px agora, e o que não couber quebra com as palavras inteiras.
O gráfico perde 38 px de uma linha de 600 e não sente.

**2. A dica cortada no cabeçalho do mapa.** A 1.280 px o painel tem ~460 px, e o
cabeçalho divide isso entre título, dica e legenda de três cores. A dica cortava
em "clique numa s…" e é a menos importante das três: a legenda explica o que já
está desenhado, e sem ela as bordas são enfeite. A dica foi para o subtítulo da
seção de baixo, que tem a largura inteira da página.

**3. A contagem que comia o botão.** "Mudanças do cenário · 1 mudança" num painel
de 340 px cortava em "1 mud…" e empurrava o "+ Adicionar" para duas linhas. A
contagem saiu: o cabeçalho da tela já a diz, duas linhas acima.

**4. A consulta de contêiner que não tinha contra o que medir.** As caixas do
mapa pedem três colunas a partir de 620 px de painel, e o corpo do painel não
era `@container`: a `@min-[620px]` não tinha régua e sumia **sem erro**. A
1.920 px o mapa ficava em duas colunas com meia tela sobrando, e nenhum teste
reclama de espaço desperdiçado. É a mesma lição da falha nº 1 da Fase 4, pelo
outro lado — lá a régua errada apertava, aqui ela desperdiçava —, e a mesma
armadilha: uma variante que o Tailwind não casa não quebra nada, ela só não
acontece. Conferido no CSS gerado, e não só na tela.

## O que a outra sessão deixou, e a conferência disso

Esta fase foi fechada por duas sessões: a primeira construiu a tela e parou com
o e2e no meio, a segunda (esta) aplicou os dois pontos da revisão. Durante um
intervalo as duas estiveram na mesma pasta, o que estragou uma corrida de e2e —
está contado no fim deste relatório. O Felipe fechou a outra, e estes quatro
pontos são a conferência do que ela deixou em disco.

### 1. O `e-se.spec.ts` reescrito: nenhuma asserção mais fraca

Os cinco testes, um a um, com o que o arquivo cobrava antes e cobra agora:

| antes                                                      | agora                                                      | o veredito |
| ---------------------------------------------------------- | ---------------------------------------------------------- | ---------- |
| a tecla 9 abre com previsão, sem clique                    | igual, lendo a frase no mapa em vez do painel de curvas    | igual: a frase mudou de lugar na Fase 6, a garantia não |
| com a API no ar, a previsão **vem do servidor** (`POST` chamado), com `test.skip` quando a API em pé não tem a rota | com a API no ar, **nenhuma chamada sai** (`toEqual([])`), e as curvas aparecem | mais forte: a antiga podia **pular**, a nova sempre afirma, e afirma o contrato novo |
| sem API, o `sim-state.json` e o `whatif-worker` são baixados | a frase e a contagem de curvas são **idênticas** com API e sem ela | o mecanismo antigo (instantâneo + worker) não existe mais; a nova prova o que o substituiu — a tela não lê nada de fora |
| o worker não entra no carregamento inicial                 | igual, com a mensagem ajustada                             | igual no texto, **mais fraco em informação**: antes ele provava carregamento tardio, hoje não há o que carregar (ver a pendência 3) |
| a ida e volta: o campo "Malha" da Simulação recebe a TAG que o painel abria, e "Aplicar no processo" traz o valor | a ida e volta com uma malha **escolhida**, o cartão dela no cenário, a frase **nomeando** essa malha e o "Novo SP" igual ao controle | mais forte: a frase nomeando a malha é uma garantia nova, e o nome do botão acompanhou a tela ("Levar ao Processo") |

Duas coisas eu mudei nessa última, porque como estava ela aceitava duas
respostas:

- **A malha passou de FIC-105 para FIC-106.** A FIC-105 é a MV da malha de
  gramatura: em automático o motor não a move (quem escreve nela é o controle),
  então o cenário ficava inerte e a frase dizia "nenhuma propriedade do papel se
  mexe" — e o teste tinha de aceitar `/\b(sobe|cai)\b|nenhuma propriedade/`
  para passar. Um "ou" assim passa com a tela certa e com a tela quebrada. A
  FIC-106 (Dosagem de PCC) está na mesma seção do seletor, está no recorte e o
  motor a move: a frase tem um final só ("o cinzas sobe 0,43 % no pico"), e a
  asserção voltou a ser uma afirmação. Conferido fora do navegador, com
  `aberturaDoCenario('FIC-106')` e `fraseDoCenario`.
- **O `/\b(sobe|cai)\b`** com bordas de palavra é correção dela, e é
  necessária: sem as bordas, "cai" casa dentro de "**cai**xa" na linha nova que
  eu pus embaixo do mapa ("Cada caixa mostra quando o efeito chega ali…"), e o
  modo estrito do Playwright acharia dois elementos e pararia. Ficou num
  ajudante, `frase(page)`, usado pelos quatro testes.

A escolha explícita da malha também cobre o que o comentário do
`ProcessoScreen` conta: o painel de setpoint escolhe a malha do formulário na
ordem "TAG que veio de fora → malha em alarme → primeira malha da seção", e a
primeira do preparo é justamente a FIC-105. A queda para a abertura de sempre,
quando a TAG pedida está fora do recorte, continua coberta em `cenario.test.ts`.

### 2. O `@container` do mapa, conferido no CSS gerado

As caixas pedem três colunas a partir de 620 px **de painel**, e sem
`container-type` na régua a variante não tem contra o que medir: ela some sem
erro, e a 1.920 px o mapa ficava em duas colunas com meia tela vazia — que é
exatamente o tipo de falha que nenhum teste reclama. No CSS do build estão as
duas metades:

```
@container{container-type:inline-size}
@container (min-width:620px){.\@min-\[620px\]\:grid-cols-3{grid-template-columns:repeat(3,minmax(0,1fr))}}
```

e o corpo do painel carrega a classe (`bodyClassName="@container flex min-h-0
flex-col gap-3"`). É a mesma lição da falha nº 1 da Fase 4, pelo outro lado: lá
a régua errada apertava, aqui ela desperdiçava.

### 3. Três módulos sem chamador — pendência, não exclusão

Com o motor no navegador, ninguém mais chama `api/whatif.ts`,
`whatif-worker.ts`, `gateway.whatIf` nem `fetchWhatIf`. O worker continua sendo
empacotado (`assets/whatif-worker-*.js`, 75 kB) sem que nada o importe em tempo
de execução, e é por isso que o teste "o worker não entra no carregamento
inicial" hoje passa de graça. **Não apaguei nada nesta fase** — apagar código
morto no meio de uma fase de tela é mudar o que outra fase entregou, e a rota
`POST /process/what-if` da API ainda é usada por quem não é esta tela. Fica
registrado como pendência para o `relatorio-final.md`.

### 4. As falhas da corrida atropelada não contam

A corrida de e2e das 22:41 fechou com 7 falhas, e nenhuma delas é resultado: ela
rodou com o `e-se.spec.ts` antigo (o arquivo chegou ao disco às 22:52, no meio
dela) e, das 23:15 em diante, disputou a porta 4173 com uma segunda corrida de
Playwright da outra sessão. Os `ERR_CONNECTION_REFUSED` e o crash `0xC0000409`
são disso. Os números desta fase são os da corrida limpa, com a pasta só para
esta sessão e o `test-results/` apagado antes.

### 5. O que a corrida limpa achou: o terceiro número da mudança

A primeira corrida com a pasta só para esta sessão deu **203 passando e 2
falhando**, e uma das duas era defeito de verdade — achado justamente pela
asserção que eu havia reforçado.

O e2e da ida e volta lê o valor do controle deslizante do cartão e cobra que o
"Novo SP" do Processo seja o mesmo. Ele recebeu **215 contra 216**. A causa está
em `aberturaDoCenario`: ela calculava `base + (max − min) / 20` e arredondava
nos decimais, **ignorando o `step` da entrada**. Para a FIC-106 (150 a 260,
passo 5) isso dá 216, que não está na grade do controle. O resultado eram três
números para a mesma mudança:

| onde              | o que mostrava |
| ----------------- | -------------- |
| o texto do cartão | "210 → 216", Δ +6 |
| o motor           | simulava 216   |
| o controle        | desenhava **215**, porque o navegador encaixa o valor na grade do `step` |

E não era só feio: quem arrastasse o controle um pixel e voltasse mudava o
cenário sem querer, porque o valor voltava para a grade e não para onde estava.
A correção é `naGrade`, que encaixa o valor na grade do navegador — que começa
no `min`, não no `base` — e o prende à faixa, porque um passo inteiro pode
passar do `max`. O teste novo cobra isso para **todas** as 16 entradas, e não só
para a FIC-106: a abertura de cada uma cai na grade, fica na faixa e continua
saindo da base.

A velocidade, que é a abertura padrão, já estava na grade (1.250 + 50 = 1.300,
com passo 5), e é por isso que ninguém tinha visto.

A outra falha foi um `beforeEach` do `manutencao.spec.ts` estourando 90 s no
`page.route` — o primeiro teste do arquivo, logo depois do `largura.spec.ts` de
6,7 min. Rodado sozinho junto com o `e-se.spec.ts`, o arquivo inteiro passa
(**12 de 12** em 1,4 min), o que o põe como partida de navegador sob carga, e
não como regressão. Está contado aqui porque a corrida que vale é a de baixo.

### 6. O que a conferência das capturas achou: a faixa das chegadas

As capturas novas (as do disco eram de antes do `@container`) confirmaram o
mapa em **três colunas a 1.920**, que era o ponto 2. E acharam três coisas na
faixa "Quando chega em cada seção", nenhuma delas visível em teste — o
`rolagem.spec.ts` cobra que nada transborde a própria caixa, e passou nas três:

1. **O rótulo da ponta saía do painel.** O marcador é centrado na hora de
   chegada, e a primeira chegada do cenário de abertura é 00:15 de 30 min —
   0,8 % da largura. Metade do "00:15" caía fora e a captura lia "0:15". Na
   ponta o rótulo agora encosta em vez de centrar.
2. **Dois tempos próximos se sobrepunham.** No cenário do vapor do G4 a
   pré-secagem chega em 00:25 e o QCS em 01:00: a 30 min são 1,4 % e 3,3 %, e
   dois rótulos de cinco caracteres não cabem lado a lado. Eles passaram a se
   alternar entre a linha de cima e a de baixo — o ponto continua na hora
   exata, que é o que não podia mudar.
3. **O eixo não dizia que era tempo.** Com tudo no primeiro minuto, o resto da
   faixa era um vão vazio sem explicação. As pontas estão escritas agora (00:00
   e o horizonte), e o vazio à direita passa a dizer "não chega mais nada até
   lá", que é a informação que ele sempre teve e não mostrava.

## A verificação

| passo          | resultado                                                       |
| -------------- | --------------------------------------------------------------- |
| `typecheck`    | verde                                                           |
| `lint`         | verde                                                           |
| `format:check` | verde (um arquivo reformatado: `cenario.test.ts`)               |
| `test`         | verde — 372 + 297 + 557, com 111 pulados                        |
| `build`        | verde — 772 módulos, `index` 399 kB e `three` 1.674 kB          |
| `e2e` sem cena | verde — **205 passando**, 0 falhando (17,3 min)                 |
| `e2e` só cena  | verde — **5 passando**, 0 falhando (2,7 min)                    |
| capturas       | **18** numa corrida só, 9 em 1.280×800 e 9 em 1.920×1080        |

A corrida de e2e sem cena rodou duas vezes verdes: a primeira (14,5 min) depois
da correção da grade, e esta (17,3 min) depois da correção da faixa das
chegadas, que veio da conferência das capturas. A corrida só da cena não foi
repetida: a faixa não existe na tela da Máquina, e a correção não toca em nada
que ela cubra.

Os 297 do `@mp1/web` são 10 a mais que os 287 do primeiro fechamento da fase:
seis testes novos em `cenario.test.ts` (o Δ contra o motor, a amostra de 15 s, a
borda no cursor, o lugar do medidor, o vapor do G4 e a nota) e três em
`screens.test.tsx` (o valor no cursor contra o motor, o vermelho do QCS e a
nota), mais um de `noCursor` além do horizonte.

## Por que a fase parou aqui, sem commit

**Há outra sessão trabalhando na mesma pasta, ao mesmo tempo.** Não é suspeita:

- `apps/web/e2e/e-se.spec.ts` não estava modificado no `git status` do começo
  desta sessão e apareceu modificado às **22:52**, com o conteúdo da Fase 6 (as
  asserções da ida à rede viradas do avesso) — no meio da minha corrida de e2e,
  que havia começado às 22:41 com a versão antiga do arquivo. É isso que
  explica quatro das sete falhas: elas têm os **títulos antigos**
  ("com a API no ar, a previsão vem do servidor", "Aplicar no processo"), que
  não existem mais no arquivo que está em disco agora.
- Às **23:15** começou, sem ser por mim, um
  `npx playwright test e2e/e-se.spec.ts --reporter=line`, com um
  `vite preview --port 4173 --strictPort` subido às 23:16. A pasta
  `apps/web/test-results/` trocou de conteúdo entre duas listagens minhas,
  passando a ter os diretórios dos **títulos novos**.
- Além disso, há um `npm run dev` (API + web) em pé desde as 19:57.

Duas corridas de Playwright na mesma pasta disputam a porta 4173, o build de
teste e o `public/demo` que o `build:test` regenera, e os arquivos de origem
mudam debaixo da corrida. Qualquer número de e2e que eu escrevesse aqui seria
sobre uma árvore que não é a que está em disco. As outras três falhas
(`manutencao`, `scene`, `sem-api`) estão na mesma situação: não dá para
distinguir falha de verdade de atropelo entre as duas corridas.

Então, pela regra "a verificação não fica verde" e pela leitura conservadora
que o modo contínuo manda usar na dúvida, **não commitei nada**. As regras de
commit novas já estão em `MODO-CONTINUO.md`, e o trabalho da revisão está em
disco e verde no que não depende do navegador (typecheck, lint, format, 1.226
testes de unidade e build). O que falta é uma corrida de e2e e as capturas
numa pasta que não esteja sendo escrita por duas mãos.

Os 287 do `@mp1/web` são 20 a mais que antes da fase: 20 testes novos de
`cenario.test.ts` e o saldo do bloco da Simulação, que trocou três testes de
rede por quatro de comportamento.

## O que fica para a Fase 7

"Resposta no tempo" e "Causa e efeito" continuam como estavam, lendo o resultado
do motor por um tradutor (`variaveis.ts`) em vez da API. Manter a chamada da API
viva ao lado do motor daria **duas previsões para o mesmo cenário na mesma
tela** — a API integra do tick do historiador, o motor integra do ponto de
operação do catálogo — e elas discordariam, com a errada sendo a que ninguém
está olhando. Então há uma fonte só, e o tradutor é a ponte até a Fase 7
refazê-las como `Lanes`, com "Fixar como B" e o grafo de causa e efeito.

O tradutor não inventa o que não tem: `crossings` sai vazio e os limites são os
da **especificação** do cenário, não os de alarme do historiador. São coisas
diferentes, e o recorte do cenário não tem os de alarme.

E fica o caminho morto da previsão pela rede: `api/whatif.ts`,
`api/whatif-worker.ts`, `gateway.whatIf` e `fetchWhatIf` não têm mais chamador
nenhum. Apagá-los encosta no `gateway` e na rota da API, que não são desta fase;
a Fase 7, que refaz as seções de baixo e aposenta o tradutor, é onde eles saem
junto — ou onde se decide que a rota continua existindo para outro uso.

## Os commits da fase

Três, um por pedaço, todos com a verificação verde acima.

**`b178396` — tela do simulador com barra de reproducao, mapa de propagacao e papel na enroladeira**

A tela e o que ela usa: `SimulacaoScreen.tsx`, `App.tsx` e, em
`screens/simulacao/`, `Playback.tsx`, `Mudancas.tsx`, `Propagacao.tsx`,
`Enroladeira.tsx`, `Curvas.tsx`, `cenario.ts`, `frase-cenario.ts` e
`variaveis.ts`; `ui/help.ts` com os textos dos painéis novos; `Entrada.tsx`
apagado, porque a coluna que ele desenhava virou "Mudanças do cenário". Junto
vai `reference/MODO-CONTINUO.md`, com as regras de commit novas que o Felipe
deu em 04/12 — elas valem a partir deste commit, e é por isso que ele é o
primeiro.

**`ed4abd4` — testes do simulador com o cursor conferido contra o motor**

`cenario.test.ts` (28 testes: a conferência do Δ contra `valueAtS`, a amostra de
15 s, a borda no cursor, o lugar do medidor, o vapor do G4, a nota e a grade do
controle), o bloco da Simulação em `screens.test.tsx` (três testes novos na tela
montada) e `e2e/e-se.spec.ts`, reescrito para a tela que não fala com a rede.

**`492ef48` — registro de alteracoes**

Este relatório e a seção da Fase 6 em `docs/progress.md`.
