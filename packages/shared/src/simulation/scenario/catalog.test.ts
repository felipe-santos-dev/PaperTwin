import { describe, expect, it } from 'vitest';

import { processVariable } from '../../process/catalog';
import { PROCESS_RELATIONS } from '../../process/relations';
import {
  SCENARIO_INPUTS,
  SCENARIO_LOOPS,
  SCENARIO_OUTPUTS,
  scenarioBase,
  scenarioInput,
  scenarioLoop,
  scenarioOutput,
} from './catalog';

describe('o recorte do catálogo', () => {
  it('tem as dezesseis entradas e as doze saídas do prompt', () => {
    expect(SCENARIO_INPUTS.length).toBe(16);
    expect(SCENARIO_OUTPUTS.length).toBe(12);
  });

  it('não repete TAG', () => {
    const tags = [...SCENARIO_INPUTS.map((i) => i.tag), ...SCENARIO_OUTPUTS.map((o) => o.tag)];
    expect(new Set(tags).size).toBe(tags.length);
  });

  it('acha pela TAG e devolve null para quem não é do cenário', () => {
    expect(scenarioInput('SIC-1104')?.tag).toBe('SIC-1104');
    expect(scenarioOutput('AIC-902')?.tag).toBe('AIC-902');
    expect(scenarioInput('AIC-902')).toBeNull();
    expect(scenarioOutput('SIC-1104')).toBeNull();
    expect(scenarioInput('NAO-EXISTE')).toBeNull();
  });

  it('a base de uma TAG vale para entrada e para saída', () => {
    expect(scenarioBase('SIC-1104')).toBe(1250);
    expect(scenarioBase('AIC-902')).toBe(75);
    expect(scenarioBase('NAO-EXISTE')).toBeNull();
  });
});

describe('o ponto de operação é o da LISTA-BASE', () => {
  /*
    Estes quatro números são o zero de todas as curvas: as relações FOPDT
    trabalham em desvio, e uma base errada desloca o simulador inteiro de uma
    vez, sem erro nenhum aparecendo. Por isso eles estão escritos num teste.
  */
  it('1.250 m/min, 75 g/m², umidade final 4,8 %', () => {
    expect(scenarioInput('SIC-1104')?.base).toBe(1250);
    expect(scenarioOutput('AIC-902')?.base).toBe(75);
    expect(scenarioOutput('AIC-903')?.base).toBe(4.8);
    // e o setpoint de cada malha nasce na base da PV dela
    expect(scenarioInput('AIC-902-SP')?.base).toBe(scenarioOutput('AIC-902')?.base);
    expect(scenarioInput('AIC-903-SP')?.base).toBe(scenarioOutput('AIC-903')?.base);
  });
});

describe('cada entrada é coerente', () => {
  for (const input of SCENARIO_INPUTS) {
    describe(input.tag, () => {
      it('tem a base dentro da faixa, e a faixa com largura', () => {
        expect(input.min).toBeLessThan(input.max);
        expect(input.base).toBeGreaterThanOrEqual(input.min);
        expect(input.base).toBeLessThanOrEqual(input.max);
      });

      it('tem passo que cabe na faixa e casas decimais sãs', () => {
        expect(input.step).toBeGreaterThan(0);
        expect(input.step).toBeLessThanOrEqual(input.max - input.min);
        expect(input.decimals).toBeGreaterThanOrEqual(0);
        expect(input.decimals).toBeLessThanOrEqual(3);
      });

      it('tem nome, unidade e seção', () => {
        expect(input.name.length).toBeGreaterThan(2);
        expect(input.unit.length).toBeGreaterThan(0);
        expect(input.section.length).toBeGreaterThan(2);
      });

      it('o tipo bate com a malha', () => {
        if (input.kind === 'sp') {
          expect(input.setpointOf, `${input.tag} é sp e precisa de malha`).not.toBeNull();
          expect(input.loop).toBeNull();
        } else {
          expect(input.setpointOf).toBeNull();
        }
        if (input.kind === 'dist') expect(input.loop).toBeNull();
      });
    });
  }
});

describe('os nomes não divergem do catálogo do processo', () => {
  /*
    O recorte não pode virar um catálogo paralelo: se a `FIC-105` se chamar
    "Vazão de massa grossa" no processo e outra coisa aqui, a tela do Simulador
    e a de Processo passam a falar de coisas diferentes com a mesma TAG. O nome
    é resolvido pelo catálogo do processo na carga; este teste é o que impede
    alguém de escrever um nome à mão por cima.
  */
  for (const input of SCENARIO_INPUTS) {
    const doProcesso = processVariable(input.tag);
    if (!doProcesso) continue;
    it(`${input.tag} usa o nome e a unidade do processo`, () => {
      expect(input.name).toBe(doProcesso.name);
      expect(input.unit).toBe(doProcesso.unit);
    });
  }

  it('as duas TAGs de setpoint são as únicas que o processo não tem', () => {
    const semProcesso = SCENARIO_INPUTS.filter((i) => processVariable(i.tag) === null).map(
      (i) => i.tag,
    );
    expect(semProcesso.sort()).toEqual(['AIC-902-SP', 'AIC-903-SP']);
  });
});

