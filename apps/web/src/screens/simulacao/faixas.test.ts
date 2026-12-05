import {
  runScenario,
  scenarioOutput,
  valueAtS,
  type ScenarioMove,
} from '@mp1/shared/simulation/scenario';
import { describe, expect, it } from 'vitest';

import { faixasDoTempo, marcasDoTempo, naRegua, textoDoPico, vaziaPorque } from './faixas';

/**
 * A pilha de faixas só mostra quem tem notícia, e na ordem da causa.
 *
 * Com dezesseis entradas e doze saídas no recorte, mostrar tudo seria esconder
 * as quatro que importam atrás de vinte e quatro retas. E a ordem — o que a
 * pessoa fez, o que a malha fez, o que isso faz com o papel — é o que faz a
 * pilha se ler como uma frase.
 */

const HORIZONTE = 1800;
const rode = (moves: readonly ScenarioMove[], mode: 'automático' | 'manual' = 'automático') =>
  runScenario({ moves, mode, horizonS: HORIZONTE });

const montar = (moves: readonly ScenarioMove[], cursorS = HORIZONTE) =>
  faixasDoTempo({ result: rode(moves), b: null, moves, mode: 'automático', secao: null, cursorS });

describe('faixas da resposta no tempo', () => {
  it('as entradas vêm antes das saídas, e o que a pessoa fez antes do que a malha fez', () => {
    const moves: ScenarioMove[] = [{ tag: 'SIC-1104', to: 1300, atS: 0 }];
    const papeis = montar(moves).map((faixa) => faixa.papel);

    expect(papeis[0]).toBe('entrada');
    expect(papeis).toContain('malha');
    expect(papeis.lastIndexOf('malha')).toBeLessThan(papeis.indexOf('saída'));
    expect(papeis.lastIndexOf('entrada')).toBeLessThan(papeis.indexOf('malha'));
  });

  it('a entrada parada não entra na pilha', () => {
    const tags = montar([{ tag: 'WIC-801', to: 140, atS: 0 }]).map((faixa) => faixa.tag);

    expect(tags).toContain('WIC-801');
    // a velocidade não foi mexida e nenhuma malha a move
    expect(tags).not.toContain('SIC-1104');
  });

  /**
   * O valor da coluna da direita é o do motor no instante do cursor.
   *
   * É a mesma cobrança que a Fase 6 fez no mapa, e pelo mesmo motivo: a pilha
   * fica ao lado de painéis que falam de um instante, e um número que fosse do
   * fim do horizonte seria uma segunda conversa na mesma tela.
   */
  it('o valor no cursor é o do motor no mesmo instante', () => {
    const moves: ScenarioMove[] = [{ tag: 'SIC-1104', to: 1300, atS: 0 }];
    const result = rode(moves);

    for (const t of [0, 15, 100, 600, HORIZONTE]) {
      const faixas = faixasDoTempo({
        result,
        b: null,
        moves,
        mode: 'automático',
        secao: null,
        cursorS: t,
      });
      for (const faixa of faixas) {
        const serie = result.outputs[faixa.tag] ?? result.inputs[faixa.tag];
        expect(serie, `${faixa.tag} sem série`).toBeDefined();
        expect(faixa.noCursor, `${faixa.tag} em ${String(t)} s`).toBe(valueAtS(serie ?? [], t));
      }
    }
  });

  it('o fora de especificação da faixa segue o cursor, e não o horizonte', () => {
    const moves: ScenarioMove[] = [{ tag: 'SIC-1104', to: 1300, atS: 0 }];
    const gramatura = scenarioOutput('AIC-902');
    expect(gramatura).not.toBeNull();

    const em = (t: number) => montar(moves, t).find((faixa) => faixa.tag === 'AIC-902') ?? null;

    const inicio = em(0);
    expect(inicio?.fora).toBe(false);
    // o pico fica no meio do caminho, e é lá que a faixa acende
    const pico = inicio?.pico?.atS ?? 0;
    expect(pico).toBeGreaterThan(0);
    expect(em(pico)?.fora).toBe(
      (em(pico)?.noCursor ?? 0) < (gramatura?.lo ?? 0) ||
        (em(pico)?.noCursor ?? 0) > (gramatura?.hi ?? 0),
    );
  });

  /**
   * O filtro por seção é o único laço entre o mapa e a pilha.
   *
   * Clicar numa caixa do mapa tem de tirar da pilha o que não é daquela seção —
   * entradas incluídas, porque a caixa fala do lugar e não do papel.
   */
  it('filtrar por seção deixa só as variáveis daquela seção', () => {
    const moves: ScenarioMove[] = [{ tag: 'SIC-1104', to: 1300, atS: 0 }];
    const result = rode(moves);
    const todas = faixasDoTempo({
      result,
      b: null,
      moves,
      mode: 'automático',
      secao: null,
      cursorS: HORIZONTE,
    });
    const soQcs = faixasDoTempo({
      result,
      b: null,
      moves,
      mode: 'automático',
      secao: 'qcs',
      cursorS: HORIZONTE,
    });

    expect(soQcs.length).toBeGreaterThan(0);
    expect(soQcs.length).toBeLessThan(todas.length);
    expect(soQcs.map((faixa) => faixa.tag)).not.toContain('SIC-1104');
  });

  /**
   * O selo de relação estimada fala do caminho deste cenário, não do catálogo.
   *
   * A umidade final tem seis relações, cinco com fonte e uma estimada. Um selo
   * aceso em todo cenário que a mova seria ruído — e, pior, ruído que some no
   * dia em que alguém precisar dele.
   */
  it('o selo de estimada acende só quando o caminho estimado se mexeu', () => {
    const porVapor = montar([{ tag: 'PIC-514', to: 190, atS: 0 }]).find(
      (faixa) => faixa.tag === 'AIC-903',
    );
    expect(porVapor?.estimada).toBe(true);

    const porCalandra = montar([{ tag: 'WIC-801', to: 140, atS: 0 }]).find(
      (faixa) => faixa.tag === 'AIC-903',
    );
    // a calandra não alcança a umidade final: ou a faixa não existe, ou está sem selo
    expect(porCalandra?.estimada ?? false).toBe(false);
  });

  it('o B fixado entra na mesma faixa, e a saída que só ele move não desaparece', () => {
    const comB: ScenarioMove[] = [{ tag: 'PIC-514', to: 190, atS: 0 }];
    const agora: ScenarioMove[] = [{ tag: 'WIC-801', to: 140, atS: 0 }];
    const faixas = faixasDoTempo({
      result: rode(agora),
      b: rode(comB),
      moves: agora,
      mode: 'automático',
      secao: null,
      cursorS: HORIZONTE,
    });

    const umidade = faixas.find((faixa) => faixa.tag === 'AIC-903');
    expect(umidade, 'a saída que só o B move continua na pilha').toBeDefined();
    expect(umidade?.serieB).not.toBeNull();
  });

  it('as marcas do eixo são seis, da primeira à última', () => {
    expect(marcasDoTempo(1800)).toEqual(['00:00', '06:00', '12:00', '18:00', '24:00', '30:00']);
  });

  it('o pico aparece com sinal e instante nas saídas, e o Δ nas entradas', () => {
    const faixas = montar([{ tag: 'SIC-1104', to: 1300, atS: 0 }]);
    const saida = faixas.find((faixa) => faixa.papel === 'saída');
    const entrada = faixas.find((faixa) => faixa.papel === 'entrada');

    expect(textoDoPico(saida!)).toMatch(/^pico [+−-]?\d/);
    expect(textoDoPico(saida!)).toMatch(/em \d\d:\d\d$/);
    expect(textoDoPico(entrada!)).toMatch(/^\+?-?\d/);
  });

  it('a pilha vazia diz por que está vazia', () => {
    expect(vaziaPorque(null)).toMatch(/Nenhuma variável/);
    expect(vaziaPorque('preparo')).toMatch(/preparo/);
  });
});

/**
 * A régua da enroladeira, e o que ela faz com um valor fora da escala.
 *
 * A barra existe para responder "está bom?" antes de alguém ler o número, e
 * ela só responde isso enquanto o marcador estiver nela. Um valor muito fora
 * encosta na ponta e para ali.
 */
describe('a régua da enroladeira', () => {
  const LO = 73.5;
  const HI = 76.5;

  it('põe a especificação no terço do meio', () => {
    expect(naRegua(LO, LO, HI)).toBeCloseTo(25, 6);
    expect(naRegua(HI, LO, HI)).toBeCloseTo(75, 6);
    expect(naRegua((LO + HI) / 2, LO, HI)).toBeCloseTo(50, 6);
  });

  it('prende o marcador nas pontas, por mais fora que o valor esteja', () => {
    expect(naRegua(0, LO, HI)).toBe(0);
    expect(naRegua(-1e6, LO, HI)).toBe(0);
    expect(naRegua(1e6, LO, HI)).toBe(100);
  });

  /** Uma especificação de largura zero não pode virar divisão por zero. */
  it('aguenta uma faixa degenerada sem devolver NaN', () => {
    expect(Number.isFinite(naRegua(5, 5, 5))).toBe(true);
  });
});
