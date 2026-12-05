import type { LoopsMode, ScenarioMove, ScenarioResult } from '@mp1/shared/simulation/scenario';

import { Chip } from '../../ui/Chip';
import { Lanes, type LaneDef } from '../../ui/Lanes';
import { Panel } from '../../ui/Panel';
import { SECOES_DO_MAPA, type SecaoId } from './cenario';
import { faixasDoTempo, marcasDoTempo, textoDoPico, vaziaPorque } from './faixas';

/**
 * Resposta no tempo: a pilha de faixas, com um eixo de tempo só.
 *
 * A Fase 6 deixou esta seção lendo o motor por um tradutor que fingia ser a
 * API antiga. A Fase 7 a refaz como `Lanes`, que é o componente compartilhado
 * para "o que aconteceu com estas coisas ao mesmo tempo" — e com isso a tela
 * passa a ter **uma** forma de desenhar série, igual à do Turno e à de
 * Bobinas, em vez de um gráfico próprio que só ela sabia ler.
 *
 * ## O que cada linha é
 *
 * A cinza tracejada é "sem mexer": no simulador ela é o ponto de operação do
 * catálogo, uma reta, porque no cenário nada se move sozinho. A colorida é o
 * cenário. A âmbar tracejada é o B fixado. A banda ao fundo é a
 * especificação. O que se lê é a **distância** entre elas, e é por isso que as
 * três dividem a mesma faixa em vez de virarem três gráficos.
 *
 * ## O "Fixar como B" não mora aqui
 *
 * Ele fica no cabeçalho da tela, ao lado de "Levar ao Processo", como no
 * protótipo: é um comando sobre o **cenário** — congela o resultado inteiro —, e
 * não sobre esta pilha. O que esta seção mostra dele é o efeito: a curva âmbar
 * tracejada e a palavra "B fixado" na legenda.
 *
 * ## O cursor é o do mapa
 *
 * A linha vertical é o mesmo instante que a barra de reprodução move e que os
 * três painéis de cima mostram. Sem ela, a pilha seria um resumo do cenário
 * inteiro ao lado de painéis que falam de um instante — duas conversas.
 */

export interface RespostaProps {
  readonly result: ScenarioResult;
  readonly b: ScenarioResult | null;
  readonly moves: readonly ScenarioMove[];
  readonly mode: LoopsMode;
  readonly cursorS: number;
  readonly horizonS: number;
  readonly secaoFiltrada: SecaoId | null;
  readonly onFiltrar: (secao: SecaoId | null) => void;
}

const COR = {
  entrada: 'var(--color-action)',
  malha: 'var(--color-violet)',
  saída: 'var(--color-fg)',
} as const;

export function Resposta({
  result,
  b,
  moves,
  mode,
  cursorS,
  horizonS,
  secaoFiltrada,
  onFiltrar,
}: RespostaProps) {
  const faixas = faixasDoTempo({ result, b, moves, mode, secao: secaoFiltrada, cursorS });

  /*
    O objeto da faixa é montado em partes, e não num literal só.

    `exactOptionalPropertyTypes` do projeto distingue "sem a propriedade" de
    "com a propriedade valendo undefined", e um `badge: undefined` não é um
    `LaneDef` — o que é a regra certa, porque em `Lanes` a ausência do selo e um
    selo vazio desenham coisas diferentes.
  */
  const lanes: LaneDef[] = faixas.map((faixa) => {
    const cor = faixa.fora ? 'var(--color-spec-out)' : COR[faixa.papel];
    const selo = faixa.estimada ? 'inclui relação estimada' : 'relações com fonte';
    const pico = textoDoPico(faixa);

    return {
      name: faixa.name,
      tag:
        faixa.papel === 'malha'
          ? `${faixa.tag} · ação da malha`
          : faixa.papel === 'entrada'
            ? `${faixa.tag} · entrada`
            : faixa.tag,
      values: faixa.valores,
      baseline: faixa.valores.map(() => faixa.base),
      band: faixa.banda,
      value: `${faixa.noCursor.toFixed(faixa.decimals)} ${faixa.unit}`,
      color: cor,
      ...(faixa.papel === 'saída'
        ? { badge: selo, ...(faixa.estimada ? { badgeColor: 'var(--color-alarm-2)' } : {}) }
        : {}),
      ...(faixa.serieB === null ? {} : { b: faixa.serieB }),
      ...(pico === undefined ? {} : { sub: pico }),
      ...(faixa.fora ? { valueColor: 'var(--color-spec-out)' } : {}),
    };
  });

  const secao = SECOES_DO_MAPA.find((item) => item.id === secaoFiltrada);

  return (
    <Panel
      title="Resposta no tempo"
      context={
        faixas.length === 0
          ? undefined
          : `${String(faixas.length)} ${faixas.length === 1 ? 'curva' : 'curvas'} · a vertical é o instante do cursor`
      }
      help="simulacao.curvas"
      aside={
        <div className="flex items-center gap-3">
          {secao ? (
            /*
              O chip do filtro tem ×, e é o único jeito de sair daqui.

              Quem clicou numa seção do mapa e rolou até as curvas não vê mais o
              mapa; sem o × ele teria de rolar de volta e lembrar em qual caixa
              clicou. O chip diz onde está e desfaz no mesmo lugar.
            */
            <Chip
              label={`${secao.label} ×`}
              selected
              onClick={() => {
                onFiltrar(null);
              }}
              title={`Mostrar as curvas de todas as seções (agora só ${secao.label})`}
            />
          ) : null}
          <Legenda />
        </div>
      }
      bodyClassName="min-h-0"
    >
      {lanes.length === 0 ? (
        <p className="py-4 text-[12px] text-fg-3">{vaziaPorque(secaoFiltrada)}</p>
      ) : (
        <Lanes
          lanes={lanes}
          xLabels={marcasDoTempo(horizonS)}
          now={horizonS > 0 ? Math.min(1, cursorS / horizonS) : 0}
          laneHeight={86}
          labelWidth={220}
          valueWidth={130}
          label={`Resposta no tempo de ${String(lanes.length)} ${lanes.length === 1 ? 'variável' : 'variáveis'}`}
        />
      )}
    </Panel>
  );
}

function Legenda() {
  return (
    <ul className="flex flex-wrap items-center gap-2.5 text-[11px] text-fg-3">
      {[
        { cor: 'var(--color-fg-3)', texto: 'sem mexer', tracejada: true },
        { cor: 'var(--color-action)', texto: 'cenário', tracejada: false },
        { cor: 'var(--color-alarm-2)', texto: 'B fixado', tracejada: true },
      ].map((item) => (
        <li key={item.texto} className="flex items-center gap-1">
          <svg aria-hidden="true" width={14} height={6} className="shrink-0">
            <line
              x1={0}
              x2={14}
              y1={3}
              y2={3}
              stroke={item.cor}
              strokeWidth={1.6}
              {...(item.tracejada ? { strokeDasharray: '3 2' } : {})}
            />
          </svg>
          {item.texto}
        </li>
      ))}
      <li className="flex items-center gap-1">
        <i aria-hidden="true" className="h-2 w-3.5 rounded-xs bg-cell" />
        especificação
      </li>
    </ul>
  );
}
