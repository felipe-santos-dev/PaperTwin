import type { FopdtRelation } from '@mp1/shared';
import {
  scenarioInput,
  scenarioOutput,
  scenarioRelations,
  SCENARIO_LOOPS,
  type LoopsMode,
  type ScenarioInput,
  type ScenarioOutput,
} from '@mp1/shared/simulation/scenario';

/**
 * Modo objetivo: diga onde quer chegar, e o simulador diz o que mexer.
 *
 * É o motor ao contrário, e por isso ele responde menos do que parece. A conta
 * é **de regime permanente**: Δu = Δy / K, com o ganho da relação que liga a
 * entrada à propriedade. Ela não integra nada, não conhece a trajetória e não
 * sabe o que acontece no meio do caminho — o que ela diz é "para onde levar o
 * controle", e o tempo que ela mostra é quando 63 % do efeito terá chegado
 * (θ + τ), não quando ele acaba. Quem quer a curva clica em "Simular", e aí é
 * o motor de verdade que responde.
 *
 * ## Por que o caminho encadeado está aqui
 *
 * Mexer no vapor do G4 muda a umidade final, mas não há relação de PIC-514 para
 * AIC-903: há PIC-514 → AIC-901 e AIC-901 → AIC-903. Sem seguir a cadeia, o
 * modo objetivo diria "nenhuma variável mexe nisso" sobre a umidade final
 * enquanto o mapa de propagação, na mesma tela, mostra o vapor chegando nela.
 * Os ganhos se multiplicam, os tempos se somam, e a variável do meio entra como
 * efeito colateral — porque ela é um, e pode sair da especificação sozinha.
 *
 * ## O que a malha faz com tudo isto
 *
 * Em automático, a malha devolve ao setpoint o que a entrada tirou. Então
 * mexer numa entrada que a malha controla é empurrar contra o controle, e a
 * resposta certa é mexer no **setpoint** — que é a primeira opção quando a
 * propriedade tem malha. As outras continuam na lista, com o aviso, porque em
 * manual elas são exatamente o que se quer.
 */

export interface EfeitoColateral {
  readonly tag: string;
  readonly name: string;
  readonly unit: string;
  readonly delta: number;
  readonly decimals: number;
  /** O valor que a saída teria sai da especificação dela. */
  readonly fora: boolean;
}

export interface OpcaoDoObjetivo {
  readonly tag: string;
  readonly name: string;
  readonly unit: string;
  readonly decimals: number;
  readonly de: number;
  /** Para onde levar a entrada, já na grade do controle. */
  readonly para: number;
  /** Cabe na faixa do catálogo. */
  readonly viavel: boolean;
  readonly min: number;
  readonly max: number;
  /** θ + τ do caminho, em segundos: quando 63 % do efeito chegou. */
  readonly tempoS: number;
  readonly colaterais: readonly EfeitoColateral[];
  /** Em automático, a malha desfaz este efeito. */
  readonly brigaComMalha: boolean;
  /** Uma linha de aviso, quando há o que avisar. */
  readonly aviso: string | null;
  /** O caminho percorrido, para o selo de estimada e para a explicação. */
  readonly caminho: readonly FopdtRelation[];
  readonly estimada: boolean;
  /** Esta opção é mexer no setpoint da malha, e não numa entrada solta. */
  readonly ehSetpoint: boolean;
}

/** As propriedades que o modo objetivo oferece: as finais do papel. */
export function propriedadesDoObjetivo(): readonly ScenarioOutput[] {
  return [...SCENARIO_OUTPUTS_FINAIS];
}

const SCENARIO_OUTPUTS_FINAIS: readonly ScenarioOutput[] = (() => {
  const todas: ScenarioOutput[] = [];
  for (const relacao of scenarioRelations()) {
    const saida = scenarioOutput(relacao.output);
    if (saida?.finalProperty && !todas.includes(saida)) todas.push(saida);
  }
  return Object.freeze(todas);
})();

/** O valor na grade do controle da entrada, como em `cenario.ts`. */
function naGrade(entrada: ScenarioInput, valor: number): number {
  const passos = Math.round((valor - entrada.min) / entrada.step);
  return Number((entrada.min + passos * entrada.step).toFixed(entrada.decimals));
}

