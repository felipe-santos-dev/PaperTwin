import {
  productionTh,
  scenarioInput,
  scenarioOutput,
  SCENARIO_OUTPUTS,
  type ScenarioOutput,
  type ScenarioResult,
} from '@mp1/shared/simulation/scenario';

import { num, signedNum } from '../../ui/format';
import { Panel } from '../../ui/Panel';
import { noCursor, relogio } from './cenario';
import { naRegua } from './faixas';

/**
 * O papel na enroladeira: o que o cenário custa, em papel.
 *
 * As outras duas colunas contam o processo; esta conta o produto. É a coluna
 * que responde à pergunta que paga a conta — "e daí?" —, e por isso ela não
 * repete variável de processo nenhuma: só produção, tempo fora de
 * especificação, tempo até estabilizar e as propriedades finais do papel.
 *
 * ## Por que "minutos fora de especificação" fica no topo
 *
 * Porque é o número que vira refugo. Uma gramatura 1,11 g/m² abaixo do alvo
 * não diz nada a quem não tem a faixa na cabeça; três minutos fora da faixa
 * dizem quantos metros de papel saíram errados. Os três números do topo são,
 * nesta ordem, o que se ganha, o que se perde e quanto tempo dura.
 */

export interface EnroladeiraProps {
  readonly result: ScenarioResult;
  readonly cursorS: number;
}

export function Enroladeira({ result, cursorS }: EnroladeiraProps) {
  const producao = noCursor(result.productionTh, cursorS);
  /*
    A produção de referência sai das mesmas duas bases que o motor usa.

    Velocidade e gramatura, e nada mais: é a conta de `productionTh`, e lê-la
    do mesmo lugar garante que "Δ zero" aqui queira dizer exatamente "o motor
    não mexeu na produção". Uma referência escrita à mão divergiria no dia em
    que o ponto de operação do catálogo mudasse.
  */
  const producaoBase = productionTh(
    scenarioInput('SIC-1104')?.base ?? 0,
    scenarioOutput('AIC-902')?.base ?? 0,
  );

  /*
    Fora de especificação é a união, e não a soma.

    Duas propriedades fora ao mesmo tempo são o mesmo papel ruim passando uma
    vez, não duas. Somar os segundos de cada uma contaria o mesmo metro de
    papel tantas vezes quantas as propriedades que erraram, e um cenário que
    desalinha tudo de uma vez mostraria um refugo maior que o horizonte.
  */
  const foraS = Math.max(
    0,
    ...SCENARIO_OUTPUTS.map((s) => result.analysis[s.tag]?.outOfSpecS ?? 0),
  );

  /** A última a assentar manda: o cenário não está estável enquanto uma não estiver. */
  const estabilizaS = (() => {
    const tempos = SCENARIO_OUTPUTS.map((saida) => result.analysis[saida.tag]).filter(
      (analise) => analise?.moved === true,
    );
    if (tempos.length === 0) return null;
    if (
      tempos.some((analise) => analise?.settledAtS === null || analise?.settledAtS === undefined)
    ) {
      return null;
    }
    return Math.max(...tempos.map((analise) => analise?.settledAtS ?? 0));
  })();

  const propriedades = SCENARIO_OUTPUTS.filter((saida) => saida.finalProperty);

  return (
    <Panel
      title="Papel na enroladeira"
      /*
        "em 01:40", e não "no instante do cursor".

        A frase longa cortava em "no instante d…" na coluna de 300 px de
        1.280, e um contexto cortado não diz nada. O relógio diz mais em menos
        espaço: ele responde "de quando são estes números" com o número, que é
        o que alguém compara com a barra de reprodução logo acima.
      */
      context={`em ${relogio(cursorS)}`}
      help="simulacao.enroladeira"
      bodyClassName="flex min-h-0 flex-col"
    >
      <div className="grid grid-cols-3 gap-px border-b border-line pb-3">
        <Numero
          rotulo="produção"
          valor={`${num(producao, 1)}`}
          unidade="t/h"
          delta={producao - producaoBase}
          casas={1}
        />
        <Numero
          rotulo="fora de especificação"
          valor={foraS === 0 ? '0' : num(foraS / 60, 1)}
          unidade="min"
          grave={foraS > 0}
        />
        <Numero
          rotulo="até estabilizar"
          valor={estabilizaS === null ? '—' : relogio(estabilizaS)}
          unidade={estabilizaS === null ? 'não estabiliza' : 'min:s'}
        />
      </div>

      <ul className="flex flex-col">
        {propriedades.map((saida) => (
          <Propriedade key={saida.tag} saida={saida} result={result} cursorS={cursorS} />
        ))}
      </ul>
    </Panel>
  );
}

function Numero({
  rotulo,
  valor,
  unidade,
  delta,
  casas = 1,
  grave = false,
}: {
  readonly rotulo: string;
  readonly valor: string;
  readonly unidade: string;
  readonly delta?: number;
  readonly casas?: number;
  readonly grave?: boolean;
}) {
  const mexeu = delta !== undefined && Math.abs(delta) >= 10 ** -casas / 2;
  return (
    <div className="px-2">
      <p className="text-[10px] tracking-wide text-fg-3 uppercase">{rotulo}</p>
      <p className={`font-mono text-xl ${grave ? 'text-spec-out' : ''}`}>
        {valor}
        <small className="ml-1 text-[10px] font-normal text-fg-3">{unidade}</small>
      </p>
      {mexeu ? (
        <p className="font-mono text-[11px] text-action">{signedNum(delta, casas)}</p>
      ) : null}
    </div>
  );
}

