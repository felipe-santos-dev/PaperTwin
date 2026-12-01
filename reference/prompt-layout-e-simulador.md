# Prompt para o Claude Code — PaperTwin, novo layout das 9 telas + Simulador repaginado

Cole tudo abaixo no Claude Code, na raiz do repo `papeltwin`.

> **Estado em 01/12/2026:** Fases 0, 1 e 2 concluídas. As decisões da Fase 0 (27 relações, catálogo nas faixas, SIMC, 6 cascatas, coluna `kind`, 10 cenários com modo de malha por cenário etc.) estão em `docs/fase-0-levantamento.md`, seção "Decisões tomadas", e **valem por cima deste texto** onde conflitarem. Atenção: a "Fase 3" antiga de `docs/progress.md` (variáveis de processo e TAGs) não é a Fase 3 deste prompt.

---

## Objetivo

Duas frentes num trabalho só:

1. **Layout novo em todas as telas.** Hoje a interface acumula informação: são 4 camadas de navegação, há rolagem dentro de rolagem, os nomes aparecem truncados, o selo "ilustrativo" se repete em todo painel, o gráfico do Turno tem eixos sobrepostos e o site publicado no GitHub Pages fica em "Carregando…" porque depende da API. Cada tela passa a ter uma área principal limpa e seções extras logo abaixo, e só a página rola.
2. **Simulador como carro-chefe, junto com o 3D.** A tela 9 é refeita do zero. A ideia é ver o efeito de uma mudança andar pela máquina, com várias mudanças no mesmo cenário, reprodução no tempo, especificação do papel na enroladeira, causa e efeito, modo objetivo, cenários prontos e comparação A/B.

**A referência visual e funcional é o protótipo** `C:\Users\clari\Downloads\papertwin-layout.html`, um arquivo único em HTML/CSS/JS que funciona sozinho no navegador (teclas 1–9). Ele já roda o motor do simulador em JS. Siga-o no layout, nos textos, nas cores e no comportamento. Onde o protótipo usa dado inventado, use o dado do projeto.

## Regras (valem para todas as fases)

1. **Nada de worktree, branch ou commit.** Edite direto em `C:\Users\clari\OneDrive\Documentos\papeltwin`, na `main`. Os commits são meus.
2. **Uma fase por vez.** Pare ao fim de cada uma e só siga quando eu escrever "fase N".
3. Ao parar, me entregue **no máximo 5 commits sugeridos, num bloco só para colar no terminal**: cada commit com `git add` e o caminho completo de cada arquivo a partir da raiz (sem chaves `{}`), seguido do `git commit -m "..."`.
4. Toda fase termina com typecheck, lint, format:check, testes, build, e2e, capturas em 1920×1080 e 1280×800 e uma seção em `docs/progress.md`.
5. Nenhum dado real de fábrica. Todo número novo do modelo entra com a origem declarada: `fonte` quando vem da pesquisa B ou do catálogo, `estimado` quando não vem.
6. Se algo aqui conflitar com o código, pare e pergunte.
7. **Se você já estiver executando o prompt do simulador de variáveis** (`prompt-simulador-de-variaveis.md`, com 147 variáveis e 226 relações), a Fase 4 dele (tela) é substituída pelas Fases 6 e 7 deste. A tela nova não pode depender da quantidade de relações: tudo sai do catálogo e da tabela de relações.

## Regras de layout (valem para todas as telas)

