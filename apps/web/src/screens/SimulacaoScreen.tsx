import { useState } from 'react';
import type { WhatIfChange } from '@mp1/shared/simulation';

import { PageHeader } from '../ui/PageHeader';
import { PageSection } from '../ui/SectionTitle';
import { Causa } from './simulacao/Causa';
import { useCenario, type ScenarioMove, type SecaoId } from './simulacao/cenario';
import { Cenarios } from './simulacao/Cenarios';
import { Enroladeira } from './simulacao/Enroladeira';
// a frase do cenário é do mapa, e só dele: ver o comentário em `frase`, abaixo
import { Mudancas } from './simulacao/Mudancas';
import { Objetivo } from './simulacao/Objetivo';
import { Playback } from './simulacao/Playback';
import { Propagacao } from './simulacao/Propagacao';
import { Resposta } from './simulacao/Resposta';
import { causaDoCenario } from './simulacao/grafo';
import type { CenarioPronto } from './simulacao/prontos';

/**
 * Simulador de processo — mude uma variável e veja o efeito andar pela máquina.
 *
 * ## O que mudou na Fase 6, e por quê
 *
 * A tela pedia a previsão à API e esperava a resposta. A Fase 5 pôs o motor no
 * navegador, e isso não é uma troca de encanamento: é o que torna esta tela
 * possível. Com a conta aqui dentro, o cenário inteiro — 721 instantes de cada
 * série — existe antes de a barra de reprodução andar o primeiro quadro, e o
 * cursor do tempo passa a ser uma leitura de índice em vez de uma ida à rede.
 *
 * Sem isso não haveria barra de reprodução, nem frente de propagação, nem
 * números que acompanham o cursor: haveria uma fila de pedidos.
 *
 * ## O que mudou na Fase 7
 *
 * As duas seções de baixo eram um gráfico próprio e uma tabela, ambos escritos
 * contra a forma que a API devolvia e mantidos vivos por um tradutor. Saíram.
 * No lugar entraram quatro seções, e a ordem delas é uma ordem de perguntas:
 * **o que aconteceu no tempo** (a pilha de faixas), **por onde isso andou** (o
 * grafo e as relações usadas), **onde eu mexo para chegar ali** (o modo
 * objetivo, que é o motor ao contrário) e **o que vale perguntar** (os oito
 * cenários prontos, que são a tela se explicando).
 *
 * Os cenários prontos ficam por último de propósito, mesmo sendo a porta de
 * entrada: no alto, eles empurrariam o cenário carregado — que é o assunto da
 * tela — abaixo da dobra toda vez que alguém abrisse a página.
 *
 * ## As três colunas
 *
 * Elas respondem a três perguntas, nesta ordem: **o que eu mexi** (esquerda),
 * **por onde isso anda e quando chega** (centro) e **o que isso faz com o
 * papel** (direita). A do meio é a maior porque é a única que não cabe em
 * números, e a da direita é a que paga a conta.
 *
 * ## A rolagem
 *
 * O protótipo rola dentro do painel das mudanças. Aqui não: a regra do layout
 * novo é que só a página rola, e o e2e falha se um elemento dentro de `.page`
 * tiver rolagem própria. Então a coluna cresce com o conteúdo e a página rola,
 * o que também resolve 1.280×720, onde uma altura fixa de `100vh` menos os
 * cabeçalhos não deixaria altura para caixa nenhuma.
 *
 * ## O que ela não faz
 *
 * Não escreve. O rodapé da coluna da esquerda diz isso o tempo todo, e não num
 * aviso que se fecha: é a pergunta que alguém de operação faz ao ver uma tela
 * que mexe em setpoint.
 */

export interface SimulacaoScreenProps {
  /** A malha que a tela abre, quando se chega por "Simular esta malha". */
  readonly loop?: string | null;
  /** Leva a proposta para o painel de setpoint, em Processo. */
  readonly onApply: (change: WhatIfChange) => void;
}

