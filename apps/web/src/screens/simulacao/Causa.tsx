import type { LoopsMode, ScenarioMove, ScenarioResult } from '@mp1/shared/simulation/scenario';

import { Panel } from '../../ui/Panel';
import { relogio } from './cenario';
import {
  casasDoGanho,
  causaDoCenario,
  origemDaRelacao,
  type CausaDoCenario,
  type NoDoGrafo,
} from './grafo';

/**
 * Causa e efeito: o caminho que este cenário percorreu, e as relações que ele usou.
 *
 * A Fase 6 mostrava a cadeia de uma variável só, e só depois de alguém clicar
 * numa linha da tabela. O problema não era o desenho: era que a pergunta
 * "por onde isso andou" é a pergunta do cenário inteiro, não de uma variável —
 * mexer na velocidade move oito coisas por cinco caminhos, e ler isso uma
 * variável por vez esconde justamente o que o modelo tem de interessante, que é
 * a coisa do meio por onde dois caminhos passam.
 *
 * ## Dois painéis, como no protótipo
 *
 * "Caminho" e "Relações usadas" lado a lado, e não a tabela empilhada embaixo
 * do desenho. São duas leituras do mesmo cálculo e quem opera usa as duas ao
 * mesmo tempo: o desenho para entender a ordem, a tabela para conferir o
 * número. Empilhadas, conferir um ganho exigiria rolar para longe do caminho
 * que levantou a dúvida.
 *
 * ## O desenho é um grid, e não um SVG
 *
 * Colunas de nós com setas entre elas, em HTML. Um SVG desenharia as setas
 * curvas exatas, e custaria o texto: o nome inteiro de cada variável, que é a
 * regra do layout novo, não cabe num `<text>` sem quebrar à mão. Em HTML o nome
 * quebra sozinho e o `title` carrega o resto.
 *
 * ## A tabela é a prestação de contas
 *
 * "n de 23 relações · m com fonte" não é um enfeite de credibilidade: é o que
 * separa este simulador de uma animação. Cada linha diz o ganho, o tempo morto,
 * a constante de tempo e de onde esse número saiu — e a única relação estimada
 * do recorte aparece marcada, porque quem decide com ela precisa saber.
 */

export interface CausaProps {
  readonly result: ScenarioResult;
  readonly moves: readonly ScenarioMove[];
  readonly mode: LoopsMode;
  readonly horizonS: number;
  readonly className?: string;
}

