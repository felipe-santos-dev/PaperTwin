# Fase 8 — fechamento

Cinco itens, nenhum deles de tela: regenerar o instantâneo, medir antes ×
depois, tirar as capturas finais, escrever o material do README e o checklist
do Pages.

## 1. O instantâneo de demonstração

Nada a fazer, e vale explicar por quê em vez de marcar como feito. O
instantâneo **não é commitado**: `apps/web/public/demo/` está no `.gitignore` e
`npm run build` é `npm run demo:data && vite build`. Ele é regerado em toda
build — nesta máquina e no CI do Pages — a partir do catálogo e do modelo. Então
ele já contém tudo o que as telas novas leem, por construção: se faltasse
alguma coisa, as 211 corridas de ponta a ponta sem API não passariam.

O que confirmei: os arquivos em `apps/web/public/demo/` têm a data da última
build, e `e2e/sem-api.spec.ts` cobra que cada tela mostre conteúdo em vez de
"Carregando…" com a API derrubada.

## 2. Antes × depois, medido

Tudo medido nesta máquina, em build de produção servido por `vite preview`. Os
números completos e a tabela estão em `docs/notas-para-readme.md`, seção 17.3;
aqui ficam o método e o que eles dizem.

**Pacote.** `index-*.js` passou de 399 kB (número registrado no relatório da
Fase 6) para **412 kB**: as quatro seções da Fase 7 custaram 13 kB, e elas
substituíram duas que saíram. `three-*.js` continua em 1.674 kB e continua fora
do carregamento inicial.

**Primeira tela.** Mediana de cinco carregamentos de `#turno` até o `<h1>` ficar
visível: **197 ms** com a API no ar, **427 ms** sem ela. O modo sem API é o mais
lento porque o instantâneo é um JSON por recurso — mais pedidos, todos
estáticos. Vale registrar assim, com o motivo, em vez de esconder o número
maior: ele é o preço de não precisar de servidor nenhum.

**Simulação de 60 min.** `runScenario` com horizonte de 3.600 s, mediana de 21
rodadas depois de uma de aquecimento: **3,19 ms**, pior caso 16,64 ms. O
orçamento que a Fase 5 fixou em teste era 30 ms. É esse número que permite a
conta morar num `useMemo` comum, sem estado de carregamento — e é o que torna a
barra de reprodução possível.

**Reação do controle deslizante.** Vinte mudanças seguidas no valor da
velocidade, medindo do evento até o React terminar, com as quatro seções de
baixo montadas: **9,4 ms** de mediana, 11,2 ms no pior caso. Cabe num quadro de
60 Hz. A tela anterior precisava de 320 ms de espera desde a última mexida para
não mandar trinta pedidos à API; hoje não há espera nenhuma.

Os dois scripts de medição eram temporários e foram apagados: o do motor rodou
com `vite-node` contra `packages/shared`, e o do navegador foi um spec de
Playwright. A seção 17.3 das notas diz como refazer cada um.

## 3. As capturas finais

`e2e/capturas.spec.ts` ganhou um bloco: o Simulador em três instantes do
cenário 2 ("Subir a velocidade para 1.300 m/min"), nas duas larguras. São 24
PNG em `docs/capturas/` — as 9 telas × 2 larguras de sempre, mais 3 instantes ×
2 larguras.

Os instantes são 00:00, 01:40 e 07:00, e eles são a frase que a tela conta: o
degrau entrando, o pico (a gramatura em 72,22 g/m², abaixo do limite de 73,50,
com o QCS de borda vermelha no mapa) e a recuperação, com a malha tendo
devolvido a gramatura ao setpoint. Lado a lado, as três contam o que o
simulador faz sem que ninguém precise abri-lo.

**Um defeito na primeira tentativa.** Clicar no cartão do cenário exige rolar
até o fim da página, e as capturas saíam cortadas no meio de um painel. Mandar
`window.scrollTo(0)` não resolvia: quem rola não é a janela, é o elemento
`.page` — a regra do layout novo é "só a página rola", e a "página" é aquele
elemento. A correção zera o `scrollTop` dele e confere que o `<h1>` voltou à
viewport antes de disparar a captura.

## 4. `docs/notas-para-readme.md`

Seção 17 nova, com quatro partes: o que mudou para quem usa, a contabilidade das
relações, os números medidos e o checklist do Pages.

Sobre as relações, o número que o README precisa: **23 relações no recorte, 22
com fonte na pesquisa B e 1 estimada**. A estimada é nomeada em vez de ficar
como "algumas" — `AIC-901 → AIC-903` (umidade antes da colagem → umidade
final), K = 0,35, θ = 25 s, τ = 30 s, `source: 'assumed'`. Ela existe porque o
caminho do vapor da pré-secagem até a umidade final é
`PIC-514 → AIC-901 → AIC-903` e a segunda perna é a que a pesquisa não cobre.

A tela não esconde isso em três lugares: a tabela "Relações usadas" marca a
linha em âmbar, a faixa da umidade final ganha o selo "inclui relação estimada"
**quando o caminho estimado participou daquele cenário**, e o modo objetivo
avisa na opção que passa por ela.

## 5. Checklist do Pages

Sete pontos na seção 17.4 das notas. Os dois que não são óbvios e que já
quebraram o site antes:

- **`VITE_API_URL` vazia não é o mesmo que ausente.** Uma string vazia aponta o
  `fetch` para o próprio `github.io`, e a tela espera um servidor que não
  existe em vez de cair no instantâneo. O workflow faz `unset` quando ela está
  vazia, e isso tem de continuar.
- **O passo de build tem de ser `npm run build --workspace @mp1/web`.** Trocar
  por um `vite build` direto publica o site sem o instantâneo, que é como quase
  todo mundo o vê.

## Verificação

| passo | resultado |
| --- | --- |
| `npx tsc --noEmit` (web) | limpo |
| `npm run lint` | limpo |
| `npm run format:check` | limpo |
| `npm test` — shared | 372 passaram, 111 pulados |
| `npm test` — web | 333 passaram |
| `npm test` — api | 557 passaram |
| `npm run build` | 16,1 s, sem erro |
| `test:e2e:sem-cena` | **211 passaram** em 15,3 min |
| `test:e2e:cena` | 5 passaram em 2,6 min |
| `capturas` | 24 PNG — 9 telas × 2 larguras + 3 instantes × 2 larguras |

A contagem de ponta a ponta caiu de 213 para 211 entre a Fase 7 e esta: os dois
que sobravam eram o spec temporário da conferência das capturas, apagado depois
de usado.

## Decisões tomadas sozinho

**Os três instantes viraram parte de `capturas.spec.ts`**, e não um script
separado. A alternativa seria um arquivo que ninguém lembra de rodar; dentro do
spec das capturas, eles saem junto com as outras 18 no mesmo comando.

**Os scripts de medição não ficaram no repositório.** Eles medem uma máquina, e
um número medido aqui não vale no CI nem na máquina do Felipe — guardá-los
convidaria alguém a tratá-los como regressão. O que ficou foi o número, com a
data e o método, nas notas. O único limite que vale como teste é o de 30 ms da
simulação de 60 min, e esse já está em `engine.test.ts` desde a Fase 5.

## O que esta fase não fez

Não apagou `api/whatif.ts`, `api/whatif-worker.ts`, `gateway.whatIf` nem
`fetchWhatIf`, como o Felipe pediu na Fase 6 — está no `relatorio-final.md`
como pendência, com o que a remoção encosta.

## Os commits da fase