- **Topo numa linha só:** MP1 · turno · gramatura · velocidade · busca · contador único de alarmes (alta/média/baixa) · selo DEMONSTRAÇÃO com "ao vivo ›" dentro · relógio. Abaixo de 1500 px somem gramatura, velocidade e a busca.
- **Some a faixa das 10 seções do topo.** A escolha de seção vira filtro dentro do Processo, e na Máquina vira um seletor no canto da cena.
- **Some o banner "API disponível · Carregar ao vivo"**, que vira o link "ao vivo ›" do selo.
- **Some o selo "ilustrativo" de dentro dos painéis.** O selo global DEMONSTRAÇÃO basta.
- **Só a página rola.** Nenhum painel tem rolagem própria. Listas longas mostram as primeiras linhas e "ver todas ›". Quando há lista + detalhe, o detalhe fica `position: sticky` ao lado (Processo, Mancais).
- **Cabeçalho de tela:** título, uma linha de contexto com os números que importam, um índice da página com links para as seções de baixo (some abaixo de 1500 px) e as ações à direita.
- **Seções extras** abaixo da área principal, cada uma com título, uma linha de explicação e espaço generoso. Sem cards por cards: os números vão em faixa (como os indicadores do Turno), não em caixas soltas.
- **Interação:** clicar numa linha ou cartão seleciona e atualiza o detalhe. Gráficos mostram o valor ao passar o mouse.
- **Teclas 1–9** continuam. Máquina (8) e Simul. (9) ganham destaque no menu lateral.
- **Nomes de variável sempre inteiros.** Quando não cabem, a coluna sai, não o nome.
- **Componentes compartilhados** (crie ou adapte os que já existem): `Panel`, `SectionTitle`, `PageIndex`, `Seg` (botões segmentados), `Chip`, `RangeBar` (faixa · PV · SP), `Sparkline`, `Lanes` (faixas empilhadas com rótulo à esquerda, valor à direita, banda de especificação, linha de base tracejada, série B tracejada âmbar e cursor de tempo) e `Tooltip`.

---

## Fase 0 — levantamento (sem código de tela)

1. Copie o protótipo para `reference/design/papertwin-layout-v2.html`, sem alterar.
2. Monte uma tabela: cada tela e cada bloco do protótipo → componente atual do repo que vira esse bloco, componente novo ou "não existe dado para isso". Diga de onde sai cada número (API, instantâneo de demonstração ou fixo).
3. **Onde está o motor do "e se" hoje** (front, back Java ou `packages/shared`), em que linguagem, quantas relações tem, se já tem malhas PI e como é chamado. O simulador novo precisa rodar **no navegador**, porque no GitHub Pages não há API. Proponha o caminho: portar o motor para TypeScript no front (reaproveitando os testes do back como referência de números) ou outro, com prós e contras.
4. **Por que o GitHub Pages fica em "Carregando…"**: quais rotas dependem da API e o que falta no instantâneo de demonstração para cada uma.
5. Liste o que no protótipo é suposição minha e precisa de decisão: a relação estimada AIC-901 → AIC-903, as faixas estimadas de WIC-401, PIC-604A e PDIC-702 (ver Fase 6) e qualquer TAG do protótipo que não exista no catálogo.

Pare aqui. Eu aprovo a tabela antes de qualquer código.

## Fase 1 — casca e componentes

- Topo, menu lateral, cabeçalho de tela, índice da página e rolagem única, como nas regras acima.
- Componentes compartilhados da lista acima, com testes de unidade dos que têm lógica (`Lanes`, `RangeBar`).
- Breakpoint de 1500 px.
- Teste e2e que falha se algum elemento dentro de `.page` tiver `overflow: auto` ou `scroll` com conteúdo maior que a altura (rolagem aninhada).
- As telas ainda podem ser as antigas dentro da casca nova.

## Fase 2 — modo demonstração sem API

- Todas as 9 telas abrem e funcionam no GitHub Pages, sem API, a partir do instantâneo de demonstração. Nada de tela presa em "Carregando…".
- Sem API, a rota inicial é `#maquina`. Com API (local), continua `#turno`.
- Erros e estados vazios em português, com o motivo e o que fazer. Nunca mostrar mensagem crua como "Failed to fetch" ou "signal is aborted without reason".
- O link "ao vivo ›" só aparece quando a API responde.
- e2e: build de produção servido sem API, todas as rotas renderizam conteúdo.

## Fase 3 — telas 1 a 4

**1 Turno**
- Indicadores numa faixa só: produção vs. ritmo, eficiência de tempo, refugo, bobinas.
- Linha do tempo com faixas separadas (eventos, velocidade, produção acumulada com projeção e meta, bobinas) e eixo de horas, sem sobreposição. Marcador "agora" e leitura ao passar o mouse (hora, produção, velocidade).
- Painel "Precisa de atenção" = alarmes ativos + pendências da passagem de turno numa lista só, com checkbox para dar baixa na pendência.
- Seções: **Últimos turnos** (produção, eficiência, refugo e quebras dos 4 últimos turnos no mesmo intervalo de minutos) e **Registro de eventos** (tabela com filtro por tipo: alarme, bobina, ronda, setpoint, quebra).

