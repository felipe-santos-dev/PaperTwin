# Relatório final — layout novo e simulador

Fecha o ciclo de `reference/prompt-layout-e-simulador.md`, Fases 0 a 8. O
trabalho está todo em `main`, **sem push**: `origin/main` continua onde estava
no fim da Fase 5.

## Os commits que estão em `main` e não em `origin/main`

`git log --oneline origin/main..main`, do mais novo para o mais antigo:

```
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

Os das Fases 0 a 5 já estão em `origin/main` e não aparecem aqui. A lista foi
tirada **antes** do commit que traz este arquivo, porque um log não consegue
conter o próprio hash — o commit de cima, quando o Felipe rodar o comando, será
"relatorio final do ciclo", e são treze.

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

São doze no total: quatro da Fase 6, cinco da Fase 7 e três desta.

## Estado final da verificação

Tudo rodado no fim da Fase 8, nesta máquina, com uma sessão só e nada
disputando a porta 4173.

| passo | resultado |
| --- | --- |
| `npx tsc --noEmit` (web) | limpo |
| `npm run lint` | limpo |
| `npm run format:check` | limpo |
| `npm test` — `packages/shared` | 372 passaram, 111 pulados |
| `npm test` — `apps/web` | 333 passaram |
| `npm test` — `apps/api` | 557 passaram |
| `npm run build` | verde, 776 módulos, 16,1 s |
| `npm run -w apps/web test:e2e:sem-cena` | **211 passaram**, 15,3 min |
| `npm run -w apps/web test:e2e:cena` | **5 passaram**, 2,6 min |
| `npm run -w apps/web capturas` | 24 PNG em `docs/capturas/` |

`git status --short` no fim: só `Claude outputs/`, que é pasta solta e não
entra em commit nenhum.

## O que ficou pendente

### 1. O caminho morto da previsão pela rede

`apps/web/src/api/whatif.ts`, `apps/web/src/api/whatif-worker.ts`,
`gateway.whatIf` e `fetchWhatIf` não têm chamador nenhum desde a Fase 6, e
desde a Fase 7 nem indireto — o tradutor que ainda os mantinha perto saiu junto
com `Curvas.tsx` e `Efeitos.tsx`. O worker continua sendo empacotado:
`dist/assets/whatif-worker-*.js`, **75 kB que ninguém importa**.

Não foram apagados de propósito, como o Felipe pediu na Fase 6. A remoção
encosta em duas coisas que não eram destas fases:

- o `gateway`, que é a interface comum de todas as telas com a API;
- a rota `/process/what-if` do `apps/api`, que pode ter outro consumidor — essa
  é uma decisão de produto, não de limpeza.

O caminho mais curto, quando for a hora: apagar os dois arquivos de
`apps/web/src/api/`, tirar `whatIf` do `gateway` e decidir à parte se a rota da
API fica. Os testes que cobriam o caminho pela rede já saíram na Fase 6, então
a remoção não deve derrubar nada.

### 2. A linha de hash do relatório da Fase 7

`reference/relatorio-fase-7.md` lista o hash do próprio commit de registro
(`ed17262`), e essa linha não cabia em nenhum commit da Fase 7 — seria o sexto,
e a regra permite cinco. Ela entrou junto com o registro da Fase 8.

### 3. O vão abaixo do painel mais curto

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

2. **Os doze commits são os doze das tabelas acima**, e nada mais entrou no meio —
   houve uma segunda sessão nesta pasta durante a Fase 6, encerrada pelo
   Felipe, e vale um olhar:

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

6. **Se vier a limpeza do item 1**, ela muda o tamanho do pacote que as notas
   registram (75 kB a menos) — a seção 17.3 precisa do número novo.

## Onde está cada coisa

| o quê | onde |
| --- | --- |
| Relatório de cada fase | `reference/relatorio-fase-{4,6,7,8}.md` |
| Diário do projeto | `docs/progress.md` |
| Material do README | `docs/notas-para-readme.md`, seção 17 |
| Capturas | `docs/capturas/` (no `.gitignore`) |
| Protótipo de referência | `reference/design/papertwin-layout-v2.html` |
| Regras do modo contínuo | `reference/MODO-CONTINUO.md` |
