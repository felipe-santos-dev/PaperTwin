import { describe, expect, it } from 'vitest';

import { relationsForOutput } from '../../process/relations';
import { SCENARIO_INPUTS, SCENARIO_LOOPS, SCENARIO_OUTPUTS, scenarioInput } from './catalog';
import {
  DT_S,
  HORIZONS_S,
  RECORD_EVERY_S,
  productionTh,
  runScenario,
  scenarioRelations,
  tuningOf,
  valueAtS,
} from './engine';

/** Um cenário sem mudança nenhuma, para ver o motor parado. */
function paradoS(horizonS = 600) {
  return runScenario({ moves: [], mode: 'manual', horizonS });
}

describe('o motor parado', () => {
  it('deixa cada saída na base quando nada muda', () => {
    const r = paradoS();
    for (const output of SCENARIO_OUTPUTS) {
      const serie = r.outputs[output.tag] ?? [];
      expect(serie.length, output.tag).toBeGreaterThan(0);
      for (const valor of serie) expect(valor, output.tag).toBeCloseTo(output.base, 6);
    }
  });

  it('deixa cada entrada na base quando nada muda', () => {
    const r = paradoS();
    for (const input of SCENARIO_INPUTS) {
      const serie = r.inputs[input.tag] ?? [];
      for (const valor of serie) expect(valor, input.tag).toBeCloseTo(input.base, 6);
    }
  });

  it('não acha movimento nenhum na análise', () => {
    const r = paradoS();
    for (const output of SCENARIO_OUTPUTS) {
      expect(r.analysis[output.tag]?.moved, output.tag).toBe(false);
      expect(r.analysis[output.tag]?.outOfSpecS, output.tag).toBe(0);
    }
  });
});

describe('a grade de tempo', () => {
  it('grava de cinco em cinco segundos até o horizonte', () => {
    for (const horizonS of HORIZONS_S) {
      const r = runScenario({ moves: [], mode: 'manual', horizonS });
      expect(r.timesS.length).toBe(horizonS / RECORD_EVERY_S + 1);
      expect(r.timesS[0]).toBe(0);
      expect(r.timesS.at(-1)).toBe(horizonS);
    }
  });

  it('integra de segundo em segundo', () => {
    expect(DT_S).toBe(1);
  });
});

describe('o degrau confere com a FOPDT', () => {
  /*
    A FOPDT tem resposta conhecida, e é com ela que se confere o motor: no tempo
    morto a saída ainda está na base; em θ + 3 τ está em ~95 % de K·Δu; no fim
    assenta em K·Δu. Essa é a conta que diz se o passo de 1 s e a leitura do
    histórico estão certos — e não um número que eu mesmo tirei de uma rodada.
  */
  const relacao = relationsForOutput('AIC-306').find((r) => r.input === 'FIC-109');

  it('fica parada no tempo morto, chega a 95 % em 3 tau e assenta em K·du', () => {
    if (!relacao) throw new Error('a relação FIC-109 → AIC-306 saiu do catálogo');

    const entrada = scenarioInput('FIC-109');
    const saida = SCENARIO_OUTPUTS.find((o) => o.tag === 'AIC-306');
    if (!entrada || !saida) throw new Error('FIC-109 ou AIC-306 saíram do catálogo do cenário');

    const du = 50;
    const horizonS = 3600;
    const r = runScenario({
      moves: [{ tag: 'FIC-109', to: entrada.base + du, atS: 0 }],
      mode: 'manual',
      horizonS,
    });
    const serie = r.outputs['AIC-306'] ?? [];
    const esperado = relacao.kp * du;

    // no tempo morto ainda não saiu da base
    const noAtraso = valueAtS(serie, Math.max(relacao.deadTimeS - RECORD_EVERY_S, 0)) - saida.base;
    expect(Math.abs(noAtraso)).toBeLessThan(Math.abs(esperado) * 0.02);

    // em θ + 3 τ está perto de 95 % do ganho
    const em3Tau = valueAtS(serie, relacao.deadTimeS + 3 * relacao.tauS) - saida.base;
    expect(em3Tau / esperado).toBeGreaterThan(0.9);
    expect(em3Tau / esperado).toBeLessThan(1.0);

    // no fim do horizonte assentou no ganho
    const fim = (serie.at(-1) ?? saida.base) - saida.base;
    expect(fim).toBeCloseTo(esperado, 2);
  });

  it('o degrau agendado em 2 min não mexe em nada antes de 2 min', () => {
    const entrada = scenarioInput('FIC-109');
    const saida = SCENARIO_OUTPUTS.find((o) => o.tag === 'AIC-306');
    if (!entrada || !saida) throw new Error('FIC-109 ou AIC-306 saíram do catálogo do cenário');

    const r = runScenario({
      moves: [{ tag: 'FIC-109', to: entrada.base + 50, atS: 120 }],
      mode: 'manual',
      horizonS: 1800,
    });

    const serieEntrada = r.inputs['FIC-109'] ?? [];
    expect(valueAtS(serieEntrada, 115)).toBeCloseTo(entrada.base, 6);
    expect(valueAtS(serieEntrada, 120)).toBeCloseTo(entrada.base + 50, 6);

    // e nenhuma saída se move antes do instante do degrau
    for (const output of SCENARIO_OUTPUTS) {
      const serie = r.outputs[output.tag] ?? [];
      for (let t = 0; t <= 120; t += RECORD_EVERY_S) {
        expect(valueAtS(serie, t), `${output.tag} em ${String(t)} s`).toBeCloseTo(output.base, 9);
      }
    }
  });
});