**2 Processo**
- Seções da máquina como chips de filtro, com ponto de alarme na seção que tiver alarme.
- Tabela com 4 colunas: variável (nome inteiro + TAG + "malha" se tiver SP), faixa · PV · SP, PV, última 1 h. Linha fora da faixa em âmbar. Opção "só fora da faixa".
- Detalhe fixo ao lado com abas Tendência e Efeito na folha. Clicar numa linha soma ou tira a variável do gráfico (até 4).
- Seções: **Malhas de controle** (cartões com modo AUTO/MANUAL/CASCATA, PV, SP, saída da válvula e aviso de válvula saturada) e **Setpoints alterados no turno** (hora, malha, de, para, quem, motivo).

**3 Lab.**
- Lista de jumbos com as 6 propriedades principais em marcadores (dentro, fora, em atraso). Clicar destaca a bobina na carta.
- Carta de controle grande, com chips para trocar a propriedade, limites LIC/LSC e alvo.
- Sensor virtual de tração e ensaios na fila.
- Seções: **Laboratório × QCS online** (diferença por bobina para gramatura, umidade e espessura) e **Histórico de laudos** (todas as propriedades).

**4 Bobinas**
- Gantt das bobinas com o trecho fora de QCS em rosa. Clicar seleciona.
- Seção da bobina selecionada: mapa de umidade CD × MD (com valor ao passar o mouse) e perfil MD de gramatura, umidade e espessura com banda de tolerância.
- Seção **Rastreabilidade**: eventos da máquina enquanto a bobina enrolava + destino das bobinas do dia.

## Fase 4 — telas 5 a 8

**5 Mancais**
- Lista por severidade (zona ISO 20816-3, vibração, temperatura, sparkline de 3 dias) + detalhe fixo: 3 números (vibração agora, dias até zona D, dias até 85 °C), gráfico com zonas A/B, C e D, projeção linear e marcador da nota, e botões Abrir nota / Ver na máquina / Histórico de rondas.
- Seções: **Mapa 2D** (36 cilindros, lado comando e acionamento, cor por zona, clique seleciona) e **Vibração × temperatura** (dispersão com o canto "quente e vibrando" marcado).
- O mapa 2D substitui o 3D desta tela, como combinado com o Vitor.

**6 Rondas**
- Passos da ronda + cartões dos pontos (campo × online). Clicar atualiza o detalhe ao lado.
- Seções: **Campo × online por ponto** (halteres com a faixa esperada −3 ± 2 °C) e **Rondas do turno**.

**7 Notas**
- Quadro com 5 colunas (sugeridas, aberta, programada, em execução, encerrada). A sugerida tem borda tracejada e botão "Aceitar e abrir nota", que move o cartão para Aberta.
- Detalhe com o sinal de origem e o histórico.
- Seção **Indicadores do mês**: notas por semana por origem, tempo até encerrar por prioridade e equipamentos com mais notas.

**8 Máquina**
- 3D em tela cheia, sem painéis por cima. Seletor de seção no canto, botões Vapor, Pausar e "Abrir no simulador".
- Seção **Estado por seção** abaixo da cena (10 cartões, clique foca a câmera).

---

## Fase 5 — motor do simulador no navegador

Implemente (ou porte) em TypeScript, num módulo puro sem React, testável sozinho. O protótipo tem a implementação de referência em `simulate()`.

**Modelo**
- Entradas = catálogo com `kind`: `sp` (setpoint de malha), `mv` (atuador) ou `dist` (perturbação), mais base, mín., máx., passo, seção e origem da faixa.
- Saídas = catálogo com base, LIC/LSC de especificação, seção e se é propriedade final do papel.
- Relações FOPDT da `relacoes-fopdt.csv` (entrada, saída, K, θ, τ, observação, origem). **Uma saída pode ser entrada de outra relação** (encadeamento).
- Relação nova, **origem `estimado`**: AIC-901 → AIC-903, K = 0,35, θ = 25 s, τ = 30 s ("umidade que entra na colagem chega à final"). Sem ela, mexer no vapor do G4 não chega à umidade final. Se o modelo novo trouxer essa relação com fonte, use a fonte.
- Faixas com origem `estimado`: WIC-401 (base 1.000, 700–1.300 kN/m), PIC-604A (base 2,0, 1–3 bar) e PDIC-702 (base 20, 0–60 kPa). O resto vem do catálogo e da LISTA-BASE (ponto de operação: 8 m, 1.250 m/min, 75 g/m², umidade 4,8 %).