/**
 * As opções para levar `alvo` ao valor pedido, da melhor para a pior.
 *
 * A ordem é a do prompt, e cada degrau dela responde a uma pergunta que a
 * anterior não responde: **dá para fazer** (cabe na faixa), **vai ficar**
 * (a malha não desfaz), **custa o quê** (quantas saídas saem da especificação)
 * e só então **quão rápido**. Ordenar pelo tempo antes do resto poria no topo
 * uma mudança veloz que estoura outra propriedade.
 */
export function opcoesDoObjetivo(
  alvoTag: string,
  valorAlvo: number,
  mode: LoopsMode,
): readonly OpcaoDoObjetivo[] {
  const alvo = scenarioOutput(alvoTag);
  if (!alvo) return [];

  const dy = valorAlvo - alvo.base;
  if (Math.abs(dy) < 1e-9) return [];

  const auto = mode === 'automático';
  const relacoes = scenarioRelations();
  const malha = SCENARIO_LOOPS.find((loop) => loop.pv === alvoTag) ?? null;
  const opcoes: OpcaoDoObjetivo[] = [];

  /*
    Em automático, a primeira opção é o setpoint — e ela é de outra natureza.

    Não há Δu = Δy / K aqui: o setpoint **é** o alvo, e quem procura a entrada
    é a malha. O tempo é o do caminho MV → PV mais o λ da sintonia, que é a
    constante de tempo que se pede ao controle em malha fechada.
  */
  if (auto && malha) {
    const sp = scenarioInput(malha.sp);
    const doMv = relacoes.find((r) => r.input === malha.mv && r.output === malha.pv);
    if (sp) {
      const para = naGrade(sp, valorAlvo);
      opcoes.push({
        tag: sp.tag,
        name: sp.name,
        unit: sp.unit,
        decimals: sp.decimals,
        de: sp.base,
        para,
        viavel: para >= sp.min && para <= sp.max,
        min: sp.min,
        max: sp.max,
        tempoS: (doMv?.deadTimeS ?? 0) + malha.lambdaS,
        colaterais: [],
        brigaComMalha: false,
        aviso: `a malha ${malha.pv} move ${malha.mv} sozinha para chegar lá`,
        caminho: doMv ? [doMv] : [],
        estimada: false,
        ehSetpoint: true,
      });
    }
  }

  for (const caminho of caminhosAte(alvoTag, relacoes)) {
    const primeira = caminho[0];
    if (!primeira) continue;
    const entrada = scenarioInput(primeira.input);
    if (!entrada) continue;

    // em automático, a MV da própria malha do alvo não é oferecida: ela é do controle
    if (auto && malha && entrada.tag === malha.mv && caminho.length === 1) continue;

    const ganho = caminho.reduce((produto, relacao) => produto * relacao.kp, 1);
    if (ganho === 0) continue;

    const du = dy / ganho;
    const para = naGrade(entrada, entrada.base + du);
    const tempoS = caminho.reduce((soma, relacao) => soma + relacao.deadTimeS + relacao.tauS, 0);
    const brigaComMalha = auto && malha !== null;

    opcoes.push({
      tag: entrada.tag,
      name: entrada.name,
      unit: entrada.unit,
      decimals: entrada.decimals,
      de: entrada.base,
      para,
      viavel: para >= entrada.min && para <= entrada.max,
      min: entrada.min,
      max: entrada.max,
      tempoS,
      colaterais: colateraisDe(entrada, du, alvoTag, caminho, relacoes),
      brigaComMalha,
      aviso: avisoDe({ auto, malha: malha !== null, alvoTag, entrada, caminho }),
      caminho,
      estimada: caminho.some((relacao) => relacao.source !== 'B'),
      ehSetpoint: false,
    });
  }

  return opcoes.sort((a, b) => pontos(a) - pontos(b));
}