describe('várias mudanças no mesmo cenário', () => {
  it('somam quando são de TAGs diferentes', () => {
    const vel = scenarioInput('SIC-1104');
    const cons = scenarioInput('AIC-104');
    const gram = SCENARIO_OUTPUTS.find((o) => o.tag === 'AIC-902');
    if (!vel || !cons || !gram) throw new Error('o cenário perdeu uma TAG do catálogo');

    const so1 = runScenario({
      moves: [{ tag: 'SIC-1104', to: vel.base + 50, atS: 0 }],
      mode: 'manual',
      horizonS: 3600,
    });
    const so2 = runScenario({
      moves: [{ tag: 'AIC-104', to: cons.base + 0.2, atS: 0 }],
      mode: 'manual',
      horizonS: 3600,
    });
    const juntas = runScenario({
      moves: [
        { tag: 'SIC-1104', to: vel.base + 50, atS: 0 },
        { tag: 'AIC-104', to: cons.base + 0.2, atS: 0 },
      ],
      mode: 'manual',
      horizonS: 3600,
    });

    // superposição: o modelo é linear em desvio, e as duas respostas se somam
    const d1 = (so1.outputs['AIC-902']?.at(-1) ?? 0) - gram.base;
    const d2 = (so2.outputs['AIC-902']?.at(-1) ?? 0) - gram.base;
    const dJuntas = (juntas.outputs['AIC-902']?.at(-1) ?? 0) - gram.base;
    expect(dJuntas).toBeCloseTo(d1 + d2, 6);
  });

  it('na mesma TAG, vale a mais recente, e não a ordem da lista', () => {
    const vel = scenarioInput('SIC-1104');
    if (!vel) throw new Error('SIC-1104 saiu do catálogo do cenário');

    // as duas mudanças fora de ordem de tempo, de propósito
    const r = runScenario({
      moves: [
        { tag: 'SIC-1104', to: vel.base + 50, atS: 600 },
        { tag: 'SIC-1104', to: vel.base + 20, atS: 0 },
      ],
      mode: 'manual',
      horizonS: 1800,
    });
    const serie = r.inputs['SIC-1104'] ?? [];
    expect(valueAtS(serie, 300)).toBeCloseTo(vel.base + 20, 6);
    expect(valueAtS(serie, 900)).toBeCloseTo(vel.base + 50, 6);
  });
});