**Passo**
- dt = 1 s, gravação a cada 5 s, horizonte de 10, 30 ou 60 min.
- Estado de cada relação: `x += (K · u(t − θ) − x) / τ`, onde u é o desvio da entrada em relação à base.
- Mudança do usuário = degrau no instante escolhido (0, 1, 2, 5 ou 10 min). Várias mudanças se somam.

**Malhas (modo automático)**
- Gramatura: PV AIC-902, SP AIC-902-SP, MV FIC-105, λ = 90 s.
- Umidade final: PV AIC-903, SP AIC-903-SP, MV PIC-711, λ = 45 s.
- PI com sintonia lambda: Kc = τ / (K · (λ + θ)), Ti = τ, usando K, θ e τ da relação MV → PV.
- Saída limitada à faixa da MV, com anti-windup (não integra quando satura).
- Em automático, a MV de uma malha não aceita mudança do usuário. Em manual, as malhas ficam paradas e mudar o SP não tem efeito (a tela avisa).

**Análise por saída**
- Pico (valor e instante).
- Chegada: primeiro instante com |Δ| > 1 % da faixa de especificação.
- Tempo fora de especificação.
- Valor final.
- Estabilização: último instante em que se afasta mais de 5 % do pico do valor final.
- **Produção** (t/h) = 8 × velocidade × gramatura × 60 / 10⁶, calculada, não relação.

**Testes**
- Em malha aberta, um degrau reproduz K, θ e τ de cada relação.
- O encadeamento PIC-514 → AIC-901 → AIC-903 chega com o atraso somado.
- Em automático, um degrau de +50 m/min devolve a gramatura ao SP e a malha de umidade compensa.
- Anti-windup: com a MV saturada, o integrador não cresce.
- Mudança agendada em 2 min não mexe em nada antes de 2 min.
- Medir o tempo de uma simulação de 60 min (alvo: abaixo de 30 ms) para poder rodar a cada movimento do slider.

## Fase 6 — tela do Simulador, parte de cima

Layout do protótipo: barra de reprodução no topo e, abaixo, três colunas na altura da tela.

- **Barra de reprodução:** ▶/❚❚ (atalho: espaço), tempo atual / horizonte, linha do tempo arrastável, velocidade (10×, 30×, 90×), malhas Automático/Manual e horizonte (10, 30, 60 min).
- **Mudanças do cenário (esquerda):**
  - Um cartão por mudança: TAG, tipo com cor (setpoint em violeta, atuador em azul, perturbação em âmbar), nome, base → valor, slider, Δ e instante de aplicação.
  - "+ Adicionar" abre um seletor com busca, agrupado em Setpoints, Malhas e atuadores e Perturbações ("entra no processo, ninguém controla"). Desabilita o que já está no cenário e as MVs de malha em automático, dizendo o motivo.
  - Em automático, a ação de cada malha aparece como cartão tracejado com a curva da MV.
  - Rodapé: "nada é escrito na máquina" e "limpar".
  - O slider recalcula ao vivo sem perder o foco.
- **Mapa de propagação (centro):**
  - Frase de resultado gerada pela análise, com as duas saídas mais afetadas em relação à especificação. Exemplo: "Com velocidade da máquina em 1.300 m/min, a gramatura cai 2,78 g/m² no pico (em 01:40) e a malha traz de volta, e passa 3 min fora de especificação; …".
  - Faixa de acionamentos (velocidade) atravessando a máquina.
  - Uma caixa por seção (Preparo, Caixa e formação, Prensas, Pré-secagem, Speed Sizer, Pós-secagem, Calandra, QCS · enroladeira, Laboratório). Borda azul = mexeu, branca = efeito chegou, vermelha = fora de especificação. Mostra o tempo de chegada e até 6 variáveis com o Δ no instante do cursor (entrada em azul, malha em violeta).
  - Linha do papel embaixo, com a frente de propagação, e a linha "Quando chega em cada seção" com os tempos de chegada e o cursor.
  - Clicar numa seção filtra as curvas da seção de baixo.