describe('cada saída é coerente', () => {
  for (const output of SCENARIO_OUTPUTS) {
    it(`${output.tag} tem a base dentro da especificação`, () => {
      expect(output.lo).toBeLessThan(output.hi);
      expect(output.base).toBeGreaterThanOrEqual(output.lo);
      expect(output.base).toBeLessThanOrEqual(output.hi);
      expect(output.name.length).toBeGreaterThan(2);
      expect(output.section.length).toBeGreaterThan(2);
    });
  }

  it('as nove propriedades finais do papel estão marcadas', () => {
    const finais = SCENARIO_OUTPUTS.filter((o) => o.finalProperty).map((o) => o.tag);
    expect(finais.length).toBe(9);
    // as três que não são: umidade antes da colagem, cinzas e consistência
    const meio = SCENARIO_OUTPUTS.filter((o) => !o.finalProperty).map((o) => o.tag);
    expect(meio.sort()).toEqual(['AI-407', 'AIC-306', 'AIC-901']);
  });
});

describe('as faixas estimadas estão marcadas, e são só as três', () => {
  it('WIC-401, PIC-604A e PDIC-702 — e mais ninguém', () => {
    const estimadas = SCENARIO_INPUTS.filter((i) => i.range === 'estimado').map((i) => i.tag);
    expect(estimadas.sort()).toEqual(['PDIC-702', 'PIC-604A', 'WIC-401']);
  });

  it('com os valores do prompt', () => {
    expect(scenarioInput('WIC-401')).toMatchObject({ base: 1000, min: 700, max: 1300 });
    expect(scenarioInput('PIC-604A')).toMatchObject({ base: 2.0, min: 1, max: 3 });
    expect(scenarioInput('PDIC-702')).toMatchObject({ base: 20, min: 0, max: 60 });
  });

  it('o resto vem do catálogo', () => {
    for (const input of SCENARIO_INPUTS) {
      if (input.range === 'estimado') continue;
      expect(input.range, input.tag).toBe('catálogo');
    }
  });
});

describe('as duas malhas', () => {
  it('são a da gramatura e a da umidade, com os λ do prompt', () => {
    expect(SCENARIO_LOOPS.map((l) => l.id)).toEqual(['gramatura', 'umidade']);
    expect(scenarioLoop('gramatura')).toMatchObject({
      pv: 'AIC-902',
      sp: 'AIC-902-SP',
      mv: 'FIC-105',
      lambdaS: 90,
    });
    expect(scenarioLoop('umidade')).toMatchObject({
      pv: 'AIC-903',
      sp: 'AIC-903-SP',
      mv: 'PIC-711',
      lambdaS: 45,
    });
  });

  for (const loop of SCENARIO_LOOPS) {
    describe(loop.id, () => {
      it('aponta para TAGs que existem no recorte', () => {
        expect(scenarioOutput(loop.pv), `PV ${loop.pv}`).not.toBeNull();
        expect(scenarioInput(loop.sp), `SP ${loop.sp}`).not.toBeNull();
        expect(scenarioInput(loop.mv), `MV ${loop.mv}`).not.toBeNull();
      });

      it('a MV se declara dela, e o SP também', () => {
        expect(scenarioInput(loop.mv)?.loop).toBe(loop.id);
        expect(scenarioInput(loop.mv)?.kind).toBe('mv');
        expect(scenarioInput(loop.sp)?.setpointOf).toBe(loop.id);
        expect(scenarioInput(loop.sp)?.kind).toBe('sp');
      });

      it('tem relação medida MV → PV, que é de onde sai a sintonia', () => {
        const relacao = PROCESS_RELATIONS.find(
          (r) => r.input === loop.mv && r.output === loop.pv && !r.zoned,
        );
        expect(relacao, `sem ${loop.mv} → ${loop.pv} não há como sintonizar`).toBeDefined();
        expect(relacao?.tauS ?? 0).toBeGreaterThan(0);
        expect(relacao?.kp ?? 0).not.toBe(0);
      });
    });
  }
});

describe('a relação estimada AIC-901 → AIC-903', () => {
  /*
    Ela é a ponte entre a umidade que entra na colagem e a umidade final, e sem
    ela mexer no vapor do grupo principal não chega à propriedade final — o
    simulador responderia "não muda nada" a uma mudança que na máquina muda o
    papel. Os números são estimados, e é isso que `assumed` diz.
  */
  it('existe, com os números do prompt e a origem declarada', () => {
    const relacao = PROCESS_RELATIONS.find((r) => r.input === 'AIC-901' && r.output === 'AIC-903');
    expect(relacao).toBeDefined();
    expect(relacao).toMatchObject({ kp: 0.35, deadTimeS: 25, tauS: 30, source: 'assumed' });
  });
});
