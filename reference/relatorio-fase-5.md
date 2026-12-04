# Relatório da Fase 5

O motor do simulador no navegador: um módulo puro, sem React, sem rede e sem
relógio, em `packages/shared/src/simulation/scenario/`. Entra um cenário — as
mudanças e o modo das malhas —, sai a trajetória de cada entrada e de cada saída
ao longo do horizonte, mais a leitura de cada saída.

Ele mora num subcaminho só dele, `@mp1/shared/simulation/scenario`, e não no
barril de `simulation`. Quem usa isto é uma tela, e só uma: se entrasse no
barril, a API — que importa `simulation` inteiro — carregaria o catálogo de
entradas e saídas da tela sem usar nada dele.

## Os três arquivos

| arquivo            | o que é                                                      |
| ------------------ | ------------------------------------------------------------ |
| `catalog.ts`       | o recorte do simulador: 16 entradas, 12 saídas, 2 malhas     |
| `engine.ts`        | o laço: FOPDT encadeado, os dois PI, a análise por saída     |
| `index.ts`         | o subcaminho                                                 |

## O catálogo é um recorte, e não um catálogo paralelo

O catálogo do processo tem 147 variáveis e serve ao gêmeo que roda sozinho. Este
é o recorte do simulador: as dezesseis entradas que alguém move e as doze saídas
em que o efeito aparece.

**Nome e unidade vêm do catálogo do processo**, resolvidos na carga, e não
escritos à mão aqui. Duas listas com o mesmo nome escrito à mão divergem — uma
renomeia a variável e a outra não, e aí a mesma TAG tem dois nomes em duas telas.
O teste que cobra isso já pegou um caso real: a `XHIC-202` tinha ficado com
unidade vazia, e o catálogo diz `adim.`; sem a unidade a tela mostraria "1,015"
sem dizer que é uma relação.

O que está escrito aqui é só o que o catálogo do processo não tem: o tipo da
entrada (`sp`, `mv`, `dist`), o passo do controle, o ponto de operação e os
limites de especificação da saída.

**O tipo da entrada não é decoração.** `sp` é setpoint de malha e só tem efeito
em automático; `mv` é atuador, e em automático a MV de uma malha fechada não
aceita mudança do usuário, porque quem manda nela é a malha; `dist` é
perturbação, e vale nos dois modos. Sem essa distinção a tela não consegue dizer
por que uma mudança não fez nada — e "não fez nada" sem motivo é a pior resposta
que um simulador dá.

### O ponto de operação está num teste

As bases são a LISTA-BASE: 8 m de folha, 1.250 m/min, 75 g/m², umidade final
4,8 %. Elas são o zero de tudo, porque as relações FOPDT trabalham em desvio —
uma base errada desloca todas as curvas de uma vez, **sem erro nenhum
aparecendo**. Por isso os quatro números estão escritos num teste, e não só no
catálogo.

### O que é estimado está marcado

- **Três faixas**, que a pesquisa não dá: `WIC-401` (1.000, 700–1.300 kN/m),
  `PIC-604A` (2,0, 1–3 bar) e `PDIC-702` (20, 0–60 kPa). Ficam com
  `range: 'estimado'` para a tela dizer isso ao lado do controle — um cenário
  montado sobre uma faixa inventada precisa dizer que a faixa é inventada. Um
  teste cobra que sejam exatamente estas três, e que todo o resto diga
  `catálogo`.
- **Uma relação**, `AIC-901 → AIC-903` (K = 0,35, θ = 25 s, τ = 30 s), com
  `source: 'assumed'`. A umidade antes da colagem era saída de duas relações
  medidas e entrada de nenhuma. Na máquina ela é: a água que entra no Speed
  Sizer sai pela umidade final, com o atraso do trecho entre os dois scanners.
  Sem essa ligação, mexer no vapor do G4 não chega à `AIC-903` e o simulador
  responde "não muda nada" a uma mudança que move a propriedade final do papel.
  Se a pesquisa trouxer essa relação medida, é ela que vale e esta linha sai.

## O laço

dt = 1 s, gravação a cada 5 s, horizonte de 10, 30 ou 60 min. Cada relação
guarda um estado e integra `x += (K · u(t − θ) − x) / τ`, onde `u` é o desvio da
entrada em relação à base. A saída é a soma dos estados das relações que
terminam nela, mais a base dela.

