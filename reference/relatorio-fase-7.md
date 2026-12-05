# Fase 7 — as quatro seções de baixo do Simulador

A Fase 6 entregou a parte de cima da tela (barra de reprodução, mudanças do
cenário, mapa de propagação, papel na enroladeira) e deixou a parte de baixo
viva por um tradutor: `variaveis.ts` fingia ser a resposta da API antiga para
que `Curvas.tsx` e `Efeitos.tsx`, escritos na Fase 4, continuassem desenhando.
A Fase 7 tira o tradutor e as duas seções, e põe quatro no lugar.

A ordem das quatro é uma ordem de perguntas: **o que aconteceu no tempo**
(a pilha de faixas), **por onde isso andou** (o caminho e as relações usadas),
**onde eu mexo para chegar ali** (o modo objetivo, que é o motor ao contrário) e
**o que vale perguntar** (os oito cenários prontos). Os prontos ficam por último
mesmo sendo a porta de entrada: no alto, eles empurrariam o cenário carregado —
que é o assunto da tela — abaixo da dobra toda vez que alguém abrisse a página.

## O que foi feito

### A cor que faltava desde a Fase 6

`--color-violet` não existia no `@theme` de `apps/web/src/index.css`. Nenhum
teste pega isso, e nenhuma ferramenta reclama: no Tailwind v4 uma classe sem
variável de tema correspondente simplesmente não gera nada. O resultado é que
`text-violet`, `border-l-violet` e `stroke="var(--color-violet)"` em
`Mudancas.tsx` e `Propagacao.tsx` — commitados na Fase 6 — vinham renderizando
**sem cor nenhuma**.

Não é uma cor a mais. No simulador, as três origens de uma mudança — setpoint
(ordem ao controle), atuador (a mão na válvula) e perturbação (ninguém
controla) — produzem curvas parecidas e querem dizer coisas diferentes, e a cor
é o que as separa. Azul já é a interação e âmbar já é o alarme médio, então o
setpoint ficou com `#a78bfa`, que é o violeta do protótipo. É um defeito que a
Fase 6 entregou e que a Fase 7 precisava corrigido, porque a pilha de faixas
usa a mesma cor para a ação da malha.

### As quatro seções

**Resposta no tempo** (`Resposta.tsx` + `faixas.ts`) — a pilha de faixas, como
`Lanes`, que é o componente compartilhado para "o que aconteceu com estas coisas
ao mesmo tempo". Com isso a tela passa a ter **uma** forma de desenhar série,
igual à do Turno e à de Bobinas, em vez de um gráfico próprio que só ela sabia
ler. A ordem das faixas é a da causa: o que a pessoa mexeu, o que a malha fez,
o que isso faz com o papel. Só entra quem tem notícia — com dezesseis entradas e
doze saídas no recorte, mostrar tudo seria esconder as quatro que importam atrás
de vinte e quatro retas.

**Causa e efeito** (`Causa.tsx` + `grafo.ts`) — dois painéis, como no protótipo:
"Caminho", com o grafo do que o degrau percorreu, e "Relações usadas", com a
tabela. O grafo não é o modelo inteiro: são 23 relações no recorte, e desenhar
as 23 para um cenário que usa cinco seria pedir que alguém procurasse o caminho
no meio do que não aconteceu. A varredura é por camadas, e não por relação, que
é o que põe `PIC-514 → AIC-901 → AIC-903` como duas setas em sequência em vez de
duas setas soltas saindo do mesmo lugar.

**Modo objetivo** (`Objetivo.tsx` + `alvos.ts`) — a pergunta ao contrário. A
conta é de regime permanente (Δu = Δy ÷ K) e o painel diz isso: o tempo mostrado
é θ + τ, quando 63 % do efeito chegou, não quando acaba. A ordem das opções é um
julgamento, e ele está escrito em `alvos.ts`: viabilidade, briga com a malha,
efeitos colaterais fora de especificação e só então rapidez. Em automático, o
setpoint da malha vem primeiro — e é a única opção da lista que não é uma conta
de ganho, porque ali quem procura a entrada é o controle.

**Cenários prontos** (`Cenarios.tsx` + `prontos.ts`) — oito cartões. Eles não
são exemplos bonitos: cada um mostra uma coisa que o modelo sabe e que uma
tabela de ganhos não conta — a malha devolvendo o que uma perturbação tirou, o
tempo morto longo que só aparece no laboratório, o encadeamento de duas pernas
do vapor à umidade final, a resposta quase instantânea da calandra com τ de
4,5 s, duas mudanças em sequência. O clique carrega **e** reproduz: carregar sem
reproduzir deixa a tela em 00:00, onde nada chegou ainda, e aí o cartão chamado
"Subir a velocidade" mostra um mapa apagado.

