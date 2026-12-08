# Relatório final — layout novo e simulador

Fecha o ciclo de `reference/prompt-layout-e-simulador.md`, Fases 0 a 8, mais o
acabamento que veio depois dele. O trabalho está todo em `main`, **sem push**:
`origin/main` continua onde estava no fim da Fase 5.

> **Depois da Fase 8 houve um acabamento, em três rodadas**: sete itens de
> remate, duas correções sobre eles e três defeitos que só apareceram com a
> API local no ar, com mais histórico do que o instantâneo. O relato está em
> `reference/relatorio-acabamento.md`. Este arquivo foi atualizado para contar
> o estado de agora: a contagem de commits, a verificação do fim e as
> pendências — das quais a do caminho morto **saiu resolvida**.

## Os commits que estão em `main` e não em `origin/main`

`git log --oneline origin/main..main`, do mais novo para o mais antigo:

```
<os cinco da terceira rodada>
340e993 registro de alteracoes
a18ae1f teste que mede o marcador da enroladeira dentro da regua
c07213d nomes das secoes do mapa partidos em duas linhas inteiras
6cc17c4 cores que faltavam no tema: segundo tom de painel e de linha
f4e86ef registro de alteracoes
cbbbaa9 cabecalho do simulador diz 23 do recorte de 28 relacoes do modelo
2f86e16 marcador da enroladeira preso na barra e botoes de instante dentro do cartao
e213697 mapa de propagacao numa fila so, com a frase de resultado mais curta
ce6178b caminho morto da previsao pela rede apagado do front
fa36c0f relatorio final do ciclo
676a19d registro de alteracoes
fde2b9e medidas do ciclo, contagem das relacoes e checklist do pages nas notas
79188af capturas do simulador em tres instantes do cenario 2
ed17262 registro de alteracoes
5d04457 testes das secoes novas, com o cursor do e2e consertado
1ec86e4 resposta no tempo, causa e efeito, modo objetivo e cenarios prontos na tela
664c433 motor das secoes de baixo do simulador: faixas, grafo, alvos e cenarios prontos
6c1de53 violeta do setpoint no tema, que faltava desde a fase 6
d9854b8 lista dos commits no relatorio da fase 6
492ef48 registro de alteracoes
ed4abd4 testes do simulador com o cursor conferido contra o motor
b178396 tela do simulador com barra de reproducao, mapa de propagacao e papel na enroladeira
```

Os das Fases 0 a 5 já estão em `origin/main` e não aparecem aqui.

São **doze do ciclo** (Fases 6, 7 e 8, nas tabelas abaixo), mais `fa36c0f`, que
trouxe a primeira versão deste arquivo, mais os do acabamento: **cinco** na
primeira rodada e os da segunda. O comando acima dá a conta exata na hora em
que for rodado; as tabelas abaixo continuam sendo as do ciclo, e não mudam.

### Fase 6 — Simulador, parte de cima (4 commits)

| hash | mensagem |
| --- | --- |
| `b178396` | tela do simulador com barra de reproducao, mapa de propagacao e papel na enroladeira |
| `ed4abd4` | testes do simulador com o cursor conferido contra o motor |
| `492ef48` | registro de alteracoes |
| `d9854b8` | lista dos commits no relatorio da fase 6 |

### Fase 7 — Simulador, parte de baixo (5 commits)

| hash | mensagem |
| --- | --- |
| `6c1de53` | violeta do setpoint no tema, que faltava desde a fase 6 |
| `664c433` | motor das secoes de baixo do simulador: faixas, grafo, alvos e cenarios prontos |
| `1ec86e4` | resposta no tempo, causa e efeito, modo objetivo e cenarios prontos na tela |
| `5d04457` | testes das secoes novas, com o cursor do e2e consertado |
| `ed17262` | registro de alteracoes |

### Fase 8 — fechamento (3 commits)

| hash | mensagem |
| --- | --- |
| `79188af` | capturas do simulador em tres instantes do cenario 2 |
| `fde2b9e` | medidas do ciclo, contagem das relacoes e checklist do pages nas notas |
| `676a19d` | registro de alteracoes |

São doze no ciclo: quatro da Fase 6, cinco da Fase 7 e três da Fase 8. O
acabamento que veio depois tem tabela própria, em
`reference/relatorio-acabamento.md`.

## Estado final da verificação

Tudo rodado no fim do acabamento, nesta máquina, com uma sessão só e nada
disputando a porta 4173. (Os números do fim da Fase 8, antes do acabamento,
estão em `reference/relatorio-fase-8.md`.)

| passo | resultado |
| --- | --- |
| `npx tsc --noEmit` (web) | limpo |
| `npm run lint` | limpo |
| `npm run format:check` | limpo |
| `npm test` — `packages/shared` | 372 passaram, 111 pulados |
| `npm test` — `apps/web` | 357 passaram |
| `npm test` — `apps/api` | 557 passaram |
| `npm run build` | verde |
| `npm run -w apps/web test:e2e:sem-cena` | **222 passaram** |
| `npm run -w apps/web test:e2e:cena` | **5 passaram** |
| `npm run -w apps/web capturas` | 28 PNG em `docs/capturas/` |

`git status --short` no fim: só `Claude outputs/`, que é pasta solta e não
entra em commit nenhum.

## O que ficou pendente

### 1. ~~O caminho morto da previsão pela rede~~ — **resolvido**

