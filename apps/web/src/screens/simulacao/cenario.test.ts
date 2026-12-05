import {
  runScenario,
  scenarioInput,
  scenarioOutput,
  SCENARIO_INPUTS,
  SCENARIO_OUTPUTS,
  valueAtS,
} from '@mp1/shared/simulation/scenario';
import { describe, expect, it } from 'vitest';

import {
  aberturaDoCenario,
  estadoDasSecoes,
  frenteDaPropagacao,
  noCursor,
  relogio,
  SECOES_DO_MAPA,
  SECOES_SEM_MEDICAO,
} from './cenario';
import { fraseDoCenario, maisAfetadas, relativoNaEspecificacao } from './frase-cenario';

/**
 * O que a tela do simulador calcula por fora do motor.
 *
 * O motor tem os testes dele, com a física na mão. O que se cobra aqui é a
 * camada que transforma o resultado em tela: as três cores das caixas, a
 * frente de propagação e a frase. São as partes que podem mentir sobre uma
 * conta certa — e uma figura que mente é pior que uma tabela, porque convence.
 */

const VELOCIDADE = scenarioInput('SIC-1104');
const GRAMATURA = scenarioOutput('AIC-902');

/** Um cenário de referência: a velocidade sobe, que é o que a tela abre. */
function cenarioDaVelocidade(horizonS = 1800) {
  const moves = aberturaDoCenario();
  return { moves, result: runScenario({ moves, mode: 'automático', horizonS }) };
}

describe('o relógio', () => {
  it('escreve minuto e segundo com dois dígitos', () => {
    expect(relogio(0)).toBe('00:00');
    expect(relogio(5)).toBe('00:05');
    expect(relogio(90)).toBe('01:30');
    expect(relogio(1800)).toBe('30:00');
  });

  /** O cursor anda em fração de segundo; o relógio não pode piscar "00:-1". */
  it('não deixa passar negativo nem fração', () => {
    expect(relogio(-3)).toBe('00:00');
    expect(relogio(59.6)).toBe('01:00');
  });
});

describe('a abertura', () => {
  /**
   * A tela nunca abre vazia, e abre com a variável que chega em toda parte.
   *
   * A velocidade é a única entrada que alcança todas as seções: num cenário de
   * abertura, o mapa acende de ponta a ponta e a tela explica a si mesma.
   */
  it('abre com a velocidade da máquina, dentro da faixa dela', () => {
    const [primeira] = aberturaDoCenario();

    expect(primeira?.tag).toBe('SIC-1104');
    expect(primeira?.atS).toBe(0);
    expect(primeira?.to).toBeGreaterThan(VELOCIDADE?.base ?? 0);
    expect(primeira?.to).toBeLessThanOrEqual(VELOCIDADE?.max ?? 0);
  });

  it('quem chega por "Simular esta malha" abre com aquela malha', () => {
    const [primeira] = aberturaDoCenario('FIC-106');

    expect(primeira?.tag).toBe('FIC-106');
    expect(primeira?.to).toBeGreaterThan(scenarioInput('FIC-106')?.base ?? 0);
  });

  /**
   * O valor da abertura cai na grade do controle, senão a tela mostra dois.
   *
   * `base + (max − min) / 20` ignora o `step`: para a FIC-106 (150 a 260, passo
   * 5) dava 216, e o `<input type="range" step={5}>` desenha 215, porque o
   * navegador encaixa o valor na grade que começa no `min`. O cartão dizia
   * "210 → 216", o motor simulava 216 e o controle mostrava 215 — três números
   * para a mesma mudança. Quem pegou foi o e2e da ida e volta.
   */
  it('abre com um valor que o controle deslizante sabe mostrar', () => {
    for (const entrada of SCENARIO_INPUTS) {
      const [move] = aberturaDoCenario(entrada.tag);
      expect(move?.tag, entrada.tag).toBe(entrada.tag);

      const to = move?.to ?? 0;
      const passos = (to - entrada.min) / entrada.step;
      expect(
        Math.abs(passos - Math.round(passos)),
        `${entrada.tag}: ${String(to)} não está na grade de ${String(entrada.step)}`,
      ).toBeLessThan(1e-9);
      expect(to, entrada.tag).toBeGreaterThanOrEqual(entrada.min);
      expect(to, entrada.tag).toBeLessThanOrEqual(entrada.max);
      // e a mudança continua sendo uma mudança: ela sai da base
      expect(to, entrada.tag).not.toBe(entrada.base);
    }
  });

  /**
   * Uma TAG que o recorte não tem cai na abertura de sempre.
   *
   * São 16 entradas de mais de 90 variáveis do processo, então chegar aqui com
   * um pedido que o cenário não sabe simular é caso normal — e abrir vazio
   * seria pior que abrir com outra coisa funcionando.
   */
  it('uma TAG fora do recorte não abre a tela vazia', () => {
    const [primeira] = aberturaDoCenario('TI-5323B');

    expect(primeira?.tag).toBe('SIC-1104');
  });
});