### O que saiu

`Curvas.tsx`, `Efeitos.tsx`, `variaveis.ts` (o tradutor) e `frase.ts`, que só
servia aos dois primeiros e ficou órfão junto. Com eles saem os textos
`simulacao.efeitos` do `ui/help.ts` — `help.test.ts` cobra que não sobre chave
sem painel.

### "Fixar como B" e "Levar ao Processo"

Os dois foram para o cabeçalho da tela, lado a lado, como no protótipo. São
comandos sobre o **cenário** — um congela o resultado inteiro, o outro leva a
primeira mudança para o painel de setpoint — e não sobre uma seção. "Levar ao
Processo" deixou de sumir quando o cenário está vazio: agora fica desabilitado
com o motivo no `title`, porque um botão que desaparece faz a pessoa procurar o
que ela viu ali há dois minutos.

## Verificação

Tudo rodado depois da última correção, com a outra sessão encerrada e nada
disputando a porta 4173.

| passo | resultado |
| --- | --- |
| `npx tsc --noEmit` (web) | limpo |
| `npm run lint` | limpo |
| `npm run format:check` | limpo |
| `npm test` — shared | 372 passaram, 111 pulados |
| `npm test` — web | 333 passaram |
| `npm test` — api | 557 passaram |
| `npm run build` | 15,8 s, sem erro |
| `test:e2e:sem-cena` | **213 passaram** em 14,3 min |
| `test:e2e:cena` | 5 passaram em 2,6 min |
| `capturas` | 18 PNG — `ls docs/capturas/*1920*` → 9, `*1280*` → 9 |

Os testes novos: 38 de unidade em `prontos.test.ts` (6), `grafo.test.ts` (9),
`alvos.test.ts` (8), `faixas.test.ts` (10) e cinco no bloco da Simulação em
`screens.test.tsx`; mais seis casos de ponta a ponta em `e2e/simulador.spec.ts`.

## O que a conferência das capturas achou

As capturas de `docs/capturas` são do que cabe sem rolar, e as quatro seções
novas ficam abaixo da dobra. Para conferir contra
`reference/design/papertwin-layout-v2.html` eu tirei capturas de cada seção nas
duas larguras com um spec temporário, que foi apagado depois. Quatro achados, e
nenhum deles o e2e pegaria:

**1. "Pelo caminho" em cima de propriedades finais.** O título de cada coluna do
grafo vinha de uma lista de três nomes indexada pela posição, e as colunas
vazias saem do desenho. Num cenário sem variável do meio — que é a maioria — a
coluna das propriedades finais cai para a posição 1 e herda o nome da coluna do
meio. Gramatura e umidade final apareciam sob "Pelo caminho" nas duas larguras.
Corrigido na origem: `causaDoCenario` devolve `{ titulo, nos }`, o nome viaja
junto com o conteúdo, e há teste.

**2. `τ` e `origem` encostadas** na tabela de relações, no cabeçalho e nas
linhas. `gap-x-2` → `gap-x-3`.

**3. O motivo da melhor opção pintado de alerta.** "a malha AIC-902 move FIC-105
sozinha para chegar lá" é a explicação de por que o setpoint está em primeiro
lugar, e estava em âmbar, a mesma cor de "em automático a malha desfaz esse
efeito". Três opções, três alertas aparentes, e quem lê em diagonal desiste das
três. Agora só a contraindicação é âmbar.

**4. Ordem do cartão de cenário.** O resumo das mudanças estava entre o nome e a
frase do que o cenário ensina, separando o título do próprio subtítulo. Foi para
o pé do cartão, com `mt-auto`, como no protótipo — e aí os oito resumos ficam
alinhados na mesma linha de base.

## Dois defeitos achados pelos testes

**O papel da MV em automático.** `grafo.ts` dava a cor de "você mexeu" a uma MV
de malha que alguém tivesse pedido, mesmo em automático — onde o motor descarta
o pedido e quem escreve na vazão é o controle. A tela creditava à pessoa o
trabalho da malha. O teste que pegou foi o primeiro de `grafo.test.ts`, e a
correção alinha `grafo.ts` com o que `faixas.ts` já fazia.

**Um teste de ponta a ponta que mentia.** O ajudante `noInstante` punha o cursor
do cenário atribuindo `input.value` direto. O React guarda o último valor num
rastreador escondido no próprio nó, e a atribuição comum atualiza esse
rastreador junto: quando o evento chega, o React compara valor com rastreador,
vê que são iguais e descarta o evento como repetido. O cursor nunca saía de
00:00. Os dois testes do cenário 2 estavam lendo o instante 00:00 enquanto seus
nomes diziam 01:40 e 30:00 — eles só falharam porque a asserção da borda
vermelha é forte o bastante para notar. A correção chama o `set` do protótipo de
`HTMLInputElement`, e `noInstante` agora confere no relógio da barra que o
cursor chegou onde foi mandado, antes de seguir.