`apps/web/src/api/whatif.ts`, `api/whatif-worker.ts`, `gateway.whatIf` e
`fetchWhatIf` **foram apagados no acabamento**, com a rota `/process/what-if`
do `apps/api` mantida: se ela serve a outro consumidor é decisão de produto, e
não de limpeza.

O pacote encolheu **76,7 kB** de JS: 75,2 kB eram o pedaço do Web Worker que o
empacotador gerava, publicava e ninguém pedia; 1,5 kB saíram do `index`, que
todo mundo baixa na primeira tela. O número está na seção 17.3 de
`docs/notas-para-readme.md`.

O teste que guardava isto era fraco — ele cobrava que o worker não entrasse no
carregamento inicial, e passaria sozinho depois da remoção. Virou a afirmação
contrária e forte: durante o **uso** do Simulador, nenhum pedido tem "whatif"
no nome e nenhum vai a `/process/what-if`.

### 2. A linha de hash do relatório da Fase 7

`reference/relatorio-fase-7.md` lista o hash do próprio commit de registro
(`ed17262`), e essa linha não cabia em nenhum commit da Fase 7 — seria o sexto,
e a regra permite cinco. Ela entrou junto com o registro da Fase 8.

### 3. O "Lab." no mapa de propagação

As nove caixas do mapa repartem a largura do painel, e a 1.280 sobram ~50 px de
texto por caixa. "Laboratório" precisa de 49 px a 9 px de corpo e é uma palavra
só, então não há onde parti-la em duas linhas sem hifenizar — e hifenizar foi
justamente o que saiu ("Labora-tório" não se lê de relance). Ela vai como
"Lab.", que é como a trilha lateral já chama aquela tela, nas duas larguras; o
nome inteiro fica no `aria-label` e no `title`.

Fica registrado porque é a única das nove que não aparece por extenso em lugar
nenhum do mapa, e porque em 1.920 caberia.

### 4. Bobina que fica aberta ao virar o turno — **do lado do servidor**

O instantâneo tem duas bobinas sem `endedAt`: a 4489, que está mesmo em
formação, e a 4478, do turno anterior, que nunca foi fechada. A linha do tempo
desenhava qualquer bobina sem fim até agora, e a do turno A atravessava o turno
inteiro por baixo das outras — era parte do defeito dos rótulos sobrepostos da
terceira rodada.

A tela já sabe conviver: uma bobina termina onde a seguinte começa, e só a
última da fila conta como em formação. O dado, porém, continua assim, e quem
consumir `/reels` por fora da tela vai encontrar a mesma coisa. Fica para
olhar em `apps/api`, não na web.

### 5. O vão abaixo do painel mais curto

Nas duas seções de dois painéis da Fase 7 (Causa e efeito, Modo objetivo), o
painel mais curto deixa espaço vazio embaixo. É escolha, não defeito: esticar
os dois à altura do maior poria uma caixa vazia de ~150 px embaixo da tabela de
relações, e um vão entre painéis lê-se como espaço enquanto uma caixa vazia
lê-se como conteúdo faltando. Fica registrado caso o Felipe prefira o contrário.

## O que conferir antes de dar push

1. **O autor de todos os commits.** A regra era o Felipe, e nenhum deles pode
   mencionar o Claude:

   ```
   git log origin/main..main --format='%h %an <%ae>%n%B' | grep -iE 'claude|co-authored|generated with'
   ```

   Tem de voltar vazio. Conferi depois de cada commit, mas isso confere o lote.

2. **Os commits são os das tabelas acima mais os do acabamento**, e nada mais
   entrou no meio — houve uma segunda sessão nesta pasta durante a Fase 6,
   encerrada pelo Felipe, e vale um olhar:

   ```
   git log --oneline origin/main..main
   ```

3. **O trabalho roda do zero.** O instantâneo de demonstração não é commitado, e
   é a build que o gera. Num clone limpo:

   ```
   npm ci && npm run build && npm test
   ```

4. **A tela do Simulador, à mão.** Os testes cobrem o comportamento, mas não
   dizem se a tela é boa. Vale abrir `#simulacao`, clicar no segundo cartão
   ("Subir a velocidade para 1.300 m/min"), ver a gramatura cair, ficar vermelha
   e voltar, e conferir se a história se lê. As capturas
   `docs/capturas/1920-cenario2-*.png` mostram os três instantes.

5. **O Pages, depois do push.** O checklist está em
   `docs/notas-para-readme.md`, seção 17.4. O ponto que já quebrou o site antes:
   `VITE_API_URL` vazia não é o mesmo que ausente — vazia, o `fetch` aponta para
   o próprio `github.io` e a tela espera um servidor que não existe. Para
   publicar sem API, não defina a variável.

6. **O tamanho do pacote nas notas** (seção 17.3 de
   `docs/notas-para-readme.md`) já está com os números de depois da limpeza:
   `whatif-worker-*.js` deixou de existir e o total de JS caiu para 2.323,8 kB.
   Se mais alguma coisa entrar antes do push, esse número muda de novo.

## Onde está cada coisa

| o quê | onde |
| --- | --- |
| Relatório de cada fase | `reference/relatorio-fase-{4,6,7,8}.md` |
| Relatório do acabamento | `reference/relatorio-acabamento.md` |
| Diário do projeto | `docs/progress.md` |
| Material do README | `docs/notas-para-readme.md`, seção 17 |
| Capturas | `docs/capturas/` (no `.gitignore`) |
| Protótipo de referência | `reference/design/papertwin-layout-v2.html` |
| Regras do modo contínuo | `reference/MODO-CONTINUO.md` |