describe('o estado das seções', () => {
  it('marca como mexida só a seção da variável que a pessoa mudou', () => {
    const { moves, result } = cenarioDaVelocidade();
    const secoes = estadoDasSecoes(result, moves, 1800);

    // a velocidade é dos acionamentos, que atravessam a máquina e não são caixa
    expect(secoes.filter((secao) => secao.mexeu)).toHaveLength(0);
    expect(secoes.map((secao) => secao.id)).not.toContain('acionamentos');
  });

  it('a seção de uma entrada mexida fica azul', () => {
    const pcc = scenarioInput('FIC-106');
    const moves = [{ tag: 'FIC-106', to: (pcc?.base ?? 0) + (pcc?.step ?? 1) * 5, atS: 0 }];
    const result = runScenario({ moves, mode: 'automático', horizonS: 1800 });
    const secoes = estadoDasSecoes(result, moves, 1800);

    const preparo = secoes.find((secao) => secao.id === 'preparo');
    expect(preparo?.mexeu).toBe(true);
  });

  /**
   * O tempo de chegada é tempo morto de verdade, e por isso ele não é zero.
   *
   * Se uma seção alcançada dissesse 00:00, a figura estaria prometendo um
   * efeito instantâneo numa máquina em que nada é instantâneo — e a tela toda
   * existe para mostrar justamente esse atraso.
   */
  it('a chegada numa seção alcançada é depois do começo', () => {
    const { moves, result } = cenarioDaVelocidade();
    const secoes = estadoDasSecoes(result, moves, 1800);
    const alcançadas = secoes.filter((secao) => secao.chegadaS !== null);

    expect(alcançadas.length).toBeGreaterThan(0);
    for (const secao of alcançadas) {
      expect(secao.chegadaS, `${secao.id} chega em tempo zero`).toBeGreaterThan(0);
    }
  });

  /** No instante zero nada chegou ainda, por mais que o cenário vá longe. */
  it('nada chegou no instante zero', () => {
    const { moves, result } = cenarioDaVelocidade();

    expect(estadoDasSecoes(result, moves, 0).every((secao) => !secao.chegou)).toBe(true);
    expect(estadoDasSecoes(result, moves, 1800).some((secao) => secao.chegou)).toBe(true);
  });

  it('mostra no máximo seis variáveis por caixa', () => {
    const { moves, result } = cenarioDaVelocidade();

    for (const secao of estadoDasSecoes(result, moves, 1800)) {
      expect(secao.linhas.length).toBeLessThanOrEqual(6);
    }
  });

  /** As maiores primeiro: numa caixa de seis, a sétima que sobra tem de ser a menor. */
  it('ordena as linhas pelo tamanho do efeito', () => {
    const { moves, result } = cenarioDaVelocidade();

    for (const secao of estadoDasSecoes(result, moves, 1800)) {
      const tamanhos = secao.linhas.map((linha) => Math.abs(linha.delta));
      expect(tamanhos).toEqual([...tamanhos].sort((a, b) => b - a));
    }
  });

  /**
   * Em automático, o que a malha mexe é violeta, e não azul.
   *
   * Azul é "você mexeu nisto". Pintar a ação da malha de azul diria que a
   * pessoa mexeu numa válvula que ela não tocou.
   */
  it('a MV que a malha move sozinha aparece como ação da malha', () => {
    /*
      A velocidade move a gramatura, e a malha da gramatura corrige com a
      FIC-105 — que está em `preparo`. Ninguém mexeu nela: ela é consequência,
      e por isso a linha dela é violeta e não azul.
    */
    const { moves, result } = cenarioDaVelocidade();
    const preparo = estadoDasSecoes(result, moves, 1800).find((secao) => secao.id === 'preparo');
    const malha = preparo?.linhas.find((linha) => linha.tag === 'FIC-105');

    expect(malha?.papel).toBe('malha');
    expect(preparo?.mexeu).toBe(false);
  });
});