- **Papel na enroladeira (direita):** produção (t/h e Δ), minutos fora de especificação, tempo até estabilizar e as propriedades finais com barra de especificação, base, valor no instante do cursor e Δ. Linha fora fica vermelha.
- Tudo acompanha o cursor durante a reprodução.

## Fase 7 — tela do Simulador, seções de baixo

- **Resposta no tempo:** `Lanes` com entradas (azul), ações das malhas (violeta) e saídas que mexeram. Cada uma mostra a banda de especificação, a linha "sem mexer", a série B, o cursor, o valor no cursor, pico e instante, e o selo "inclui relação estimada" quando uma relação estimada foi usada. O chip do filtro de seção tem ×.
- **Fixar como B / Limpar B:** guarda o resultado atual e o mostra tracejado em âmbar nas curvas.
- **Causa e efeito:**
  - Grafo em colunas (entradas → intermediárias → propriedades finais), só com as relações usadas no cenário. Seta azul = ganho positivo, âmbar = negativo, tracejada = estimada.
  - Ao passar o mouse na seta: K, θ, τ, observação e origem.
  - As malhas aparecem como laço violeta tracejado ("malha AIC-902 corrige com FIC-105").
  - Ao lado, a tabela "Relações usadas (n de total)" com origem "pesquisa B" ou "estimado".
- **Modo objetivo:**
  - O usuário escolhe uma propriedade final e o alvo (slider com a especificação marcada).
  - Para cada relação que chega nela: Δu = Δy / K (para caminho encadeado, multiplique os ganhos), viabilidade dentro da faixa, tempo até 63 % (θ + τ somados), efeitos colaterais pelas outras relações da mesma entrada (vermelho se sair da especificação).
  - Em automático, a primeira opção é mudar o SP da malha, quando ela existe. As outras recebem o aviso "em automático a malha desfaz esse efeito (só vale em manual)".
  - Ordenação: viável, depois sem briga com malha, depois menos colaterais fora, depois mais rápido.
  - Botão "Simular" em cada opção carrega a mudança e volta ao topo.
- **Cenários prontos (8 cartões, um clique carrega e já reproduz):**
  1. Troca de grade 75 → 78 g/m² (AIC-902-SP = 78)
  2. Subir a velocidade para 1.300 m/min
  3. Massa chega mais diluída (AIC-104 = 3,40, perturbação)
  4. Mais refino para ganhar tração (JIC-101 = 70)
  5. Economizar vapor no G4 (PIC-514 = 190)
  6. Mais carga na calandra (WIC-801 = 140)
  7. Velocidade 1.300 em 0:00 + PIC-514 = 280 em 2:00
  8. Curl: diferencial de vapor entre faces (PDIC-702 = 40)
- **Cabeçalho:** "modelo FOPDT · N relações · M com fonte · malhas em automático/manual", tirado do modelo, nunca fixo no código.
- **"Levar ao Processo"** abre a tela Processo com a proposta de setpoint preenchida. Só vale para setpoints de malha e continua exigindo motivo, como hoje.
- **e2e:**
  - carregar o cenário 2, reproduzir e conferir que a gramatura passa fora e volta;
  - alternar para manual e conferir que fica fora;
  - modo objetivo para umidade 4,60 % sugere primeiro o SP;
  - "Fixar como B" aparece nas curvas;
  - clicar numa seção do mapa filtra as curvas.

## Fase 8 — fechamento

- Regenerar o instantâneo de demonstração com tudo o que as telas novas leem.
- Medir antes × depois: tamanho do bundle, tempo até a primeira tela, tempo de uma simulação de 60 min e tempo de reação do slider.
- Capturas finais das 9 telas em 1920 e 1280, mais o Simulador em 3 instantes do cenário 2 (0:00, 1:40 e 7:00), em `docs/capturas/`.
- `docs/notas-para-readme.md`: o que mudou para quem usa, quantas relações têm fonte e quantas são estimadas, e quais valores são estimados.
- Checklist de deploy do GitHub Pages, incluindo a rota inicial sem API.

Comece pela Fase 0.