/**
 * A nota de cada opção: quanto menor, mais acima ela fica.
 *
 * Os pesos são degraus, e não uma soma de coisas comparáveis: inviável (1.000)
 * nunca perde para rápido, brigar com a malha (500) nunca perde para um
 * colateral, e o tempo entra em minutos só para desempatar o resto.
 */
function pontos(opcao: OpcaoDoObjetivo): number {
  return (
    (opcao.viavel ? 0 : 1000) +
    (opcao.brigaComMalha ? 500 : 0) +
    opcao.colaterais.filter((efeito) => efeito.fora).length * 100 +
    opcao.tempoS / 60
  );
}

/**
 * Os caminhos de uma entrada até a saída, com no máximo duas pernas.
 *
 * Duas, e não n, porque é o que o recorte tem — a única cadeia é
 * PIC-514 → AIC-901 → AIC-903 — e porque a conta de regime permanente perde o
 * sentido quando o caminho fica longo: multiplicar quatro ganhos estimados dá
 * um número com a precisão de nenhum deles. Se o modelo crescer, isto aqui é o
 * lugar de crescer junto, com os olhos abertos.
 */
function caminhosAte(
  alvoTag: string,
  relacoes: readonly FopdtRelation[],
): readonly (readonly FopdtRelation[])[] {
  const caminhos: (readonly FopdtRelation[])[] = [];

  for (const ultima of relacoes) {
    if (ultima.output !== alvoTag) continue;

    if (scenarioInput(ultima.input)) {
      caminhos.push([ultima]);
      continue;
    }

    // a entrada desta relação é uma saída: procure quem a move
    for (const primeira of relacoes) {
      if (primeira.output !== ultima.input) continue;
      if (!scenarioInput(primeira.input)) continue;
      caminhos.push([primeira, ultima]);
    }
  }

  return caminhos;
}

/**
 * O que mais essa entrada mexe, além do alvo.
 *
 * Inclui a variável do meio de um caminho encadeado: ela é uma saída de
 * verdade, com especificação própria, e empurrar o vapor até a umidade final
 * pode deixar a umidade antes da colagem fora da faixa no meio do caminho.
 */
function colateraisDe(
  entrada: ScenarioInput,
  du: number,
  alvoTag: string,
  caminho: readonly FopdtRelation[],
  relacoes: readonly FopdtRelation[],
): readonly EfeitoColateral[] {
  const efeitos: EfeitoColateral[] = [];

  const juntar = (tag: string, delta: number) => {
    const saida = scenarioOutput(tag);
    if (!saida || tag === alvoTag) return;
    if (efeitos.some((efeito) => efeito.tag === tag)) return;
    const valor = saida.base + delta;
    efeitos.push({
      tag,
      name: saida.name,
      unit: saida.unit,
      delta,
      decimals: saida.decimals,
      fora: valor < saida.lo || valor > saida.hi,
    });
  };

  const doMeio = caminho[0];
  if (caminho.length > 1 && doMeio) juntar(doMeio.output, doMeio.kp * du);

  for (const relacao of relacoes) {
    if (relacao.input !== entrada.tag) continue;
    if (relacao.output === alvoTag) continue;
    juntar(relacao.output, relacao.kp * du);
  }

  return efeitos;
}

function avisoDe({
  auto,
  malha,
  entrada,
  caminho,
}: {
  readonly auto: boolean;
  readonly malha: boolean;
  readonly alvoTag: string;
  readonly entrada: ScenarioInput;
  readonly caminho: readonly FopdtRelation[];
}): string | null {
  const partes: string[] = [];

  if (auto && malha) partes.push('em automático a malha desfaz esse efeito (só vale em manual)');
  else if (auto && entrada.loop !== null) {
    partes.push(`em automático a malha de ${entrada.loop} briga com essa mudança`);
  }

  if (caminho.length > 1) {
    const meio = scenarioOutput(caminho[0]?.output ?? '');
    partes.push(`caminho indireto pela ${(meio?.name ?? 'variável do meio').toLowerCase()}`);
  }
  if (caminho.some((relacao) => relacao.source !== 'B')) partes.push('inclui relação estimada');

  return partes.length > 0 ? partes.join(' · ') : null;
}