## Decisões tomadas sozinho

**Os módulos de lógica mudaram de nome.** `causa.ts`, `cenarios.ts`,
`objetivo.ts` e `resposta.ts` viraram `grafo.ts`, `prontos.ts`, `alvos.ts` e
`faixas.ts`. O motivo é do sistema de arquivos: o Windows não distingue
maiúsculas, então `Causa.tsx` e `causa.ts` colidem na resolução de
`./simulacao/Causa` e o TypeScript recusa o par inteiro com TS1261. Os nomes
novos descrevem o que o módulo calcula, que é melhor que o nome do painel.

**O rótulo do botão de cada opção é "Simular", como no protótipo, mas o nome
acessível é "Simular \<variável\> em \<valor\>".** Oito botões com o nome
acessível "Simular" seriam oito nomes idênticos para quem navega por nome, e um
deles é a diferença entre mexer no setpoint e mexer na válvula.

**A faixa do controle do alvo é a especificação com 30 % de folga de cada lado**,
como no protótipo. Sem folga não daria para pedir o que já está fora, que é
metade das perguntas reais ("estou em 5,1 %, quero voltar para 4,8").

**Os painéis de baixo usam `items-start`**, então o painel mais curto de um par
deixa um vão abaixo dele. A alternativa — esticar os dois à altura do maior —
poria uma caixa vazia de 150 px embaixo da tabela de relações, que é pior: um
vão entre painéis é espaço, uma caixa vazia é conteúdo faltando.

## Pendências que esta fase não resolve

O caminho morto da previsão pela rede continua de pé: `api/whatif.ts`,
`api/whatif-worker.ts`, `gateway.whatIf` e `fetchWhatIf` não têm chamador
nenhum desde a Fase 6, e agora que o tradutor saiu eles não têm nem chamador
indireto. Apagá-los encosta no `gateway` e na rota da API; está registrado para
o `relatorio-final.md`, como o Felipe pediu.

## Os commits da fase

Cinco, um por pedaço, todos com a verificação verde acima.

**`6c1de53` — violeta do setpoint no tema, que faltava desde a fase 6**

`apps/web/src/index.css`: `--color-violet` no bloco `@theme`. Vem sozinho
porque é a correção de um defeito de outra fase, e não parte do trabalho desta —
quem procurar quando o violeta passou a existir acha num commit só.

**`664c433` — motor das secoes de baixo do simulador: faixas, grafo, alvos e cenarios prontos**

`screens/simulacao/faixas.ts` (a pilha), `grafo.ts` (causa e efeito),
`alvos.ts` (modo objetivo) e `prontos.ts` (os oito cartões), mais `cenario.ts`
com o cenário B (`b`, `alternarB`, o horizonte novo apagando o B). É a conta,
sem nada que desenhe: tudo aqui é testável sem montar componente.

**`1ec86e4` — resposta no tempo, causa e efeito, modo objetivo e cenarios prontos na tela**

Os quatro painéis (`Resposta.tsx`, `Causa.tsx`, `Objetivo.tsx`,
`Cenarios.tsx`), `SimulacaoScreen.tsx` com as seções no lugar e os dois comandos
no cabeçalho, e `ui/help.ts` com os textos novos. Saem `Curvas.tsx`,
`Efeitos.tsx`, `variaveis.ts` (o tradutor) e `frase.ts`, órfão junto com eles.

**`5d04457` — testes das secoes novas, com o cursor do e2e consertado**

`prontos.test.ts`, `grafo.test.ts`, `alvos.test.ts`, `faixas.test.ts` (38 de
unidade), o bloco da Simulação em `screens.test.tsx` e
`e2e/simulador.spec.ts` (seis casos). `e2e/e-se.spec.ts` acompanha o painel que
trocou de nome — nenhuma asserção dele ficou mais fraca: a contagem de curvas
saía de um SVG por variável e agora sai do rótulo da pilha.

**`ed17262` — registro de alteracoes**

Este relatório e a seção da Fase 7 em `docs/progress.md`.

A linha acima é a única coisa da Fase 7 que não está num commit da Fase 7: ela
é o hash do próprio commit que a conteria, e escrevê-la pede um sexto commit
numa fase que já tem os cinco que a regra permite. Ela vai junto do "registro de
alteracoes" da Fase 8. A Fase 6 não teve esse problema porque fechou em quatro.