/**
 * Uma propriedade final, com a faixa de especificação desenhada.
 *
 * A barra é a régua: sem ela, "4,92 %" não diz se está bom. Com ela, a posição
 * do marcador dentro ou fora da banda responde antes de alguém ler o número —
 * e é por isso que a linha inteira fica vermelha quando sai, em vez de só o
 * número: o que importa não é o valor, é que ele saiu.
 */
function Propriedade({
  saida,
  result,
  cursorS,
}: {
  readonly saida: ScenarioOutput;
  readonly result: ScenarioResult;
  readonly cursorS: number;
}) {
  const serie = result.outputs[saida.tag];
  const agora = serie ? noCursor(serie, cursorS) : saida.base;
  const delta = agora - saida.base;
  const fora = agora < saida.lo || agora > saida.hi;

  // a régua, com meia faixa de folga de cada lado e presa nas pontas: `naRegua`
  const pos = (valor: number) => naRegua(valor, saida.lo, saida.hi);

  /*
    O marcador encosta na ponta da barra; nunca passa dela.

    `pos` já prende o valor na régua, mas prender a posição não bastava: o
    marcador é um disco de 10 px centrado no ponto, e em 0 % metade dele
    ficava à esquerda da barra — um valor muito fora aparecia como um disco
    cortado pelo lado de fora, que é a tela parecendo quebrada justamente
    quando ela tem a notícia mais importante para dar.

    `recuo` é o deslocamento que mantém o disco inteiro dentro: nenhum em 0 %,
    a largura toda em 100 %, proporcional no meio. É a mesma conta que o
    `-translate-x-1/2` fazia, só que presa às duas pontas em vez de fixa.
  */
  const recuo = (p: number, largura: number) =>
    `calc(${p.toFixed(1)}% - ${((p * largura) / 100).toFixed(2)}px)`;

  return (
    <li className="border-b border-line px-1 py-2 last:border-0">
      <div className="flex items-baseline gap-2">
        {/*
          O nome quebra em duas linhas; não corta.

          Cortar punha "Gramatura · scanne…" na coluna de 300 px de 1.280, e
          um nome cortado no meio de uma palavra obriga a adivinhar qual
          propriedade é. Em duas linhas ele cabe inteiro, e a linha só fica
          alta nas poucas propriedades de nome comprido.
        */}
        <span className={`text-xs leading-tight ${fora ? 'text-spec-out' : 'text-fg-2'}`}>
          {saida.name}
        </span>
        {/* a TAG não quebra: ela é um identificador, e "AIC-" sobre "902" não é um */}
        <span className="shrink-0 font-mono text-[10px] whitespace-nowrap text-fg-3">
          {saida.tag}
        </span>
        <b className={`ml-auto font-mono text-sm ${fora ? 'text-spec-out' : ''}`}>
          {num(agora, saida.decimals)}
          <small className="ml-1 text-[10px] font-normal text-fg-3">{saida.unit}</small>
        </b>
      </div>

      <div
        role="img"
        aria-label={`${saida.name}: ${num(agora, saida.decimals)} ${saida.unit}, especificação de ${num(saida.lo, saida.decimals)} a ${num(saida.hi, saida.decimals)}${fora ? ', fora da faixa' : ''}`}
        data-regua={saida.tag}
        className="relative mt-1.5 h-2.5"
      >
        <div className="absolute inset-x-0 top-1 h-0.5 bg-line2" />
        <div
          className="absolute top-0.5 h-1.5 rounded-sm bg-band"
          style={{
            left: `${pos(saida.lo).toFixed(1)}%`,
            width: `${(pos(saida.hi) - pos(saida.lo)).toFixed(1)}%`,
          }}
        />
        {/* a base, para saber de onde o valor saiu */}
        <i
          aria-hidden="true"
          data-marca="base"
          className="absolute top-0 h-2.5 w-px bg-fg-3"
          style={{ left: recuo(pos(saida.base), 1) }}
        />
        {/*
          `data-marca`: o teste de ponta a ponta precisa apontar para isto.

          Um marcador fora da régua é um defeito que nenhum teste de unidade
          pega — a conta da posição pode estar certa e o desenho ainda sair do
          lugar — e que só se vê medindo o DOM pintado. Para medir, o teste
          precisa de um nome estável, e uma classe de estilo não é um: ela muda
          quando a cor muda. O atributo é o contrato.
        */}
        <i
          aria-hidden="true"
          data-marca="valor"
          className={`absolute top-0 size-2.5 rounded-full ${fora ? 'bg-spec-out' : 'bg-fg'}`}
          style={{ left: recuo(pos(agora), 10) }}
        />
      </div>

      <div className="mt-0.5 flex items-baseline justify-between font-mono text-[10px] text-fg-3">
        <span>{num(saida.lo, saida.decimals)}</span>
        <span className={delta === 0 ? '' : fora ? 'text-spec-out' : 'text-action'}>
          {signedNum(delta, saida.decimals)}
        </span>
        <span>{num(saida.hi, saida.decimals)}</span>
      </div>
    </li>
  );
}