export function Causa({ result, moves, mode, horizonS, className = '' }: CausaProps) {
  const causa = causaDoCenario(result, moves, mode, horizonS);
  const vazio = causa.relacoes.length === 0;

  /*
    1,2fr e 1fr, como no protótipo, e uma pilha abaixo de 1.280 px.

    O desenho precisa de mais largura que a tabela porque ele tem três colunas
    de nós com o nome inteiro de cada variável; a tabela tem cinco colunas
    estreitas de número e duas de TAG. Lado a lado em 1.280 px, as duas ficariam
    com 600 px e o desenho perderia a terceira coluna.
  */
  return (
    <div
      className={`grid grid-cols-1 items-start gap-3.5 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] ${className}`}
    >
      <Panel
        title="Caminho"
        context={
          vazio
            ? undefined
            : `${String(causa.relacoes.length)} de ${String(causa.total)} relações · modelo FOPDT · malhas em ${mode}`
        }
        help="simulacao.causa"
      >
        {vazio ? (
          <p className="py-4 text-[12px] text-fg-3">
            Nenhuma relação foi percorrida: o cenário não mexe em entrada que o modelo ligue a
            alguma saída.
          </p>
        ) : (
          <>
            <div className="flex flex-col gap-3 lg:flex-row lg:items-stretch">
              {causa.colunas.map((coluna) => (
                <div key={coluna.titulo} className="min-w-0 flex-1">
                  <h3 className="mb-1.5 text-[10px] tracking-[0.05em] text-fg-3 uppercase">
                    {coluna.titulo}
                  </h3>
                  <ul className="flex flex-col gap-1.5">
                    {coluna.nos.map((no) => (
                      <li key={no.tag}>
                        <No no={no} />
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            {causa.lacos.length > 0 ? (
              <ul className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-violet">
                {causa.lacos.map((laco) => (
                  <li key={laco.id}>↺ {laco.texto}</li>
                ))}
              </ul>
            ) : null}

            <Legenda />
          </>
        )}
      </Panel>

      <Panel
        title="Relações usadas"
        context={
          vazio
            ? undefined
            : `${String(causa.relacoes.length)} de ${String(causa.total)} · ${String(causa.comFonte)} com fonte na pesquisa B`
        }
        help="simulacao.relacoes"
      >
        {vazio ? (
          <p className="py-4 text-[12px] text-fg-3">
            Nenhuma relação deste cenário: as 23 do modelo continuam no catálogo, e nenhuma delas
            foi percorrida.
          </p>
        ) : (
          <Tabela causa={causa} />
        )}
      </Panel>
    </div>
  );
}

const BORDA: Record<NoDoGrafo['papel'], string> = {
  entrada: 'border-l-action',
  malha: 'border-l-violet',
  intermediária: 'border-l-line-strong',
  final: 'border-l-fg-3',
};

function No({ no }: { readonly no: NoDoGrafo }) {
  return (
    <div
      className={`rounded-sm border border-l-2 bg-cell px-2 py-1.5 ${BORDA[no.papel]} ${
        no.fora ? 'border-spec-out' : 'border-line'
      }`}
    >
      <span className="block text-[11px] leading-[1.3] text-fg">{no.name}</span>
      <span className="block font-mono text-[10px] text-fg-3">{no.tag}</span>
      {no.detalhe === null ? null : (
        <span className={`block font-mono text-[10px] ${no.fora ? 'text-spec-out' : 'text-fg-2'}`}>
          {no.detalhe}
        </span>
      )}
    </div>
  );
}

/** As quatro cores do desenho, ditas em palavras. */
function Legenda() {
  return (
    <ul className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-2 text-[11px] text-fg-3">
      {[
        { cor: 'border-l-action', texto: 'você mexeu' },
        { cor: 'border-l-violet', texto: 'a malha mexeu' },
        { cor: 'border-l-line-strong', texto: 'variável do meio' },
        { cor: 'border-l-fg-3', texto: 'propriedade final' },
      ].map((item) => (
        <li key={item.texto} className="flex items-center gap-1.5">
          <i aria-hidden="true" className={`h-3 w-0.5 border-l-2 ${item.cor}`} />
          {item.texto}
        </li>
      ))}
    </ul>
  );
}

const GRID =
  'grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_64px_52px_52px_80px] items-baseline gap-x-3';

function Tabela({ causa }: { readonly causa: CausaDoCenario }) {
  return (
    <>
      <div role="table" aria-label="Relações do modelo usadas neste cenário">
        <div role="row" className={`${GRID} border-b border-line pb-1 text-[10px] text-fg-3`}>
          <span role="columnheader">Entrada</span>
          <span role="columnheader">Saída</span>
          <span role="columnheader" className="text-right" title="Ganho de regime permanente">
            ganho K
          </span>
          <span role="columnheader" className="text-right" title="Tempo morto">
            θ
          </span>
          <span role="columnheader" className="text-right" title="Constante de tempo">
            τ
          </span>
          <span role="columnheader">origem</span>
        </div>
        {causa.relacoes.map((relacao) => {
          const estimada = relacao.source !== 'B';
          return (
            <div
              role="row"
              key={`${relacao.input}-${relacao.output}`}
              className={`${GRID} border-b border-line py-1 font-mono text-[11px] text-fg-2`}
            >
              <span role="cell" className="truncate">
                {relacao.input}
              </span>
              <span role="cell" className="truncate">
                {relacao.output}
              </span>
              <span role="cell" className="text-right text-fg">
                {relacao.kp.toFixed(casasDoGanho(relacao.kp))}
              </span>
              <span role="cell" className="text-right">
                {relogio(relacao.deadTimeS)}
              </span>
              <span role="cell" className="text-right">
                {relogio(relacao.tauS)}
              </span>
              <span role="cell" className={estimada ? 'text-alarm-2' : 'text-fg-3'}>
                {origemDaRelacao(relacao)}
              </span>
            </div>
          );
        })}
      </div>
      <p className="mt-1.5 text-[11px] leading-[1.4] text-fg-3">
        {causa.temEstimada
          ? 'As relações marcadas como estimadas não vêm da pesquisa B: são ajustes de ordem de grandeza, e o que sai delas é indicação, não previsão.'
          : 'Todas as relações deste cenário têm fonte na pesquisa B.'}
      </p>
    </>
  );
}
