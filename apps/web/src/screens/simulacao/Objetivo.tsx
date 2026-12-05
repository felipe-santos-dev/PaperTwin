import { useMemo, useState } from 'react';
import type { LoopsMode, ScenarioMove, ScenarioOutput } from '@mp1/shared/simulation/scenario';

import { Chip } from '../../ui/Chip';
import { signedNum } from '../../ui/format';
import { Panel } from '../../ui/Panel';
import { relogio } from './cenario';
import { opcoesDoObjetivo, propriedadesDoObjetivo, type OpcaoDoObjetivo } from './alvos';

/**
 * Modo objetivo: a pergunta ao contrário.
 *
 * O resto da tela responde "se eu mexer aqui, o que acontece". Esta seção
 * responde "quero chegar ali, onde mexo" — que é a pergunta que alguém de
 * operação faz de verdade, porque o alvo dele vem da ordem de produção e não da
 * curiosidade.
 *
 * ## Por que o alvo é um controle deslizante, e não um campo de digitar
 *
 * É o protótipo, e o motivo é bom: a faixa do controle já diz onde ficam a
 * especificação e o absurdo. Num campo numérico, "4,60" e "46" são dois toques
 * de distância, e o segundo devolve uma lista inteira de opções inviáveis sem
 * que nada na tela tenha avisado que o pedido era impossível. No controle, o
 * pedido impossível fica visivelmente na ponta.
 *
 * A faixa é a especificação mais 30 % de folga de cada lado, como no protótipo:
 * sem folga nenhuma não daria para pedir o que já está fora, que é metade das
 * perguntas reais ("estou em 5,1 %, quero voltar para 4,8").
 *
 * ## Ela promete menos do que o motor
 *
 * A conta é de regime permanente (Δu = Δy / K), e o painel diz isso. O tempo
 * mostrado é θ + τ, quando 63 % do efeito chegou — não quando acaba. Quem quer
 * a trajetória clica em "Simular", e aí o motor de verdade responde na pilha de
 * curvas, com o mesmo cenário que esta lista propôs.
 *
 * ## A ordem das opções é um julgamento, e ele está escrito
 *
 * `alvos.ts` ordena por viabilidade, depois por briga com a malha, depois por
 * efeitos colaterais fora de especificação e só então por tempo. Em automático,
 * mexer no setpoint vem primeiro — e é a única opção da lista que não é uma
 * conta de ganho, porque ali quem procura a entrada é o controle.
 */

export interface ObjetivoProps {
  readonly mode: LoopsMode;
  readonly onSimular: (moves: readonly ScenarioMove[]) => void;
  readonly className?: string;
}

/** A folga de cada lado da especificação na faixa do controle. */
const FOLGA = 0.3;