describe('cada relação reproduz o K, o θ e o τ dela em malha aberta', () => {
  /*
    Uma relação por teste, com o degrau na entrada dela e mais nada mexendo.
    Três pontos bastam para identificar uma FOPDT: no tempo morto ainda não
    saiu; em θ + τ está nos 63 % do ganho; em θ + 5 τ assentou em K·Δu.

    O τ é **identificado** da série, e não conferido num ponto fixo: procura-se
    o primeiro instante gravado em que a saída passa dos 63,2 %, e ele tem de
    cair em θ + τ. É assim porque a gravação é de 5 em 5 s e há relações com τ
    de 7 s — ler "o valor em θ + τ" cairia no ponto seguinte da grade e daria
    75 % onde a exponencial dá 63 %, uma diferença da grade e não do modelo. A
    tolerância é um intervalo de gravação mais 10 % de τ, que é exatamente o
    quanto a grade e o passo de Euler podem deslocar a travessia.
  */
  const doCenario = scenarioRelations().filter((r) => scenarioInput(r.input) !== null);

  it('tem relação para testar', () => {
    expect(doCenario.length).toBeGreaterThan(10);
  });

  for (const relacao of doCenario) {
    it(`${relacao.id}: ${relacao.input} → ${relacao.output}`, () => {
      const entrada = scenarioInput(relacao.input);
      const saida = SCENARIO_OUTPUTS.find((o) => o.tag === relacao.output);
      if (!entrada || !saida) throw new Error(`a relação ${relacao.id} perdeu entrada ou saída`);

      // um quarto da faixa para cima: grande o bastante para medir, dentro dos limites
      const du = (entrada.max - entrada.base) / 4;
      const horizonS = 3600;
      const r = runScenario({
        moves: [{ tag: relacao.input, to: entrada.base + du, atS: 0 }],
        mode: 'manual',
        horizonS,
      });
      const serie = r.outputs[relacao.output] ?? [];
      const ganho = relacao.kp * du;

      const noAtraso =
        valueAtS(serie, Math.max(relacao.deadTimeS - RECORD_EVERY_S, 0)) - saida.base;
      expect(Math.abs(noAtraso) / Math.abs(ganho)).toBeLessThan(0.02);

      const travessia = r.timesS.find(
        (_, i) => ((serie[i] ?? saida.base) - saida.base) / ganho >= 0.632,
      );
      expect(travessia, 'a saída nunca passa dos 63 % do ganho').toBeDefined();
      const folga = RECORD_EVERY_S + relacao.tauS * 0.1;
      expect(Math.abs((travessia ?? 0) - (relacao.deadTimeS + relacao.tauS))).toBeLessThanOrEqual(
        folga,
      );

      const assentado = Math.min(relacao.deadTimeS + 5 * relacao.tauS, horizonS);
      const emCincoTau = (valueAtS(serie, assentado) - saida.base) / ganho;
      expect(emCincoTau).toBeGreaterThan(0.98);
      expect(emCincoTau).toBeLessThan(1.02);
    });
  }
});

describe('o encadeamento PIC-514 → AIC-901 → AIC-903', () => {
  /*
    A umidade final não tem relação medida com a carga da prensa de sapata: ela
    chega pela umidade antes da colagem. Este teste é o que prova que o
    encadeamento existe de verdade — e que o atraso chega somado, 20 s de uma
    relação mais 25 s da outra, e não 20 s só.
  */
  const primeira = relationsForOutput('AIC-901').find((r) => r.input === 'PIC-514');
  const segunda = relationsForOutput('AIC-903').find((r) => r.input === 'AIC-901');

  it('tem as duas relações do caminho', () => {
    expect(primeira).toBeDefined();
    expect(segunda).toBeDefined();
  });

  it('chega na umidade final com o atraso somado', () => {
    if (!primeira || !segunda) throw new Error('o caminho PIC-514 → AIC-901 → AIC-903 se partiu');

    const entrada = scenarioInput('PIC-514');
    const meio = SCENARIO_OUTPUTS.find((o) => o.tag === 'AIC-901');
    const fim = SCENARIO_OUTPUTS.find((o) => o.tag === 'AIC-903');
    if (!entrada || !meio || !fim) throw new Error('o caminho perdeu uma ponta no catálogo');

    const du = entrada.max - entrada.base;
    const r = runScenario({
      moves: [{ tag: 'PIC-514', to: entrada.max, atS: 0 }],
      mode: 'manual',
      horizonS: 3600,
    });

    const atraso = primeira.deadTimeS + segunda.deadTimeS;
    const serieMeio = r.outputs['AIC-901'] ?? [];
    const serieFim = r.outputs['AIC-903'] ?? [];

    // o meio do caminho já se move no atraso da primeira relação
    expect(Math.abs(valueAtS(serieMeio, primeira.deadTimeS + 60) - meio.base)).toBeGreaterThan(
      1e-4,
    );

    // a ponta não se move antes dos dois atrasos somados
    for (let t = 0; t <= atraso; t += RECORD_EVERY_S) {
      expect(valueAtS(serieFim, t), `AIC-903 em ${String(t)} s`).toBeCloseTo(fim.base, 9);
    }

    // e depois chega, no ganho do caminho: K da primeira × K da segunda
    const esperado = primeira.kp * du * segunda.kp;
    expect((serieFim.at(-1) ?? fim.base) - fim.base).toBeCloseTo(esperado, 3);
  });
});