**Por que passo a passo, e não a resposta analítica.** A FOPDT isolada é uma
linha de fórmula. Quatro relações somadas na mesma saída, com encadeamento e um
PI saturando no meio, não é — e escrevê-la seria uma segunda implementação da
física, que divergiria da primeira na terceira casa e depois na primeira.

**O histórico existe por causa do tempo morto.** `u(t − θ)` pede o valor de θ
segundos atrás, e θ chega a 270 s na relação do refino. O motor guarda a série
inteira de cada TAG e lê para trás. É esse mesmo histórico que faz o
encadeamento funcionar: uma saída que é entrada de outra relação é lida pelo
mesmo caminho, com o atraso dela.

**Mudanças que se somam, e mudanças que se substituem.** Entradas diferentes se
somam — o modelo é linear em desvio, e um teste prova a superposição: o efeito
de mexer na velocidade mais o de mexer na consistência dá exatamente o de mexer
nas duas. Duas mudanças na **mesma** TAG não se somam, porque cada mudança é um
destino absoluto: vale a mais recente. As mudanças são ordenadas por tempo antes
do laço, para não valer a que a tela montou primeiro.

## As malhas

Gramatura (PV `AIC-902`, SP `AIC-902-SP`, MV `FIC-105`, λ = 90 s) e umidade
final (PV `AIC-903`, SP `AIC-903-SP`, MV `PIC-711`, λ = 45 s). PI com sintonia
lambda: `Kc = τ / (K · (λ + θ))` e `Ti = τ`, com K, θ e τ **da relação MV → PV**
— a sintonia não é escrita, é derivada, e um teste refaz a conta.

Dois cuidados que o prompt pede, e que um simulador sem eles mente:

- **Saída limitada à faixa da MV, com anti-windup.** Com a válvula no fim de
  curso o integrador para. Sem isso, um degrau que a malha não consegue
  compensar faz a integral crescer durante a saturação, e quando o erro muda de
  sinal a malha fica minutos presa desfazendo integral acumulada em vez de
  responder. O teste é o caso: um setpoint impossível, a MV na trava, o setpoint
  de volta à base — e a MV volta para perto da base, o que sem anti-windup não
  aconteceria.
- **A MV não aceita mudança em automático.** Aceitar o degrau e deixar a malha
  desfazê-lo no mesmo passo daria uma curva que sobe e volta — um transitório
  que a máquina não tem, porque lá o operador não consegue mexer na válvula com
  a malha em automático.

## A análise por saída

Pico (valor e instante), chegada (primeiro instante com |Δ| > 1 % da faixa de
especificação), tempo fora de especificação, valor final e estabilização
(último instante em que se afasta mais de 5 % do pico do valor final).

**O limiar é 1 % da faixa, e não um número fixo**, porque 0,01 é muito para o
curl (faixa de 10 mm) e pouco para a consistência da água branca (faixa de
0,23 %). Com a faixa como régua, as doze saídas usam o mesmo critério apesar de
medirem coisas de ordens diferentes.

**A estabilização é varrida de trás para a frente**: o último ponto que ainda
estava longe, e não o primeiro que entrou na banda — que uma oscilação satisfaz
cedo demais. A banda é 5 % do pico com o limiar como piso, porque num cenário em
que a saída mal se move 5 % do pico é ruído de arredondamento.

**A produção é conta, não relação**: 8 × velocidade × gramatura × 60 / 10⁶, em
t/h. No ponto de operação dá 45 t/h, e isso está num teste.

## O custo: de 88 ms para bem abaixo de 30 ms

O prompt pede abaixo de 30 ms numa simulação de 60 min, porque esta função é o
que responde ao arrastar de um controle — ela precisa custar menos que um quadro
de animação.

A primeira versão, escrita com um `Map<string, number>` por TAG (que é como o
motor se lê melhor), custou **88 ms**: três vezes o alvo. O que custava não era
a física, eram os nomes — dois `Map` novos por passo, 3.601 passos, e uma busca
por string a cada leitura.