export function SimulacaoScreen({ loop = null, onApply }: SimulacaoScreenProps) {
  const cenario = useCenario(loop);
  const [secaoFiltrada, setSecaoFiltrada] = useState<SecaoId | null>(null);
  /** Qual cartão pronto está carregado, para ele ficar aceso. */
  const [pronto, setPronto] = useState<string | null>(null);

  const { result, moves, mode, horizonS, cursorS, b } = cenario;

  const causa = causaDoCenario(result, moves, mode, horizonS);

  /*
    Carregar um cenário é uma coisa só: mudanças, cursor em zero e play.

    Separar em três botões transformaria "ver o cenário 2" em três cliques, e o
    primeiro deles — carregar sem reproduzir — mostra um mapa apagado, que é a
    tela parecendo quebrada justamente para quem está aprendendo a usá-la.
  */
  const carregar = (escolhido: CenarioPronto) => {
    setPronto(escolhido.id);
    cenario.setMoves(escolhido.moves);
    cenario.setCursorS(0);
    if (!cenario.playing) cenario.toggle();
  };

  return (
    <>
      <PageHeader
        title="Simulador de processo"
        context={
          <>
            Mude uma ou várias variáveis e veja o efeito andar pela máquina ·{' '}
            <b className="font-mono font-semibold text-fg">{moves.length}</b>{' '}
            {moves.length === 1 ? 'mudança' : 'mudanças'} · modelo FOPDT com{' '}
            <b className="font-mono font-semibold text-fg">{causa.total}</b> relações,{' '}
            <b className="font-mono font-semibold text-fg">{causa.comFonte}</b> usadas com fonte ·
            malhas em {mode}
          </>
        }
        index={[
          { id: 's-tempo', label: 'Resposta' },
          { id: 's-causa', label: 'Causa e efeito' },
          { id: 's-objetivo', label: 'Objetivo' },
          { id: 's-cenarios', label: 'Cenários' },
        ]}
        actions={
          <>
            {/*
              "Fixar como B" é um comando sobre o cenário, e fica onde eles ficam.

              Ele congela o resultado inteiro — as 28 séries —, não a pilha de
              faixas; e o que ele produz aparece em dois lugares (a curva âmbar
              e a comparação). No cabeçalho, ao lado de "Levar ao Processo", ele
              fica junto do outro comando que age sobre o cenário todo, que é
              como o protótipo o põe.

              O nome muda porque ele é um interruptor: um botão que diga sempre
              "Fixar como B" com um B já fixado mente sobre o estado da tela.
            */}
            <button
              type="button"
              onClick={cenario.alternarB}
              aria-pressed={b !== null}
              title={
                b === null
                  ? 'Congela o cenário de agora para comparar com o próximo'
                  : 'Apaga o cenário fixado'
              }
              className={`rounded-md border px-3 py-1.5 text-sm whitespace-nowrap ${
                b === null
                  ? 'border-line-strong text-fg-2 hover:bg-hover'
                  : 'border-alarm-2 text-alarm-2 hover:bg-alarm-2/10'
              }`}
            >
              {b === null ? 'Fixar como B' : 'Limpar B'}
            </button>

            {/*
              "Levar ao Processo" continua sendo a única saída para a máquina.

              Ela não escreve: leva a proposta para o painel de setpoint, onde o
              motivo é obrigatório e a escrita entra no registro auditado. A
              primeira mudança do cenário é a que vai, porque é a que a frase do
              mapa conta.
            */}
            <button
              type="button"
              disabled={moves.length === 0}
              onClick={() => {
                const primeira = moves[0];
                if (primeira) onApply({ tag: primeira.tag, value: primeira.to });
              }}
              title={
                moves.length === 0
                  ? 'O cenário está vazio: não há proposta para levar'
                  : 'Leva a primeira mudança do cenário para o painel de setpoint, em Processo'
              }
              className="rounded-md border border-action px-3 py-1.5 text-sm whitespace-nowrap text-action hover:bg-action/10 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Levar ao Processo
            </button>
          </>
        }
      />

      <Playback
        cursorS={cursorS}
        horizonS={horizonS}
        playing={cenario.playing}
        speed={cenario.speed}
        mode={mode}
        onCursor={cenario.setCursorS}
        onToggle={cenario.toggle}
        onSpeed={cenario.setSpeed}
        onMode={cenario.setMode}
        onHorizon={cenario.setHorizonS}
      />

      {/*
        Três colunas no amplo, uma pilha no estreito.

        A do meio leva `minmax(0,1fr)` porque é ela que tem de ceder: as laterais
        têm largura própria — a esquerda cabe um cartão de mudança e a direita
        cabe uma barra de especificação com os dois limites legíveis — e abaixo
        de 1.280 px as três lado a lado espremeriam as barras a ponto de a régua
        deixar de ser régua.
      */}
      <div className="grid min-h-[600px] grid-cols-1 items-start gap-3.5 xl:grid-cols-[340px_minmax(0,1fr)_380px]">
        <Mudancas
          moves={moves}
          mode={mode}
          result={result}
          cursorS={cursorS}
          onMoves={(next: readonly ScenarioMove[]) => {
            // mexer à mão tira o cartão aceso: o cenário já não é o pronto
            setPronto(null);
            cenario.setMoves(next);
          }}
        />

        <Propagacao
          result={result}
          moves={moves}
          cursorS={cursorS}
          horizonS={horizonS}
          secaoFiltrada={secaoFiltrada}
          onFiltrar={setSecaoFiltrada}
        />

        <Enroladeira result={result} cursorS={cursorS} />
      </div>

      <PageSection id="s-tempo">
        <Resposta
          result={result}
          b={b}
          moves={moves}
          mode={mode}
          cursorS={cursorS}
          horizonS={horizonS}
          secaoFiltrada={secaoFiltrada}
          onFiltrar={setSecaoFiltrada}
        />
      </PageSection>

      <PageSection id="s-causa">
        <Causa result={result} moves={moves} mode={mode} horizonS={horizonS} />
      </PageSection>

      <PageSection id="s-objetivo">
        <Objetivo
          mode={mode}
          onSimular={(next: readonly ScenarioMove[]) => {
            setPronto(null);
            cenario.setMoves(next);
            cenario.setCursorS(0);
          }}
        />
      </PageSection>

      <PageSection id="s-cenarios">
        <Cenarios ativo={pronto} onCarregar={carregar} />
      </PageSection>
    </>
  );
}