describe('a conferência com o motor', () => {
  /**
   * O Δ da caixa é o do motor no mesmo instante — é a conferência do adaptador.
   *
   * A revisão leu "QCS vermelho em 00:15 com gramatura −1,73" e o motor diz
   * −0,44 em 00:15, com o pico de −2,78 perto de 01:40. Os dois números eram
   * verdade e de relógios diferentes: 00:15 era a chegada, no canto da caixa, e
   * −1,73 era o cursor em 03:05. Este teste é o que impede a volta da dúvida:
   * ele compara, instante por instante, o que a caixa mostra com o que a série
   * do motor tem — se um dia o adaptador trocar de série, de base ou de índice
   * de amostra (5 s × segundos é o erro à mão), a diferença aparece aqui.
   */
  it('o Δ de cada linha é o do motor no instante do cursor', () => {
    const { moves, result } = cenarioDaVelocidade();

    for (const t of [0, 15, 100, 185, 600, 1800]) {
      for (const secao of estadoDasSecoes(result, moves, t)) {
        for (const linha of secao.linhas) {
          const saida = scenarioOutput(linha.tag);
          const entrada = scenarioInput(linha.tag);
          const serie = saida ? result.outputs[linha.tag] : result.inputs[linha.tag];
          const base = saida?.base ?? entrada?.base ?? 0;
          expect(serie, `${linha.tag} sem série`).toBeDefined();
          expect(
            linha.delta,
            `${linha.tag} em ${String(t)} s: a caixa discorda do motor`,
          ).toBeCloseTo(valueAtS(serie ?? [], t) - base, 9);
        }
      }
    }
  });

  /** E o instante é o do cursor, e não o índice da amostra lido como segundo. */
  it('o cursor em 00:15 lê a amostra de 15 s, e não a de índice 15', () => {
    const { moves, result } = cenarioDaVelocidade();
    const qcs = estadoDasSecoes(result, moves, 15).find((secao) => secao.id === 'qcs');
    const gramatura = qcs?.linhas.find((linha) => linha.tag === 'AIC-902');
    const serie = result.outputs['AIC-902'] ?? [];
    const base = GRAMATURA?.base ?? 0;

    expect(gramatura?.delta).toBeCloseTo((serie[3] ?? base) - base, 9);
    expect(gramatura?.delta).not.toBeCloseTo((serie[15] ?? base) - base, 3);
    // o pico é outra coisa, e ele é mais tarde
    expect(Math.abs(result.analysis['AIC-902']?.peak ?? 0)).toBeGreaterThan(
      Math.abs(gramatura?.delta ?? 0),
    );
  });

  /**
   * A borda vermelha é uma leitura do cursor, como o Δ ao lado dela.
   *
   * Tirada de `outOfSpecS`, ela acendia no instante zero por causa de um pico
   * que ainda não aconteceu — a figura contando o futuro como presente, ao lado
   * de números que eram o presente.
   */
  it('o fora de especificação da borda segue o cursor', () => {
    const { moves, result } = cenarioDaVelocidade();
    const qcsEm = (t: number) => estadoDasSecoes(result, moves, t).find((s) => s.id === 'qcs');

    expect(qcsEm(15)?.foraDeEspec).toBe(false);
    expect(qcsEm(100)?.foraDeEspec).toBe(true);
    // e o que vai acontecer continua sabido, no campo que fala do horizonte
    expect(qcsEm(15)?.foraNoHorizonte).toBe(true);
  });

  /**
   * As saídas ficam onde está o medidor, e não na área do catálogo.
   *
   * É isso que faz o mapa contar a história na ordem da máquina: economizar
   * vapor no G4 acende a pré-secagem (scanner 1) antes do QCS, porque o scanner
   * do meio mede antes. Agrupadas pela área do catálogo, as duas acenderiam
   * juntas no fim e o tempo morto do mapa viraria enfeite.
   */
  it('agrupa cada saída pelo lugar físico do medidor', () => {
    const lugares: Record<string, string> = {
      'AIC-306': 'formação',
      'AI-407': 'prensas',
      'AIC-901': 'pré-secagem',
      'XI-606A': 'speed sizer',
      'AIC-905': 'calandra',
      'AIC-902': 'qcs',
      'LAB-1206': 'laboratório',
    };

    for (const [tag, secao] of Object.entries(lugares)) {
      expect(scenarioOutput(tag)?.section, tag).toBe(secao);
    }
    // e toda seção de saída é uma caixa do mapa, senão a medição não aparece
    for (const saida of SCENARIO_OUTPUTS) {
      expect(
        SECOES_DO_MAPA.some((secao) => secao.id === saida.section),
        `${saida.tag} está em "${saida.section}", que não é caixa do mapa`,
      ).toBe(true);
    }
  });

  it('o vapor do G4 acende a pré-secagem antes do QCS', () => {
    const moves = [{ tag: 'PIC-514', to: 190, atS: 0 }];
    const result = runScenario({ moves, mode: 'automático', horizonS: 1800 });
    const secoes = estadoDasSecoes(result, moves, 1800);
    const pre = secoes.find((secao) => secao.id === 'pré-secagem')?.chegadaS;
    const qcs = secoes.find((secao) => secao.id === 'qcs')?.chegadaS;

    expect(pre).not.toBeNull();
    expect(qcs).not.toBeNull();
    expect(pre ?? 0).toBeLessThan(qcs ?? 0);
  });

  /**
   * A nota do mapa fala só do que não tem medidor.
   *
   * Ela dizia que as seções do meio não têm medição, e quatro delas têm. A
   * lista sai do catálogo para não voltar a envelhecer.
   */
  it('só as seções sem saída medida entram na nota', () => {
    expect([...SECOES_SEM_MEDICAO]).toEqual(['preparo', 'pós-secagem']);

    for (const id of SECOES_SEM_MEDICAO) {
      expect(
        SCENARIO_OUTPUTS.some((saida) => saida.section === id),
        id,
      ).toBe(false);
    }
  });

  /** `noCursor` fora do fim não extrapola: ela para no último ponto gravado. */
  it('o cursor além do horizonte lê o último ponto', () => {
    const { result } = cenarioDaVelocidade(600);
    const serie = result.outputs['AIC-902'] ?? [];

    expect(noCursor(serie, 9999)).toBe(serie[serie.length - 1]);
  });
});