export function Objetivo({ mode, onSimular, className = '' }: ObjetivoProps) {
  const propriedades = propriedadesDoObjetivo();
  const primeira = propriedades[0];
  const [alvoTag, setAlvoTag] = useState(primeira?.tag ?? '');
  const alvo = propriedades.find((item) => item.tag === alvoTag) ?? primeira ?? null;
  const [valor, setValor] = useState(() => (primeira ? alvoInicial(primeira) : 0));

  const opcoes = useMemo(() => opcoesDoObjetivo(alvoTag, valor, mode), [alvoTag, valor, mode]);

  if (!alvo) return null;

  const faixa = alvo.hi - alvo.lo;
  const min = Number((alvo.lo - faixa * FOLGA).toFixed(alvo.decimals));
  const max = Number((alvo.hi + faixa * FOLGA).toFixed(alvo.decimals));
  const passo = Number((faixa / 100).toFixed(alvo.decimals + 2));
  const dy = valor - alvo.base;
  const parado = Math.abs(dy) < 10 ** -alvo.decimals / 2;

  return (
    <div
      className={`grid grid-cols-1 items-start gap-3.5 xl:grid-cols-[380px_minmax(0,1fr)] ${className}`}
    >
      <Panel title="Quero mudar" help="simulacao.objetivo">
        <ul className="flex flex-wrap gap-1.5">
          {propriedades.map((item) => (
            <li key={item.tag}>
              <Chip
                label={item.name}
                selected={item.tag === alvoTag}
                title={`${item.name} · ${item.tag} · especificação ${item.lo.toFixed(item.decimals)} a ${item.hi.toFixed(item.decimals)} ${item.unit}`}
                onClick={() => {
                  setAlvoTag(item.tag);
                  setValor(alvoInicial(item));
                }}
              />
            </li>
          ))}
        </ul>

        <h3 className="mt-4 mb-1.5 text-[10px] tracking-[0.05em] text-fg-3 uppercase">Para</h3>
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-[11px] text-fg-3">
            hoje <span className="font-mono text-fg-2">{alvo.base.toFixed(alvo.decimals)}</span>{' '}
            {alvo.unit}
          </span>
          <b className="font-mono text-[22px] leading-none font-semibold text-fg">
            {valor.toFixed(alvo.decimals)}{' '}
            <span className="text-[12px] font-normal text-fg-3">{alvo.unit}</span>
          </b>
        </div>

        <input
          type="range"
          value={valor}
          min={min}
          max={max}
          step={passo}
          aria-label={`Valor de objetivo para ${alvo.name}`}
          aria-valuetext={`${valor.toFixed(alvo.decimals)} ${alvo.unit}`}
          onChange={(event) => {
            setValor(Number(Number(event.target.value).toFixed(alvo.decimals)));
          }}
          className="mt-2 w-full accent-action"
        />
        <div className="flex items-baseline justify-between font-mono text-[10px] text-fg-3">
          <span>{min.toFixed(alvo.decimals)}</span>
          <span>
            espec. {alvo.lo.toFixed(alvo.decimals)}–{alvo.hi.toFixed(alvo.decimals)}
          </span>
          <span>{max.toFixed(alvo.decimals)}</span>
        </div>

        <p className="mt-4 text-[12px] leading-[1.45] text-fg-3">
          Cálculo em regime permanente a partir do ganho de cada relação: Δu = Δy ÷ K. O tempo é até
          63 % do efeito (θ + τ), e não até ele acabar. Quem quer a curva clica em "Simular".
        </p>
      </Panel>

      <Panel
        title="Opções"
        context={
          parado
            ? undefined
            : `para ${signedNum(dy, alvo.decimals)} ${alvo.unit} em ${alvo.name.toLowerCase()}`
        }
        help="simulacao.objetivo-opcoes"
      >
        {parado ? (
          <p className="py-4 text-[12px] text-fg-3">
            Mova o controle para escolher um alvo: esse é o ponto de operação do catálogo.
          </p>
        ) : opcoes.length === 0 ? (
          <p className="py-4 text-[12px] text-fg-3">
            Nenhuma variável do modelo mexe nisso: no recorte do cenário, {alvo.name.toLowerCase()}{' '}
            não tem relação de entrada.
          </p>
        ) : (
          <ol className="flex flex-col">
            {opcoes.map((opcao, indice) => (
              <li key={`${opcao.tag}-${String(opcao.ehSetpoint)}`}>
                <Opcao
                  opcao={opcao}
                  posicao={indice + 1}
                  melhor={indice === 0 && opcao.viavel}
                  onSimular={() => {
                    onSimular([{ tag: opcao.tag, to: opcao.para, atS: 0 }]);
                  }}
                />
              </li>
            ))}
          </ol>
        )}
      </Panel>
    </div>
  );
}

/**
 * O alvo de abertura: meio caminho da base até a borda da especificação.
 *
 * Abrir na base devolveria lista vazia, e uma seção que abre vazia parece
 * quebrada. Para baixo, e não para cima, porque nas propriedades com malha é o
 * lado que pede o setpoint — o cenário de troca de grade sobe, o de economia
 * desce, e o que ensina mais é o segundo.
 */
function alvoInicial(alvo: ScenarioOutput): number {
  return Number((alvo.base - (alvo.base - alvo.lo) / 2).toFixed(alvo.decimals));
}

