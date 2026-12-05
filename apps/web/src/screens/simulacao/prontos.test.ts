import { scenarioInput, runScenario } from '@mp1/shared/simulation/scenario';
import { describe, expect, it } from 'vitest';

import { CENARIOS_PRONTOS, resumoDoCenario } from './prontos';

/**
 * Os cartões prontos são a porta de entrada da tela, e por isso o teste é dura.
 *
 * Um cartão que carregue um valor fora da faixa, fora da grade do `step` ou
 * igual à base não é um exemplo ruim: é a tela se apresentando quebrada a quem
 * nunca a viu. A Fase 6 já achou esse defeito uma vez, na abertura da tela, e
 * foi um teste como este que o pegou.
 */

describe('cenários prontos', () => {
  it('são oito, com identificadores únicos', () => {
    expect(CENARIOS_PRONTOS).toHaveLength(8);
    expect(new Set(CENARIOS_PRONTOS.map((item) => item.id)).size).toBe(8);
  });

  it('toda mudança aponta para uma entrada do catálogo', () => {
    for (const cenario of CENARIOS_PRONTOS) {
      for (const move of cenario.moves) {
        expect(scenarioInput(move.tag), `${cenario.id}: ${move.tag}`).not.toBeNull();
      }
    }
  });

  it('todo valor cabe na faixa, está na grade do passo e sai da base', () => {
    for (const cenario of CENARIOS_PRONTOS) {
      for (const move of cenario.moves) {
        const entrada = scenarioInput(move.tag);
        if (!entrada) continue;
        const onde = `${cenario.id}: ${move.tag}`;

        expect(move.to, `${onde} abaixo do mínimo`).toBeGreaterThanOrEqual(entrada.min);
        expect(move.to, `${onde} acima do máximo`).toBeLessThanOrEqual(entrada.max);

        const passos = (move.to - entrada.min) / entrada.step;
        expect(Math.abs(passos - Math.round(passos)), `${onde} fora da grade`).toBeLessThan(1e-6);

        expect(move.to, `${onde} é a própria base: o cartão não mostraria nada`).not.toBe(
          entrada.base,
        );
      }
    }
  });

  /**
   * Um cartão que não move nada é um cartão que não ensina nada.
   *
   * É o que uma relação removida do CSV faria sem ninguém notar: o cartão
   * continuaria bonito e o mapa continuaria apagado.
   */
  it('todo cenário move ao menos uma saída do modelo', () => {
    for (const cenario of CENARIOS_PRONTOS) {
      const result = runScenario({ moves: cenario.moves, mode: 'automático', horizonS: 1800 });
      const moveu = Object.values(result.analysis).some((analise) => analise.moved);
      expect(moveu, `${cenario.id} não alcança saída nenhuma`).toBe(true);
    }
  });

  it('o resumo diz a TAG, o valor e o instante quando ele não é zero', () => {
    const sequencia = CENARIOS_PRONTOS.find((item) => item.id === 'velocidade-e-vapor');
    expect(resumoDoCenario(sequencia!)).toBe('SIC-1104 → 1300 · PIC-514 → 280 em 02:00');

    const simples = CENARIOS_PRONTOS.find((item) => item.id === 'calandra-140');
    expect(resumoDoCenario(simples!)).toBe('WIC-801 → 140');
  });
});
