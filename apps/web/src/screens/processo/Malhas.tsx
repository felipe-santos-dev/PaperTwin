import { cascadePairs } from '@mp1/shared/simulation';
import { processVariable, type ProcessVariable } from '@mp1/shared';

import { fraction } from '../../ui/chart/scale';
import { num, tagValue } from '../../ui/format';
import { Panel } from '../../ui/Panel';
import { PRIORITY_COLOR, type DesignPriority } from '../../ui/priority';
import type { TagValue } from '../../api/process';

/**
 * Malhas de controle da seção: modo, PV × SP, saída e saturação.
 *
 * ## O modo não é inventado
 *
 * A API não informa o modo do controlador — foi dito desde a Fase 3 antiga, no
 * `title` da coluna "Malha" da tabela, e continua verdade. Escrever AUTO num
 * cartão porque o cartão tem lugar para isso seria o pior tipo de número novo:
 * um que parece medição e é enfeite.
 *
 * Então o cartão diz o que o repositório sabe, e a origem de cada coisa:
 *
 * - **CASCATA** sai da estrutura do modelo, de `cascadePairs()`: são as seis
 *   cascatas que o motor monta, com a medida de qualidade mandando na malha de
 *   campo. É propriedade do modelo, não leitura do campo.
 * - **MALHA** é a controlada que tem setpoint na leitura, e **SEM SP** a
 *   controlada que veio com setpoint nulo.
 *
 * ## A saída da válvula é a posição da MV na faixa dela
 *
 * Na cascata, a saída do controlador mestre **é** o setpoint da escrava — e a
 * escrava é uma TAG do catálogo, com valor, mínimo e máximo. Então a saída em
 * porcentagem é conta sobre dado real, e não estimativa: onde a MV está entre o
 * mínimo e o máximo dela. Saturada é a MV a 5 % de uma das pontas, que é o caso
 * em que o PV pára de perseguir o SP por falta de curso.
 *
 * Fora da cascata não há TAG de MV no dado (a coluna `mv` do catálogo é prosa:
 * "FV-105 em cascata com gramatura"), e aí a saída sai como travessão. Um
 * travessão é uma resposta; 50 % seria uma invenção.
 */

/** A partir de quanto a MV conta como saturada, em fração da faixa. */
const SATURADA = 0.05;

export interface MalhasProps {
  readonly loops: readonly ProcessVariable[];
  readonly values: ReadonlyMap<string, TagValue>;
  readonly priorityOf: (tag: string) => DesignPriority | null;
}