A correção foi resolver as TAGs em **índices inteiros na carga do módulo**: um
plano com `driverSlot`, `outputSlot`, atraso em passos e 1/τ por relação, e o
laço mexendo só em `Float64Array` com índice inteiro, sem alocar nada por passo.
A física ficou linha por linha a mesma. A mediana passou a ficar com folga
abaixo dos 30 ms — o teste do custo roda dez simulações de 60 min e o Playwright
reporta o arquivo inteiro em 33 ms.

As séries do histórico são `Float32Array`: são 28 séries de até 3.601 pontos,
lidas a cada passo, e 32 bits sobram para desvios de processo.

## Os testes

154 no total, nos dois arquivos. Os que o prompt pede, nominalmente:

| o que o prompt pede                          | onde está                                      |
| -------------------------------------------- | ---------------------------------------------- |
| um degrau reproduz K, θ e τ de cada relação  | 23 testes, um por relação do cenário           |
| encadeamento PIC-514 → AIC-901 → AIC-903     | `chega na umidade final com o atraso somado`   |
| +50 m/min devolve a gramatura ao SP           | `devolvem a gramatura ao SP depois de +50 m/min` |
| anti-windup com a MV saturada                | `não travam depois de saturar`                 |
| mudança em 2 min não mexe em nada antes      | `o degrau agendado em 2 min não mexe em nada`  |
| tempo de uma simulação de 60 min             | `roda uma simulação de 60 min abaixo de 30 ms` |

### Duas coisas que os testes me obrigaram a fazer direito

**O τ é identificado da série, não conferido num ponto.** A primeira versão lia
"o valor em θ + τ" e cobrava 63 %. Isso falhou na `PIC-604A`, que tem τ = 7 s:
com gravação de 5 em 5 s, "θ + τ" cai no ponto seguinte da grade e dá 75 % onde
a exponencial dá 63 %. **Era diferença da grade, não do modelo** — e afrouxar a
tolerância para 20 % teria escondido um erro de modelo de verdade. Então o teste
procura o primeiro instante gravado que passa dos 63,2 % e cobra que ele caia em
θ + τ, com folga de um intervalo de gravação mais 10 % de τ: exatamente o quanto
a grade e o passo de Euler podem deslocar a travessia.

**O encadeamento prova o atraso somado, e não só que chegou.** O teste cobra que
a `AIC-903` não se mexa, nem um pouco, antes dos 45 s (20 s de uma relação mais
25 s da outra), que o meio do caminho já esteja andando antes disso, e que o
valor final seja o produto dos dois ganhos. As três juntas é que distinguem
"encadeou" de "ligou direto".

## A verificação

| passo              | resultado                                            |
| ------------------ | ---------------------------------------------------- |
| `typecheck`        | verde                                                |
| `lint`             | verde                                                |
| `format:check`     | verde                                                |
| `test` (`shared`)  | verde — **557 em 22 arquivos** (403 antes da fase)¹   |
| `build`            | verde                                                |
| `e2e`              | sem tela nesta fase; a suíte continua verde          |

¹ O catálogo e o motor não mudaram nenhum teste que já existia: as 403 que
havia continuam passando, inclusive as de `relations.test.ts`, que a relação
estimada nova atravessa.

## O que esta fase não faz

Nenhuma tela. O motor está pronto e testado sozinho, que é o que o prompt pede
— a tela do Simulador que o usa é a Fase 6 (parte de cima) e a Fase 7 (as seções
de baixo). O `SCHEDULE_AT_S` (0, 1, 2, 5 e 10 min) e o `HORIZONS_S` (10, 30 e
60 min) já estão exportados para ela.

## Arquivos, por commit

Três commits, feitos depois da verificação verde, e separados dos da Fase 4.

**1. A relação estimada que liga a colagem à umidade final**

```
packages/shared/src/process/relations.ts
```

**2. O motor de cenários**

```
packages/shared/src/simulation/scenario/catalog.ts
packages/shared/src/simulation/scenario/catalog.test.ts
packages/shared/src/simulation/scenario/engine.ts
packages/shared/src/simulation/scenario/engine.test.ts
packages/shared/src/simulation/scenario/index.ts
packages/shared/src/simulation/index.ts
packages/shared/package.json
```

**3. O registro da fase**

```
reference/relatorio-fase-5.md
docs/progress.md
```
