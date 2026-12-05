import { scenarioInput, scenarioOutput } from '@mp1/shared/simulation/scenario';
import { describe, expect, it } from 'vitest';

import { opcoesDoObjetivo, propriedadesDoObjetivo } from './alvos';

/**
 * O modo objetivo promete uma conta de regime permanente, e só ela.
 *
 * Os testes cobram as duas coisas que essa promessa implica: que o número
 * devolvido é mesmo Δy / K na grade do controle, e que a ordem da lista é o
 * julgamento escrito em `alvos.ts` — viabilidade, briga com a malha,
 * colaterais fora de especificação e só então rapidez.
 */

describe('modo objetivo', () => {
  it('oferece as propriedades finais do papel, e nenhuma do meio', () => {
    const propriedades = propriedadesDoObjetivo();

    expect(propriedades.length).toBeGreaterThan(0);
    for (const item of propriedades) expect(item.finalProperty).toBe(true);
    expect(propriedades.map((item) => item.tag)).not.toContain('AIC-901');
  });

  it('pedir o próprio ponto de operação não devolve opção nenhuma', () => {
    const gramatura = scenarioOutput('AIC-902');
    expect(opcoesDoObjetivo('AIC-902', gramatura?.base ?? 0, 'automático')).toEqual([]);
  });

  /**
   * Em automático, a resposta é o setpoint — e ela vem primeiro.
   *
   * Mexer na vazão de massa para corrigir a gramatura é empurrar contra o
   * controle: a malha devolve a PV ao setpoint e o cenário termina onde começou.
   */
  it('em automático, o setpoint da malha é a primeira opção', () => {
    const opcoes = opcoesDoObjetivo('AIC-902', 78, 'automático');
    const primeira = opcoes[0];

    expect(primeira?.tag).toBe('AIC-902-SP');
    expect(primeira?.ehSetpoint).toBe(true);
    expect(primeira?.para).toBe(78);
    expect(primeira?.aviso).toMatch(/FIC-105/);

    // e a MV da própria malha não é oferecida: quem escreve nela é o controle
    expect(opcoes.map((item) => item.tag)).not.toContain('FIC-105');
  });

  it('em manual não há setpoint, e a MV volta para a lista', () => {
    const opcoes = opcoesDoObjetivo('AIC-902', 78, 'manual');

    expect(opcoes.some((item) => item.ehSetpoint)).toBe(false);
    expect(opcoes.map((item) => item.tag)).toContain('FIC-105');
    for (const opcao of opcoes) expect(opcao.brigaComMalha).toBe(false);
  });

  /**
   * A conta é Δu = Δy / K, arredondada na grade do controle.
   *
   * Sem a grade, a tela mostra um número que o controle deslizante não sabe
   * desenhar — é o defeito que a Fase 6 achou na abertura do cenário, e ele
   * voltaria aqui pela mesma porta.
   */
  it('o valor proposto está na grade do passo da entrada', () => {
    for (const alvo of propriedadesDoObjetivo()) {
      const pedido = alvo.base + (alvo.hi - alvo.lo) / 4;
      for (const opcao of opcoesDoObjetivo(alvo.tag, pedido, 'manual')) {
        const entrada = scenarioInput(opcao.tag);
        if (!entrada) continue;
        const passos = (opcao.para - entrada.min) / entrada.step;
        expect(
          Math.abs(passos - Math.round(passos)),
          `${alvo.tag} por ${opcao.tag}: ${String(opcao.para)} fora da grade`,
        ).toBeLessThan(1e-6);
      }
    }
  });

  /**
   * O caminho encadeado tem de existir, senão a tela se contradiz.
   *
   * Não há relação de PIC-514 para AIC-903: há PIC-514 → AIC-901 e
   * AIC-901 → AIC-903. Sem seguir a cadeia, o modo objetivo diria "nada mexe na
   * umidade final" enquanto o mapa, na mesma tela, mostra o vapor chegando nela.
   */
  it('o vapor do G4 aparece como opção para a umidade final, pelo caminho indireto', () => {
    const opcoes = opcoesDoObjetivo('AIC-903', 4.6, 'manual');
    const vapor = opcoes.find((item) => item.tag === 'PIC-514');

    expect(vapor).toBeDefined();
    expect(vapor?.caminho).toHaveLength(2);
    expect(vapor?.estimada).toBe(true);
    expect(vapor?.aviso).toMatch(/caminho indireto/);
    // a variável do meio é um colateral de verdade: ela tem especificação própria
    expect(vapor?.colaterais.map((efeito) => efeito.tag)).toContain('AIC-901');
  });

  it('o que não cabe na faixa do controle fica marcado e vai para o fim', () => {
    // um pedido absurdo: nenhuma entrada chega lá dentro da faixa dela
    const opcoes = opcoesDoObjetivo('AIC-905', 300, 'manual');
    expect(opcoes.length).toBeGreaterThan(0);
    expect(opcoes.every((item) => !item.viavel)).toBe(true);

    const mista = opcoesDoObjetivo('AIC-902', 76, 'manual');
    const viaveis = mista.filter((item) => item.viavel).length;
    // as viáveis vêm todas antes das inviáveis
    expect(mista.slice(0, viaveis).every((item) => item.viavel)).toBe(true);
    expect(mista.slice(viaveis).every((item) => !item.viavel)).toBe(true);
  });

  it('o tempo é θ + τ do caminho, somado perna por perna', () => {
    const opcoes = opcoesDoObjetivo('AIC-903', 4.6, 'manual');
    const vapor = opcoes.find((item) => item.tag === 'PIC-514');
    const soma = (vapor?.caminho ?? []).reduce(
      (total, relacao) => total + relacao.deadTimeS + relacao.tauS,
      0,
    );

    expect(vapor?.tempoS).toBe(soma);
    expect(soma).toBeGreaterThan(0);
  });
});