describe('as malhas em automático', () => {
  it('trazem a gramatura ao novo setpoint, e em manual ela não vai', () => {
    const sp = scenarioInput('AIC-902-SP');
    const alvo = SCENARIO_OUTPUTS.find((o) => o.tag === 'AIC-902');
    if (!sp || !alvo) throw new Error('a malha da gramatura saiu do catálogo');

    const moves = [{ tag: 'AIC-902-SP', to: sp.base + 2, atS: 0 }] as const;

    const auto = runScenario({ moves, mode: 'automático', horizonS: 3600 });
    const manual = runScenario({ moves, mode: 'manual', horizonS: 3600 });

    const fimAuto = auto.outputs['AIC-902']?.at(-1) ?? 0;
    const fimManual = manual.outputs['AIC-902']?.at(-1) ?? 0;

    // em automático a malha persegue o setpoint
    expect(fimAuto).toBeGreaterThan(alvo.base + 1.5);
    expect(fimAuto).toBeLessThan(alvo.base + 2.5);
    // em manual o setpoint é só um número: a gramatura não se mexe
    expect(fimManual).toBeCloseTo(alvo.base, 6);
  });

  it('devolvem a gramatura ao SP depois de +50 m/min, e a umidade compensa', () => {
    /*
      O caso que o prompt pede, e o que mais se parece com o turno: acelerar a
      máquina dilui a folha (K = −0,06 g/m² por m/min) e muda a umidade. Em
      automático, as duas malhas têm de devolver as duas propriedades à base;
      em manual, as duas ficam deslocadas. O contraste é a prova.
    */
    const vel = scenarioInput('SIC-1104');
    const gram = SCENARIO_OUTPUTS.find((o) => o.tag === 'AIC-902');
    const umid = SCENARIO_OUTPUTS.find((o) => o.tag === 'AIC-903');
    if (!vel || !gram || !umid) throw new Error('a velocidade ou as PVs saíram do catálogo');

    const moves = [{ tag: 'SIC-1104', to: vel.base + 50, atS: 0 }] as const;
    const auto = runScenario({ moves, mode: 'automático', horizonS: 3600 });
    const manual = runScenario({ moves, mode: 'manual', horizonS: 3600 });

    // em automático, as duas voltam para a base (dentro de 2 % da faixa de spec)
    const folgaGram = (gram.hi - gram.lo) * 0.02;
    const folgaUmid = (umid.hi - umid.lo) * 0.02;
    expect(Math.abs((auto.outputs['AIC-902']?.at(-1) ?? 0) - gram.base)).toBeLessThan(folgaGram);
    expect(Math.abs((auto.outputs['AIC-903']?.at(-1) ?? 0) - umid.base)).toBeLessThan(folgaUmid);

    // e as malhas pagaram isso mexendo nas MVs delas
    expect(auto.inputs['FIC-105']?.at(-1)).not.toBeCloseTo(scenarioInput('FIC-105')?.base ?? 0, 2);
    expect(auto.inputs['PIC-711']?.at(-1)).not.toBeCloseTo(scenarioInput('PIC-711')?.base ?? 0, 2);

    // em manual ninguém corrige: a gramatura cai os 3 g/m² do ganho
    expect((manual.outputs['AIC-902']?.at(-1) ?? 0) - gram.base).toBeCloseTo(-0.06 * 50, 3);
  });

  it('mexem na MV da malha, e não na MV que o cenário pediu', () => {
    const sp = scenarioInput('AIC-902-SP');
    const mv = scenarioInput('FIC-105');
    if (!sp || !mv) throw new Error('a malha da gramatura saiu do catálogo');

    const r = runScenario({
      moves: [{ tag: 'AIC-902-SP', to: sp.base + 2, atS: 0 }],
      mode: 'automático',
      horizonS: 1800,
    });
    const serieMv = r.inputs['FIC-105'] ?? [];
    expect(serieMv.at(-1)).not.toBeCloseTo(mv.base, 3);
  });

  it('não aceitam uma mudança na MV enquanto estão em automático', () => {
    const mv = scenarioInput('FIC-105');
    if (!mv) throw new Error('FIC-105 saiu do catálogo do cenário');

    const moves = [{ tag: 'FIC-105', to: mv.max, atS: 0 }] as const;
    const auto = runScenario({ moves, mode: 'automático', horizonS: 1800 });
    const manual = runScenario({ moves, mode: 'manual', horizonS: 1800 });

    // em automático quem manda na válvula é a malha: o degrau não entra
    expect(auto.inputs['FIC-105']?.[0]).toBeCloseTo(mv.base, 6);
    // em manual o degrau entra inteiro
    expect(manual.inputs['FIC-105']?.[0]).toBeCloseTo(mv.max, 6);
  });

  it('mantêm a MV dentro da faixa dela, mesmo num setpoint impossível', () => {
    const sp = scenarioInput('AIC-902-SP');
    const mv = scenarioInput('FIC-105');
    if (!sp || !mv) throw new Error('a malha da gramatura saiu do catálogo');

    const r = runScenario({
      moves: [{ tag: 'AIC-902-SP', to: sp.max, atS: 0 }],
      mode: 'automático',
      horizonS: 3600,
    });
    for (const valor of r.inputs['FIC-105'] ?? []) {
      expect(valor).toBeGreaterThanOrEqual(mv.min - 1e-6);
      expect(valor).toBeLessThanOrEqual(mv.max + 1e-6);
    }
  });

  it('não travam depois de saturar: a MV volta quando o erro inverte', () => {
    /*
      O teste do anti-windup. Primeiro um setpoint que a válvula não alcança —
      ela vai ao fim de curso e fica. Depois o setpoint volta à base. Com
      anti-windup a MV volta para perto da base; sem ele, a integral acumulada
      na saturação manteria a válvula no teto por minutos.
    */
    const sp = scenarioInput('AIC-902-SP');
    const mv = scenarioInput('FIC-105');
    if (!sp || !mv) throw new Error('a malha da gramatura saiu do catálogo');

    const r = runScenario({
      moves: [
        { tag: 'AIC-902-SP', to: sp.max, atS: 0 },
        { tag: 'AIC-902-SP', to: sp.base, atS: 600 },
      ],
      mode: 'automático',
      horizonS: 3600,
    });
    const serieMv = r.inputs['FIC-105'] ?? [];
    expect(valueAtS(serieMv, 600)).toBeGreaterThan(mv.base);
    expect(serieMv.at(-1) ?? 0).toBeCloseTo(mv.base, 0);
  });
});

