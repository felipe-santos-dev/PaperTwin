import { runScenario, type ScenarioMove } from '@mp1/shared/simulation/scenario';
import { describe, expect, it } from 'vitest';

import { casasDoGanho, causaDoCenario, entradasAtivas, origemDaRelacao } from './grafo';

/**
 * O grafo mostra o que o degrau percorreu — e só isso.
 *
 * O que estes testes cobram é a diferença entre "as relações do modelo" e "as
 * relações deste cenário": desenhar as 23 para um cenário que usa três é pedir
 * que alguém procure o caminho no meio do que não aconteceu.
 */

const rode = (moves: readonly ScenarioMove[], mode: 'automático' | 'manual' = 'automático') =>
  runScenario({ moves, mode, horizonS: 1800 });

describe('causa e efeito', () => {
  /**
   * Em automático, a MV não é de quem simula — e o desenho tem de dizer isso.
   *
   * Pedir FIC-105 = 1.200 em automático não é uma mudança: o motor descarta o
   * pedido e o controle continua escrevendo na vazão. Pintá-la de azul, como o
   * que a pessoa fez, seria creditar a ela uma mudança que não houve; violeta,
   * como ação da malha, é o que ela é.
   */
  it('em automático, a MV da malha entra como ação do controle, não da pessoa', () => {
    // a velocidade é o que tira a gramatura do lugar; a malha então move a vazão
    const moves: ScenarioMove[] = [
      { tag: 'SIC-1104', to: 1300, atS: 0 },
      { tag: 'FIC-105', to: 1200, atS: 0 },
    ];
    const result = rode(moves);

    const ativas = entradasAtivas(result, moves, 'automático');
    const causa = causaDoCenario(result, moves, 'automático', 1800);
    const entradas = causa.colunas[0]?.nos ?? [];

    expect(ativas).toContain('FIC-105');
    expect(entradas.find((item) => item.tag === 'FIC-105')?.papel).toBe('malha');
    expect(entradas.find((item) => item.tag === 'SIC-1104')?.papel).toBe('entrada');
    expect(causa.lacos.map((laco) => laco.pv)).toContain('AIC-902');
  });

  /**
   * Sem perturbação, a malha não mexe — e o pedido descartado não aparece.
   *
   * O motor ignora a mudança na MV, a PV fica no setpoint e o controle não tem
   * o que corrigir. Desenhar FIC-105 aqui mostraria uma mudança que o cenário
   * não tem, só porque alguém a digitou.
   */
  it('o pedido que o motor descarta não vira nó no desenho', () => {
    const moves: ScenarioMove[] = [{ tag: 'FIC-105', to: 1200, atS: 0 }];
    const result = rode(moves);

    expect(entradasAtivas(result, moves, 'automático')).toEqual([]);
    expect(causaDoCenario(result, moves, 'automático', 1800).relacoes).toEqual([]);
  });

  it('em manual, a mesma MV é mudança da pessoa', () => {
    const moves: ScenarioMove[] = [{ tag: 'FIC-105', to: 1200, atS: 0 }];
    const causa = causaDoCenario(rode(moves, 'manual'), moves, 'manual', 1800);
    const no = (causa.colunas[0]?.nos ?? []).find((item) => item.tag === 'FIC-105');

    expect(no?.papel).toBe('entrada');
    expect(causa.lacos).toEqual([]);
  });

  /**
   * O caminho de duas pernas é o que o grafo tem de mais difícil.
   *
   * PIC-514 → AIC-901 → AIC-903: sem a varredura por camadas, as duas relações
   * sairiam do mesmo lugar e o desenho diria que o vapor chega direto na umidade
   * final. A do meio tem de ficar na coluna do meio.
   */
  it('o vapor do G4 chega à umidade final pela umidade antes da colagem', () => {
    const moves: ScenarioMove[] = [{ tag: 'PIC-514', to: 190, atS: 0 }];
    const causa = causaDoCenario(rode(moves), moves, 'automático', 1800);

    const coluna = (titulo: string) =>
      (causa.colunas.find((item) => item.titulo === titulo)?.nos ?? []).map((no) => no.tag);

    expect(coluna('Pelo caminho')).toContain('AIC-901');
    expect(coluna('No papel')).toContain('AIC-903');

    const pernas = causa.relacoes.filter(
      (relacao) =>
        (relacao.input === 'PIC-514' && relacao.output === 'AIC-901') ||
        (relacao.input === 'AIC-901' && relacao.output === 'AIC-903'),
    );
    expect(pernas).toHaveLength(2);
  });

  it('a relação estimada do recorte é a que leva o selo', () => {
    const moves: ScenarioMove[] = [{ tag: 'PIC-514', to: 190, atS: 0 }];
    const causa = causaDoCenario(rode(moves), moves, 'automático', 1800);

    expect(causa.temEstimada).toBe(true);
    expect(causa.comFonte).toBe(causa.relacoes.length - 1);

    const estimada = causa.relacoes.find((relacao) => relacao.source !== 'B');
    expect(estimada?.input).toBe('AIC-901');
    expect(origemDaRelacao(estimada!)).toBe('estimado');
  });

  /**
   * O título da coluna segue o conteúdo, e não a posição.
   *
   * A maioria dos cenários não tem variável do meio: a coluna das propriedades
   * finais cai para a posição 1 e, com títulos indexados por posição, ganharia o
   * nome da coluna do meio. A conferência das capturas da Fase 7 achou isso na
   * tela — "Pelo caminho" acima de gramatura e umidade final.
   */
  it('a coluna das propriedades finais não herda o título da coluna do meio', () => {
    const moves: ScenarioMove[] = [{ tag: 'SIC-1104', to: 1300, atS: 0 }];
    const causa = causaDoCenario(rode(moves), moves, 'automático', 1800);

    expect(causa.colunas.map((coluna) => coluna.titulo)).toEqual(['O que você mexeu', 'No papel']);
    for (const coluna of causa.colunas) expect(coluna.nos.length).toBeGreaterThan(0);
  });

  it('usa menos relações que o modelo tem, e diz quantas o modelo tem', () => {
    const moves: ScenarioMove[] = [{ tag: 'WIC-801', to: 140, atS: 0 }];
    const causa = causaDoCenario(rode(moves), moves, 'automático', 1800);

    expect(causa.total).toBe(23);
    expect(causa.relacoes.length).toBeGreaterThan(0);
    expect(causa.relacoes.length).toBeLessThan(causa.total);
  });

  it('um cenário que não mexe em nada não desenha nada', () => {
    const causa = causaDoCenario(rode([]), [], 'automático', 1800);

    expect(causa.relacoes).toEqual([]);
    expect(causa.colunas).toEqual([]);
    expect(causa.temEstimada).toBe(false);
  });

  /**
   * As casas do ganho mudam com a grandeza, e é de propósito.
   *
   * Com duas casas para todos, metade da tabela mostraria 0,00; com cinco, a
   * outra metade viraria uma fileira de zeros à direita.
   */
  it('o ganho ganha casas conforme a grandeza', () => {
    expect(casasDoGanho(21.5)).toBe(2);
    expect(casasDoGanho(-0.06)).toBe(3);
    expect(casasDoGanho(-0.00065)).toBe(5);
  });
});
