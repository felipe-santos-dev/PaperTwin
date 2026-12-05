/**
 * Os textos de ajuda dos blocos, num arquivo só.
 *
 * Três linhas por bloco, sempre as mesmas três: o que o bloco mostra, como ler
 * o que está ali e o que dá para clicar. Quem abre o "?" não está lendo um
 * manual — está no meio de um turno, com uma dúvida pontual, e quer a resposta
 * em cinco segundos.
 *
 * Os textos moram aqui, e não ao lado de cada painel, por dois motivos: dá para
 * ler todos de uma vez e perceber que dois blocos explicam a mesma coisa de
 * jeitos diferentes, e dá para um teste cobrar que nenhum painel ficou sem.
 *
 * A chave é `tela.bloco`. `HelpKey` sai daqui, então painel com chave inventada
 * não compila.
 */

export interface BlockHelp {
  /** O que o bloco mostra. Uma frase. */
  readonly shows: string;
  /** Como ler o que está ali: a convenção que não é óbvia à primeira vista. */
  readonly read: string;
  /** O que dá para clicar — ou que não há clique nenhum, quando é o caso. */
  readonly click: string;
}

export const HELP = {
  // Turno

  'turno.linha-do-tempo': {
    shows:
      'Velocidade, produção acumulada e as bobinas do turno no mesmo eixo de horas, com os eventos marcados em cima.',
    read: 'A faixa vermelha é o tempo parado por quebra. A área mais clara à direita ainda não aconteceu. A produção é a integral de XI-0001, então ela anda durante a bobina em curso.',
    click:
      'Um evento abre o que ele é; uma bobina abre a tela de Bobinas. Os botões à direita trocam a janela.',
  },
  'turno.placar': {
    shows: 'Produção, eficiência de tempo, refugo e bobinas do turno, até agora.',
    read: 'Na produção, a barra é o acumulado e o traço é o ritmo da meta neste instante: atrás do traço, o turno está devendo. Refugo e eficiência têm a meta marcada na própria barra.',
    click: 'Nada aqui é clicável: é leitura. O `title` de cada indicador traz a conta inteira.',
  },
  'turno.atencao': {
    shows:
      'O que pede ação agora: os alarmes em pé, um por TAG, e as pendências da passagem de turno.',
    read: 'No alarme, o quadradinho é a prioridade (1 é a pior) e ao lado vem há quanto tempo ele está em pé. A pendência diz de onde veio, e a contagem do grupo é o que ainda não foi marcado.',
    click:
      'O alarme abre a tendência da TAG em Processo. A caixinha risca a pendência só na tua tela, sem mandar nada para a API.',
  },
  'turno.ultimos-turnos': {
    shows: 'Produção, eficiência de tempo, refugo e quebras dos últimos turnos.',
    read: 'Todos os turnos são cortados no mesmo minuto do turno em curso, senão um turno inteiro ganharia de meio turno sem querer. A barra azul é o turno de agora.',
    click: 'Nada aqui é clicável: é comparação.',
  },
  'turno.registro': {
    shows: 'Todos os eventos da janela em tabela, do mais recente para o mais antigo.',
    read: 'É a mesma lista que a linha do tempo desenha, por extenso. A segunda linha de cada evento traz o detalhe: a causa provável da quebra, o motivo do setpoint, os achados da ronda.',
    click:
      'Os chips acima ligam e desligam cada tipo. No fim da linha, a quebra abre o replay, a bobina abre Bobinas e a TAG abre a tendência.',
  },

  // Processo

  'processo.variaveis': {
    shows:
      'As variáveis da seção escolhida em quatro colunas: variável, faixa, PV e a última hora.',
    read: 'Na barra, a parte clara é a faixa L–H e as marcas altas são LL e HH; a barra vertical é o PV e o triângulo é o SP — que por isso não tem coluna própria. Fora da faixa, o PV ganha a cor da prioridade.',
    click:
      'Clicar numa linha soma ou tira a variável do gráfico ao lado, até quatro. "Só fora da faixa" esconde o que está em ordem.',
  },
  'processo.malhas': {
    shows: 'Um cartão por malha da seção: PV, SP e a saída da malha de campo.',
    read: 'CASCATA sai da estrutura do modelo — a medida de qualidade manda na malha de campo —, e a API não informa o modo do controlador. A saída é a posição da MV na faixa dela; sem MV no dado, ela sai como travessão.',
    click: 'Nada aqui é clicável: é leitura.',
  },
  'processo.setpoints-turno': {
    shows: 'As alterações de setpoint da seção: hora, malha, de, para, quem e motivo.',
    read: 'O motivo começa pela categoria que o formulário obriga, porque a API não tem campo separado para ela. O valor anterior é o que o servidor leu no instante da escrita.',
    click: 'O nome da malha abre a variável na tabela e na tendência.',
  },
  'processo.tendencia': {
    shows: 'Até quatro TAGs no mesmo eixo de tempo, cada uma na sua faixa.',
    read: 'Cada faixa tem escala própria — as curvas não se comparam entre si. A banda clara é L–H, a marca azul é uma alteração de setpoint e a colorida é alarme.',
    click: 'O × tira a TAG. Os botões escolhem a janela; a tela mostra o que a fonte cobrir.',
  },
  'processo.setpoint': {
    shows: 'A escrita de setpoint da malha escolhida.',
    read: 'O motivo é obrigatório e fica gravado com quem escreveu e quando. Malha escrava de cascata e modo de demonstração não aceitam escrita, e a tela diz por quê.',
    click:
      'Escrever grava de verdade na simulação. "Simular esta malha" abre a tela de Simulação com ela, para ver a resposta antes. O registro do que já foi escrito está ao lado.',
  },
  'processo.refino': {
    shows:
      'A energia de refino das últimas horas e, embaixo, o que o laboratório mediu nas bobinas do período.',
    read: 'As duas faixas têm escalas diferentes: o que vale é o formato, não a altura. O efeito do refino é lento — minutos entre mexer e aparecer na folha.',
    click: 'Nada aqui é clicável: é leitura.',
  },

  // Simulação

  // `simulacao.entrada` saiu na Fase 6, junto com o painel que ela explicava:
  // a coluna da esquerda virou "Mudanças do cenário", com cartão por mudança.
  'simulacao.mudancas': {
    shows:
      'Um cartão por mudança do cenário: a TAG, o tipo, o valor novo e o instante em que ela entra.',
    read: 'A cor é o tipo: violeta é setpoint (ordem ao controle), azul é atuador (a mão na válvula) e âmbar é perturbação (ninguém controla). O cartão tracejado não é escolha sua: é a malha corrigindo.',
    click:
      '"+ Adicionar" abre a busca. Em automático, a saída de uma malha aparece desabilitada com o motivo — quem escreve nela é o controle; para mexer nela, passe as malhas para manual. Nada aqui é escrito na máquina.',
  },
  'simulacao.propagacao': {
    shows:
      'Por onde o efeito anda na máquina: uma caixa por seção, o tempo que ele leva para chegar em cada uma e o que mudou lá no instante do cursor.',
    read: 'Borda azul é onde você mexeu, branca é onde o efeito chegou e vermelha é onde algo está fora da especificação no instante do cursor. O tempo no canto da caixa é quando o efeito chega ali, e sai dos atrasos das relações; os Δ são do cursor.',
    click:
      'Clicar numa seção filtra as curvas da seção de baixo. Arrastar a barra de reprodução move o cursor, e todos os números da tela andam junto.',
  },
  'simulacao.enroladeira': {
    shows:
      'O que sai da máquina no cenário: produção, minutos fora de especificação, tempo até estabilizar e as propriedades finais do papel.',
    read: 'Cada propriedade mostra a faixa de especificação, o valor base, onde ela está no instante do cursor e o Δ. A linha fica vermelha quando o valor sai da faixa — é o papel que seria refugo.',
    click: 'Os números acompanham o cursor da barra de reprodução.',
  },
  'simulacao.curvas': {
    shows:
      'Uma faixa por variável que se moveu: primeiro o que você mexeu, depois o que a malha fez, depois o que isso faz com o papel.',
    read: 'A cinza tracejada é sem mexer, a colorida é o cenário, a âmbar tracejada é o B fixado e a banda ao fundo é a especificação. O que se lê é a distância entre elas. A vertical é o instante do cursor.',
    click:
      '"Fixar como B" congela o cenário de agora para comparar com o próximo. Clicar numa seção do mapa filtra as faixas, e o chip com × desfaz.',
  },
  'simulacao.causa': {
    shows:
      'O caminho que este cenário percorreu no modelo, em colunas: o que você mexeu, a variável do meio por onde o efeito passou e a propriedade final onde ele chegou.',
    read: 'A borda esquerda é a cor do papel do nó: azul é o que você mexeu, violeta é o que a malha mexeu sozinha. A borda vermelha é a saída fora da especificação no fim do horizonte, e o ↺ é a malha corrigindo.',
    click: 'Nada aqui é clicável: é o desenho do que a tela acabou de calcular.',
  },
  'simulacao.relacoes': {
    shows:
      'Uma linha por relação que este cenário percorreu, com o ganho, o tempo morto, a constante de tempo e de onde o número saiu.',
    read: '"n de 23" diz quantas das relações do modelo o cenário usou. "pesquisa B" é número com fonte; "estimado" é ajuste de ordem de grandeza, e o que sai dele é indicação, não previsão.',
    click: 'Nada aqui é clicável: é a prestação de contas do modelo.',
  },
  'simulacao.objetivo': {
    shows:
      'A pergunta ao contrário: escolha uma propriedade do papel e o valor onde quer chegar, e as opções aparecem ao lado.',
    read: 'A faixa do controle é a especificação com 30 % de folga de cada lado, para caber o pedido de quem já está fora. A conta é de regime permanente: Δu = Δy ÷ K, sem trajetória.',
    click: 'Um chip troca a propriedade; o controle escolhe o alvo e a lista ao lado se refaz.',
  },
  'simulacao.objetivo-opcoes': {
    shows: 'Onde mexer para chegar ao alvo, da melhor opção para a pior, com o que cada uma custa.',
    read: 'A ordem é viabilidade, briga com a malha, efeitos colaterais fora de especificação e só então rapidez. O tempo é até 63 % do efeito (θ + τ). Em automático, o setpoint da malha vem primeiro.',
    click:
      '"Simular" carrega a mudança no cenário, e aí o motor responde com a curva inteira. A opção fora da faixa do controle fica desabilitada, com o motivo.',
  },
  'simulacao.cenarios': {
    shows: 'Oito cenários prontos, cada um com as mudanças que ele carrega e o que ele ensina.',
    read: 'Eles não são exemplos bonitos: cada um mostra uma coisa que o modelo sabe e que uma tabela não conta — a malha devolvendo o desvio, o tempo morto longo, o caminho de duas pernas.',
    click: 'Um clique carrega as mudanças, volta o cursor para 00:00 e já reproduz.',
  },

  // Replay de quebra

  'quebra.linha': {
    shows: 'Os 10 min antes da quebra, com as três variáveis que saíram do normal primeiro.',
    read: 'A faixa clara é o normal daquela hora e o tracejado horizontal é a média dela; o tracejado vertical vermelho é onde a variável saiu. A linha azul é o cursor, e a curva só é desenhada até ele.',
    click:
      '"Reproduzir" anda com o cursor; 1×, 4× e 16× mudam a velocidade. Arrastar a barra vai direto a um instante.',
  },
  'quebra.variaveis': {
    shows: 'As variáveis observadas, na ordem em que saíram do normal.',
    read: 'As recuadas desviaram depois de alguma que as move no grafo de relações: são consequência, não origem. As apagadas ainda não desviaram no instante do cursor.',
    click:
      'Clicar numa variável troca o gráfico ao lado pela dela; uma TAG parada abre a tendência.',
  },
  'quebra.local': {
    shows:
      'Onde a folha arrebentou, quantas quebras anteriores ali começaram igual e as notas abertas da seção.',
    read: 'A faixa vermelha no mapa é a seção da quebra. O padrão conta coincidências das quebras guardadas; ele não prevê a próxima nem afirma causa.',
    click: 'Uma nota abre a tela de Notas nela.',
  },

  // Laboratório

  'laboratorio.jumbos': {
    shows: 'As últimas bobinas fechadas, com as seis propriedades principais em marcadores.',
    read: 'Quadrado rosa é fora da especificação, círculo cheio é dentro e círculo vazado é ensaio que ainda não saiu. As dezenove propriedades inteiras estão na seção "Histórico de laudos".',
    click: 'Clicar numa bobina destaca o laudo dela na carta de controle ao lado.',
  },
  'laboratorio.carta': {
    shows: 'A carta de controle da propriedade escolhida, bobina a bobina.',
    read: 'LSC e LIC são a média ± 3σ de uma base que deixa as cinco últimas bobinas de fora — senão o desvio recente alargaria o próprio limite. LIE e LSE são a especificação, e o Cpk sai da mesma base.',
    click:
      'Os chips trocam a propriedade; as outras treze estão no seletor ao lado. O ponto grande é a bobina escolhida na lista.',
  },
  'laboratorio.laudos': {
    shows: 'Todas as propriedades de laboratório das últimas bobinas, em tabela.',
    read: 'Rosa é fora da especificação e rosa claro é no limite (10 % da faixa). "Atraso" é ensaio que era desta bobina e não saiu; célula vazia é ensaio que não era dela.',
    click: 'Nada aqui é clicável: é o registro.',
  },
  'laboratorio.fila': {
    shows: 'Os ensaios que passaram do prazo e os que estão por vir.',
    read: 'A barra é tempo decorrido contra prazo. "Na fila" é bobina ainda em formação, com a troca prevista pela mediana das últimas.',
    click: 'Nada aqui é clicável: é leitura.',
  },
  'laboratorio.lab-qcs': {
    shows: 'O que o laboratório mediu contra o que o scanner mediu na mesma bobina.',
    read: 'A coluna QCS é a média do scanner na janela da bobina, amostrada no tempo. O Δ acima da tolerância — um quarto da faixa de especificação — fica âmbar: é hora de conferir a calibração.',
    click: 'Nada aqui é clicável: é leitura.',
  },

  // Bobinas

  'bobinas.lista': {
    shows: 'Uma faixa por bobina jumbo do dia, no comprimento que ela tem.',
    read: 'A parte escura é o papel dentro da tolerância do QCS e a clara é o que saiu dela. O traço vertical é quebra. A bobina em formação tem o comprimento estimado por tempo × velocidade.',
    click: 'Clicar na faixa abre a bobina nos painéis ao lado.',
  },
  'bobinas.rastreabilidade': {
    shows: 'Os eventos da máquina na janela em que a bobina escolhida enrolava.',
    read: 'É a mesma lista de eventos do Turno, recortada pelo início e pelo fim da bobina: alarme, troca de setpoint, troca de gramatura, quebra e retenção. Sem evento, a bobina enrolou sem nada acontecer.',
    click: 'Uma quebra abre o replay dos 10 min anteriores a ela.',
  },
  'bobinas.destino': {
    shows: 'Onde as bobinas fechadas do período pararam, e o motivo mais repetido.',
    read: 'A retenção do laboratório ganha do destino da API: a bobina retida está retida, e não aprovada, senão a soma passaria do número de bobinas. A bobina em formação não entra, porque ainda não tem destino.',
    click: 'Nada aqui é clicável: é o fechamento do dia.',
  },
  'bobinas.mapa': {
    shows: 'A umidade da bobina escolhida ao longo da largura e do comprimento.',
    read: 'Cada coluna é um trecho do comprimento e cada linha é uma zona da largura, de LC a LA. A escala sai da média e do 2σ CD reais da bobina.',
    click:
      'Passar o mouse numa célula dá a umidade dela, a zona CD e em que quilômetro da bobina ela está.',
  },
  'bobinas.perfil': {
    shows: 'Gramatura, umidade e espessura da bobina ao longo do comprimento.',
    read: 'A linha é a média na largura, e o eixo é o comprimento da bobina. A banda é a tolerância da TAG, e a escala é a dela — não a dos dados —, para duas bobinas se compararem. Um vão sem série corta a linha em vez de atravessá-lo.',
    click: 'Nada aqui é clicável: é leitura.',
  },

  // Mancais

  'mancais.ranking': {
    shows: 'Os mancais monitorados, do pior para o melhor.',
    read: 'A ordem é a vibração dividida pela fronteira C→D do próprio mancal, o que deixa comparar mancais de classes diferentes. A barra mostra as quatro zonas da ISO 20816-3 e o traço é o valor no início da janela.',
    click:
      'Clicar escolhe o mancal nos painéis ao lado. "Mostrar todos" abre os que estão em ordem.',
  },
  'mancais.detalhe': {
    shows: 'A vibração e a temperatura do mancal escolhido, na janela que a API devolve.',
    read: 'As faixas de fundo são as zonas da ISO. A linha pontilhada é projeção da tendência, e ela só aparece quando a inclinação passa do próprio ruído do ajuste. Rolamento degrada acelerando, então a data real chega antes da projetada.',
    click: 'As marcas na linha do tempo abrem a nota e a ronda daquele ponto.',
  },
  'laboratorio.sensor': {
    shows:
      'A tração MD estimada entre uma análise e outra, com a faixa de incerteza e os laudos marcados.',
    read: 'A faixa de fundo é a especificação; a linha é a estimativa e a área em volta é a incerteza que ela declara. Os pontos são os laudos, no instante da amostra, e o degrau na linha é um laudo entrando e corrigindo o viés.',
    click:
      'Nada aqui é clicável: é leitura. A coluna da tração MD na matriz ao lado mostra os mesmos laudos.',
  },
  'mancais.sugestao': {
    shows:
      'A nota que a tendência deste mancal propõe, já preenchida: sintoma, prioridade, se exige parada e as evidências.',
    read: 'Ela nasce sem número — só ganha um `NM-…` se alguém confirmar. A prioridade sai do prazo até o limite; o prazo é da reta ajustada, e um defeito que acelera chega antes dele. Enquanto a nota confirmada estiver aberta, o mancal não recebe outra sugestão.',
    click:
      'Confirmar abre a nota; "Editar e confirmar" deixa mudar sintoma, prioridade e parada antes; dispensar exige motivo, e a sugestão só volta se a tendência piorar. A TAG da evidência abre a tendência dela.',
  },
  'mancais.mapa': {
    shows:
      'A máquina de lado, com um ponto por mancal: a faixa de cima é o lado comando e a de baixo o lado acionamento.',
    read: 'O ponto tem a cor da zona da ISO, a mesma da lista ao lado; tracejado é mancal sem leitura. O comprimento é a posição real na máquina; a altura é esticada, senão as duas fileiras de secadores se sobrepõem.',
    click:
      '"Ver em 3D" troca o mapa pela cena, e é só aí que o 3D é baixado. O mancal escolhido na lista aparece destacado aqui.',
  },
  'mancais.dispersao': {
    shows: 'Cada mancal como um ponto: vibração no eixo de baixo, temperatura no da esquerda.',
    read: 'O canto de cima à direita é o que interessa: quente e vibrando ao mesmo tempo, que nenhuma das duas medidas sozinha denuncia. As linhas tracejadas são a fronteira C→D da ISO e a temperatura de atenção; a cor do ponto é a zona do mancal.',
    click: 'Clicar num ponto escolhe o mancal, como clicar na lista.',
  },

  // Rondas

  'rondas.roteiro': {
    shows: 'Os pontos da ronda escolhida, na ordem em que foram percorridos.',
    read: 'Cada cartão compara a leitura de campo com o valor online do mesmo instante, na mesma escala. "Achado" é divergência, ruído anormal ou vazamento.',
    click: 'Clicar no cartão abre o ponto em detalhe embaixo.',
  },
  'rondas.ponto': {
    shows:
      'O ponto escolhido: campo contra online, a observação de quem passou e o que isso gerou.',
    read: 'O pirômetro de campo lê a carcaça alguns graus abaixo do sensor do mancal; o esperado já conta com isso, e só vira achado o que passa da folga.',
    click: 'Os botões levam à nota, à tendência da TAG e ao mancal em Mancais.',
  },
  'rondas.lista': {
    shows:
      'As rondas do turno em curso, ou as mais recentes quando o turno ainda não teve nenhuma.',
    read: 'Os pontinhos resumem a ronda: um por ponto, marcado quando houve achado. À direita, quantos achados viraram nota.',
    click: 'Clicar troca a ronda mostrada no roteiro acima.',
  },
  'rondas.campo-online': {
    shows:
      'Os dois termômetros de cada ponto da ronda: o do inspetor, na carcaça, e o instrumento online.',
    read: 'Eles não batem, e não deveriam: a carcaça é mais fria que o ponto do sensor. A faixa cinza é a diferença esperada, ancorada na leitura de campo, e o traço que sai dela é o ponto divergente — o mesmo critério que marca "achado" no cartão.',
    click: 'Nada aqui é clicável: o cartão do ponto, acima, é quem abre o detalhe.',
  },

  // Notas

  'notas.quadro': {
    shows: 'As notas de manutenção em quatro colunas, pela situação de cada uma.',
    read: 'A cor da borda de cima é a prioridade, de 1 (parada imediata) a 4 (quando houver oportunidade). "PARADA" é nota que exige máquina parada.',
    click: 'Clicar no cartão abre a nota ao lado.',
  },
  'notas.detalhe': {
    shows: 'A nota escolhida: equipamento, sintoma, prioridade e o sinal que a originou.',
    read: 'O gráfico é a evidência da nota — a vibração do mancal sobre as zonas da ISO, ou a tendência da TAG com a faixa L–H —, com a nota marcada no instante em que nasceu.',
    click: 'As evidências levam ao registro de onde vieram: o alarme, a ronda, a tendência.',
  },
  'notas.indicadores': {
    shows:
      'O hábito do mês, que o quadro não mostra: de onde as notas vêm, quanto levam para encerrar e em que equipamento se repetem.',
    read: 'As barras por semana são empilhadas por origem, e o número em cima é o total da semana. O tempo até encerrar é mediana, e não média, porque uma nota esquecida na fila puxa a média da prioridade inteira. Só notas encerradas na janela entram nessa conta.',
    click:
      'Nada aqui é clicável: é o resumo. O quadro acima é quem abre a nota. A janela é corrida — os últimos 28 dias de notas, e não um mês de calendário, porque o instantâneo de demonstração não tem mês fechado.',
  },
} as const satisfies Record<string, BlockHelp>;

export type HelpKey = keyof typeof HELP;

/** As três linhas de um bloco. */
export function helpOf(key: HelpKey): BlockHelp {
  return HELP[key];
}

/** Todas as chaves, na ordem em que estão escritas. */
export const HELP_KEYS = Object.keys(HELP) as readonly HelpKey[];