describe('a sintonia lambda', () => {
  it('sai de Kc = tau / (K · (lambda + theta)) e Ti = tau', () => {
    for (const loop of SCENARIO_LOOPS) {
      const relacao = scenarioRelations().find((r) => r.input === loop.mv && r.output === loop.pv);
      if (!relacao) throw new Error(`a malha ${loop.id} perdeu a relação ${loop.mv} → ${loop.pv}`);

      const { kc, tiS } = tuningOf(loop);
      expect(kc).toBeCloseTo(relacao.tauS / (relacao.kp * (loop.lambdaS + relacao.deadTimeS)), 9);
      expect(tiS).toBe(relacao.tauS);
    }
  });
});

describe('a análise de uma saída', () => {
  it('acha o pico, a chegada, o fim e a estabilização de um degrau', () => {
    const entrada = scenarioInput('FIC-109');
    if (!entrada) throw new Error('FIC-109 saiu do catálogo do cenário');

    const r = runScenario({
      moves: [{ tag: 'FIC-109', to: entrada.base + 80, atS: 0 }],
      mode: 'manual',
      horizonS: 3600,
    });
    const a = r.analysis['AIC-306'];
    if (!a) throw new Error('a análise de AIC-306 não veio');

    expect(a.moved).toBe(true);
    // um degrau sem oscilação tem pico no fim e valor final igual ao pico
    expect(a.peak).toBeCloseTo(a.finalDelta, 3);
    expect(a.arrivalS).not.toBeNull();
    expect(a.arrivalS ?? 0).toBeGreaterThan(0);
    expect(a.settledAtS).not.toBeNull();
    expect(a.settledAtS ?? 0).toBeLessThan(3600);
  });

  it('conta o tempo fora de especificação', () => {
    const entrada = scenarioInput('FIC-109');
    const saida = SCENARIO_OUTPUTS.find((o) => o.tag === 'AIC-306');
    if (!entrada || !saida) throw new Error('FIC-109 ou AIC-306 saíram do catálogo');

    // um degrau grande o bastante para tirar a saída da faixa e deixá-la lá
    const r = runScenario({
      moves: [{ tag: 'FIC-109', to: entrada.max, atS: 0 }],
      mode: 'manual',
      horizonS: 3600,
    });
    const a = r.analysis['AIC-306'];
    const serie = r.outputs['AIC-306'] ?? [];
    const foraNoFim = (serie.at(-1) ?? saida.base) > saida.hi;

    if (foraNoFim) expect(a?.outOfSpecS ?? 0).toBeGreaterThan(0);
    // e o tempo fora nunca passa do horizonte
    expect(a?.outOfSpecS ?? 0).toBeLessThanOrEqual(3600 + RECORD_EVERY_S);
  });
});