export function Malhas({ loops, values, priorityOf }: MalhasProps) {
  const mvOf = new Map(cascadePairs().map((pair) => [pair.pv, pair.mv]));

  if (loops.length === 0) {
    return (
      <Panel help="processo.malhas" title="Malhas de controle">
        <p className="text-[12px] text-fg-2">Esta seção não tem malha no catálogo: só medições.</p>
      </Panel>
    );
  }

  return (
    <div className="grid grid-cols-4 gap-4">
      {loops.map((loop) => {
        const reading = values.get(loop.tag);
        const pv = reading?.value ?? null;
        const sp = reading?.setpoint ?? null;
        const mvTag = mvOf.get(loop.tag) ?? null;
        const mv = mvTag ? processVariable(mvTag) : null;
        const mvValue = mvTag ? (values.get(mvTag)?.value ?? null) : null;
        const saida = mv && mvValue !== null ? fraction(mvValue, mv.min, mv.max) : null;
        const saturada = saida !== null && (saida <= SATURADA || saida >= 1 - SATURADA);
        const priority = priorityOf(loop.tag);
        const modo = mvTag !== null ? 'CASCATA' : sp === null ? 'SEM SP' : 'MALHA';

        return (
          <Panel
            key={loop.tag}
            help="processo.malhas"
            /*
              A TAG é o título, e o nome é a primeira linha do corpo.

              O título de um `Panel` não encolhe — ele é o nome do painel, e um
              nome cortado é pior que uma legenda cortada. Num cartão de 300 px
              (quatro cartões em 1.280), "Consistência da massa grossa" sozinho
              come o cabeçalho inteiro e empurra o chip de modo para fora da
              borda. A TAG mede 70 px, é a identidade da malha numa sala de
              controle, e é ela que fica no cabeçalho.

              O nome ficava ao lado dela, no `context`, que corta com
              reticências: em 1.280 os seis cartões do preparo mostravam
              "Dosagem de polímero de rete…", contra a regra do layout novo de
              nome sempre inteiro. Descendo para a primeira linha do corpo ele
              tem a largura do cartão em vez do que sobra do cabeçalho, e sai
              por extenso — em duas linhas, nos nomes mais longos.
            */
            title={<span className="font-mono text-[13px]">{loop.tag}</span>}
            label={`Malha ${loop.tag}`}
            aside={
              <span
                title={
                  mvTag !== null
                    ? `Cascata do modelo: ${loop.tag} manda em ${mvTag}. A API não informa o modo do controlador.`
                    : 'A API não informa o modo do controlador; o cartão diz se a malha tem setpoint na leitura.'
                }
                className={`shrink-0 border px-1.5 py-px font-mono text-[10px] ${
                  modo === 'SEM SP' ? 'border-fg-3 text-fg' : 'border-line-strong text-fg-2'
                }`}
              >
                {modo}
              </span>
            }
            className={saturada ? 'border-alarm-2/50' : ''}
            bodyClassName="flex flex-col gap-3"
          >
            <p className="text-[12px] leading-tight text-fg-2">{loop.name}</p>
            <div className="flex items-end gap-4">
              <Valor
                rotulo="PV"
                texto={tagValue(pv, loop.unit)}
                cor={priority ? PRIORITY_COLOR[priority] : null}
              />
              <Valor rotulo="SP" texto={sp === null ? '—' : tagValue(sp, loop.unit)} fraco />
              <span className="ml-auto text-[11px] text-fg-3">{loop.unit}</span>
            </div>
            <div className="flex items-center gap-2">
              <span
                title={
                  mvTag === null
                    ? 'Sem TAG de MV no dado: a coluna `mv` do catálogo é prosa, não uma tag.'
                    : `Saída = posição de ${mvTag} na faixa dele`
                }
                className="w-12 shrink-0 truncate font-mono text-[10px] text-fg-3"
              >
                {mvTag ?? 'saída'}
              </span>
              <span className="relative block h-1.5 flex-1 bg-track">
                {saida !== null ? (
                  <span
                    className={`absolute inset-y-0 left-0 ${saturada ? 'bg-alarm-2' : 'bg-fg-2'}`}
                    style={{ width: `${(saida * 100).toFixed(1)}%` }}
                  />
                ) : null}
              </span>
              <span className="w-10 shrink-0 text-right font-mono text-[10px] text-fg-2">
                {saida === null ? '—' : `${num(saida * 100, 0)}%`}
              </span>
            </div>
            {saturada && mvTag ? (
              <p className="text-[11px] text-alarm-2">
                {mvTag} no fim do curso: o PV pode não alcançar o SP.
              </p>
            ) : null}
          </Panel>
        );
      })}
    </div>
  );
}

function Valor({
  rotulo,
  texto,
  cor = null,
  fraco = false,
}: {
  readonly rotulo: string;
  readonly texto: string;
  readonly cor?: string | null;
  readonly fraco?: boolean;
}) {
  return (
    <span className="min-w-0">
      <span className="block font-mono text-[10px] text-fg-3">{rotulo}</span>
      <span
        className={`font-mono text-[20px] font-medium ${fraco ? 'text-fg-2' : ''}`}
        style={{ color: cor ?? undefined }}
      >
        {texto}
      </span>
    </span>
  );
}