function Opcao({
  opcao,
  posicao,
  melhor,
  onSimular,
}: {
  readonly opcao: OpcaoDoObjetivo;
  readonly posicao: number;
  readonly melhor: boolean;
  readonly onSimular: () => void;
}) {
  const delta = opcao.para - opcao.de;

  return (
    <div
      className={`grid grid-cols-[24px_minmax(0,1fr)_auto] items-center gap-3 border-b border-line py-2 ${
        opcao.viavel ? '' : 'opacity-60'
      }`}
    >
      <span
        aria-hidden="true"
        className={`grid h-6 w-6 place-items-center rounded-full border font-mono text-[11px] ${
          melhor ? 'border-action text-action' : 'border-line-strong text-fg-3'
        }`}
      >
        {posicao}
      </span>

      <div className="min-w-0">
        <div>
          <b className="text-[12px] font-semibold text-fg">{opcao.name}</b>{' '}
          <span className="font-mono text-[10px] text-fg-3">{opcao.tag}</span>
          {opcao.ehSetpoint ? (
            <span className="ml-1.5 text-[10px] text-violet">setpoint</span>
          ) : null}
        </div>

        <div className="mt-0.5 text-[11px] text-fg-3">
          <span className="font-mono">
            {opcao.de.toFixed(opcao.decimals)} →{' '}
            <b className="font-semibold text-fg">{opcao.para.toFixed(opcao.decimals)}</b>{' '}
            {opcao.unit}
          </span>{' '}
          <span className={`font-mono ${delta > 0 ? 'text-action' : 'text-alarm-2'}`}>
            ({signedNum(delta, opcao.decimals)})
          </span>{' '}
          · efeito em ~<span className="font-mono">{relogio(opcao.tempoS)}</span>
          {opcao.viavel ? null : (
            <>
              {' · '}
              <span className="text-alarm-1">
                fora da faixa ({opcao.min.toFixed(opcao.decimals)}–
                {opcao.max.toFixed(opcao.decimals)})
              </span>
            </>
          )}
        </div>

        <div className="mt-0.5 text-[11px] leading-[1.4] text-fg-3">
          {opcao.colaterais.length === 0 ? (
            'sem efeito colateral no modelo'
          ) : (
            <>
              efeitos colaterais:{' '}
              {opcao.colaterais.map((efeito, indice) => (
                <span key={efeito.tag}>
                  {indice > 0 ? ' · ' : ''}
                  <span className={efeito.fora ? 'text-spec-out' : ''} title={efeito.tag}>
                    {efeito.name.toLowerCase()} {signedNum(efeito.delta, efeito.decimals)}{' '}
                    {efeito.unit}
                    {efeito.fora ? ' (sai da espec.)' : ''}
                  </span>
                </span>
              ))}
            </>
          )}
          {/*
            O aviso do setpoint não é um aviso: é o motivo de ele estar em primeiro.

            "a malha AIC-902 move FIC-105 sozinha para chegar lá" explica como a
            melhor opção funciona. Em âmbar, ao lado de "em automático a malha
            desfaz esse efeito", a tela daria o mesmo peso a uma recomendação e a
            uma contraindicação — e quem lê em diagonal veria três opções com
            três alertas e desistiria das três.
          */}
          {opcao.aviso === null ? null : (
            <span className={opcao.ehSetpoint ? '' : 'text-alarm-2'}> · {opcao.aviso}</span>
          )}
        </div>
      </div>

      {/*
        O botão da opção inviável sai, e não fica desabilitado-sem-motivo.

        Ele é desabilitado com o `title` dizendo por quê: a faixa do controle
        está escrita duas linhas acima, e um botão morto sem explicação faz
        parecer que a tela travou.
      */}
      {/*
        O rótulo é "Simular", como no protótipo; o nome acessível diz o quê.

        Oito opções com o nome acessível "Simular" seriam oito botões idênticos
        para quem navega por nome — e um deles é a diferença entre mexer no
        setpoint e mexer na válvula. O `aria-label` carrega a opção; o texto na
        tela fica curto, porque ali a linha acima já diz qual é.
      */}
      <button
        type="button"
        onClick={onSimular}
        disabled={!opcao.viavel}
        aria-label={`Simular ${opcao.name} em ${opcao.para.toFixed(opcao.decimals)} ${opcao.unit}`}
        title={
          opcao.viavel
            ? 'Carrega esta mudança no cenário e deixa o motor responder'
            : `Fora da faixa do controle (${opcao.min.toFixed(opcao.decimals)} a ${opcao.max.toFixed(opcao.decimals)} ${opcao.unit})`
        }
        className={`rounded-sm border px-2 py-0.5 text-[11px] whitespace-nowrap ${
          melhor
            ? 'border-action text-action hover:bg-action/10'
            : 'border-line-strong text-fg-2 enabled:hover:bg-hover'
        } disabled:cursor-not-allowed disabled:opacity-50`}
      >
        Simular
      </button>
    </div>
  );
}