describe('a produção', () => {
  it('é largura × velocidade × gramatura, e não uma relação simulada', () => {
    // 8 m × 1.250 m/min × 75 g/m² × 60 min/h ÷ 1e6 = 45 t/h
    expect(productionTh(1250, 75)).toBeCloseTo(45, 6);
  });

  it('acompanha a velocidade no cenário', () => {
    const vel = scenarioInput('SIC-1104');
    if (!vel) throw new Error('SIC-1104 saiu do catálogo do cenário');

    const parado = paradoS(1800);
    const rapido = runScenario({
      moves: [{ tag: 'SIC-1104', to: vel.max, atS: 0 }],
      mode: 'manual',
      horizonS: 1800,
    });
    expect(rapido.productionTh[0] ?? 0).toBeGreaterThan(parado.productionTh[0] ?? 0);
  });
});

describe('o custo', () => {
  it('roda uma simulação de 60 min abaixo de 30 ms', () => {
    const entrada = scenarioInput('FIC-109');
    if (!entrada) throw new Error('FIC-109 saiu do catálogo do cenário');

    const cenario = {
      moves: [{ tag: 'FIC-109', to: entrada.base + 50, atS: 0 }],
      mode: 'automático' as const,
      horizonS: 3600,
    };

    // uma rodada para aquecer o JIT, e a medida na mediana de nove
    runScenario(cenario);
    const amostras: number[] = [];
    for (let i = 0; i < 9; i += 1) {
      const t0 = performance.now();
      runScenario(cenario);
      amostras.push(performance.now() - t0);
    }
    amostras.sort((a, b) => a - b);
    const mediana = amostras[4] ?? 0;

    expect(mediana).toBeLessThan(30);
  });
});