describe('a frente de propagação', () => {
  it('não anda antes de nada chegar, e anda depois', () => {
    const { moves, result } = cenarioDaVelocidade();

    const inicio = frenteDaPropagacao(estadoDasSecoes(result, moves, 0), 0);
    const fim = frenteDaPropagacao(estadoDasSecoes(result, moves, 1800), 1800);

    expect(inicio).toBe(-1);
    expect(fim).toBeGreaterThan(inicio);
    expect(fim).toBeLessThan(SECOES_DO_MAPA.length);
  });

  /** Ela só avança: o papel não volta pela máquina. */
  it('nunca recua com o cursor andando', () => {
    const { moves, result } = cenarioDaVelocidade();
    let anterior = -1;

    for (let t = 0; t <= 1800; t += 60) {
      const agora = frenteDaPropagacao(estadoDasSecoes(result, moves, t), t);
      expect(agora, `recuou em ${String(t)} s`).toBeGreaterThanOrEqual(anterior);
      anterior = agora;
    }
  });
});

describe('a frase', () => {
  it('diz que não há nada quando o cenário está vazio', () => {
    const result = runScenario({ moves: [], mode: 'automático', horizonS: 1800 });

    expect(fraseDoCenario(result, [])).toMatch(/Sem mudanças/);
  });

  it('nomeia a mudança e conta o pico da saída mais afetada', () => {
    const { moves, result } = cenarioDaVelocidade();
    const dita = fraseDoCenario(result, moves);

    expect(dita).toContain('Com a velocidade da máquina');
    expect(dita).toMatch(/no pico \(em \d\d:\d\d\)/);
    expect(dita).toMatch(/fora de especificação/);
  });

  /**
   * A régua é a especificação de cada saída, e não a unidade.
   *
   * Sem isso, 0,3 g/m² de gramatura e 0,2 % de umidade seriam comparados pelo
   * número solto, e a frase elegeria a de unidade maior em vez da que mais se
   * aproximou de virar refugo.
   */
  it('mede o desvio na faixa de especificação de cada saída', () => {
    const faixa = (GRAMATURA?.hi ?? 0) - (GRAMATURA?.lo ?? 0);
    const analise = {
      peak: faixa / 2,
      peakAtS: 100,
      arrivalS: 30,
      outOfSpecS: 0,
      finalDelta: 0,
      settledAtS: 200,
      moved: true,
    };

    expect(relativoNaEspecificacao('AIC-902', analise)).toBeCloseTo(0.5, 6);
  });

  it('ordena as alcançadas da que mais se desviou para a que menos', () => {
    const { result } = cenarioDaVelocidade();
    const ordem = maisAfetadas(result);

    expect(ordem.length).toBeGreaterThan(1);
    const pesos = ordem.map((tag) => {
      const analise = result.analysis[tag];
      return analise ? relativoNaEspecificacao(tag, analise) : 0;
    });
    expect(pesos).toEqual([...pesos].sort((a, b) => b - a));
  });

  /**
   * "A malha traz de volta" é uma afirmação, e tem critério.
   *
   * Sem um limiar, qualquer recuo de um por cento viraria "traz de volta", e a
   * frase estaria dizendo que a malha resolveu o que ela mal começou a
   * corrigir.
   */
  it('só diz que a malha traz de volta quando o desvio final é pequeno', () => {
    const { moves, result } = cenarioDaVelocidade();
    const autom = fraseDoCenario(result, moves);

    const manual = runScenario({ moves, mode: 'manual', horizonS: 1800 });
    const semMalha = fraseDoCenario(manual, moves);

    expect(autom).toContain('a malha traz de volta');
    expect(semMalha).not.toContain('a malha traz de volta');
  });

  /**
   * A leitura no cursor saiu da frase, e a tela não perdeu o número.
   *
   * Ela repetia entre parênteses, em texto, o que a barra da enroladeira
   * mostra em posição no mesmo instante. Duas vezes o mesmo número, uma delas
   * dentro de uma oração, lê-se como dois desvios diferentes.
   */
  it('não repete a leitura do cursor entre parênteses', () => {
    const { moves, result } = cenarioDaVelocidade();

    expect(fraseDoCenario(result, moves)).not.toContain('no cursor');
  });

  /**
   * Duas saídas, e a segunda em resumo.
   *
   * Com as duas no mesmo detalhe a frase passava de setenta palavras, que é
   * mais do que alguém lê antes de saltar para a tabela. A primeira leva o
   * pico, o instante e os minutos fora; a segunda, só direção e tamanho.
   */
  it('detalha a primeira saída e resume a segunda', () => {
    const { moves, result } = cenarioDaVelocidade();
    const dita = fraseDoCenario(result, moves);

    const [primeira, segunda] = dita.split(';');
    expect(primeira).toMatch(/no pico \(em \d\d:\d\d\)/);
    expect(segunda).toBeDefined();
    expect(segunda).not.toMatch(/no pico/);
    expect(segunda).not.toMatch(/fora de especificação/);
  });

  /** O nome entra em minúscula e sem a qualificação depois do ponto médio. */
  it('escreve o nome da saída como se escreve no meio de uma frase', () => {
    const { moves, result } = cenarioDaVelocidade();
    const dita = fraseDoCenario(result, moves);

    expect(dita).toContain('a gramatura ');
    expect(dita).not.toContain('scanner final');
    expect(dita).not.toContain('Gramatura');
  });
});
