import { useMemo, useState } from 'react';
import type { WhatIfChange } from '@mp1/shared/simulation';

import { PageHeader } from '../ui/PageHeader';
import { PageSection } from '../ui/SectionTitle';
import { useCenario, type SecaoId } from './simulacao/cenario';
import { Curvas } from './simulacao/Curvas';
import { Efeitos } from './simulacao/Efeitos';
import { Enroladeira } from './simulacao/Enroladeira';
// a frase do cenário é do mapa, e só dele: ver o comentário em `frase`, abaixo
import { Mudancas } from './simulacao/Mudancas';
import { Playback } from './simulacao/Playback';
import { Propagacao } from './simulacao/Propagacao';
import { variaveisDoCenario } from './simulacao/variaveis';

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
  const [selected, setSelected] = useState<string | null>(null);

  const { result, moves, mode, horizonS, cursorS } = cenario;

  /*
    As seções de baixo leem o mesmo resultado, traduzido.

    Elas foram escritas na Fase 4 contra a forma que a API devolvia, e a Fase 7
    vai refazê-las como `Lanes`. Até lá, traduzir é melhor que manter a chamada
    da API viva ao lado do motor: duas fontes para a mesma previsão acabariam
    discordando na tela, e a que está errada seria a que ninguém olha.
  */
  const variaveis = useMemo(
    () => variaveisDoCenario(result, moves, mode, secaoFiltrada),
    [result, moves, mode, secaoFiltrada],
  );

  return (
    <>
      <PageHeader
        title="Simulador de processo"
        context={
          <>
            Mude uma ou várias variáveis e veja o efeito andar pela máquina ·{' '}
            <b className="font-mono font-semibold text-fg">{moves.length}</b>{' '}
            {moves.length === 1 ? 'mudança' : 'mudanças'} · malhas em {mode}
          </>
        }
        index={[
          { id: 's-tempo', label: 'Resposta' },
          { id: 's-efeitos', label: 'Efeitos' },
        ]}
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
          onMoves={cenario.setMoves}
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
        <Curvas
          principal={variaveis}
          comparado={null}
          modo={mode === 'automático' ? 'auto' : 'manual'}
          stepS={5}
          horizonS={horizonS}
          /*
            A frase do mapa não se repete aqui.

            Ela é longa e já está no alto da tela; repeti-la seria pedir que
            alguém a lesse duas vezes para descobrir que é a mesma. O que esta
            seção precisa dizer é outra coisa: quantas curvas ela está
            mostrando e de que recorte, que é o que muda quando se clica numa
            seção do mapa.
          */
          frase={
            secaoFiltrada === null
              ? `${String(variaveis.length)} ${variaveis.length === 1 ? 'variável alcançada' : 'variáveis alcançadas'} no horizonte de ${String(Math.round(horizonS / 60))} min · clique numa seção do mapa para filtrar.`
              : `${String(variaveis.length)} ${variaveis.length === 1 ? 'variável' : 'variáveis'} em ${secaoFiltrada} · clique na seção de novo para ver todas.`
          }
          comparar={false}
          onComparar={() => {
            // a comparação de modos volta na Fase 7, junto com o "Fixar como B"
          }}
          podeComparar={false}
          selected={selected}
          onSelect={setSelected}
          atualizando={false}
          erro={null}
        />
      </PageSection>

      <PageSection id="s-efeitos">
        <Efeitos variables={variaveis} selected={selected} onSelect={setSelected} />
      </PageSection>

      {/*
        "Levar ao Processo" continua sendo a única saída para a máquina.

        Ela não escreve: leva a proposta para o painel de setpoint, onde o
        motivo é obrigatório e a escrita entra no registro auditado. A primeira
        mudança do cenário é a que vai, porque é a que a frase do mapa conta.
      */}
      {moves.length > 0 ? (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => {
              const primeira = moves[0];
              if (primeira) onApply({ tag: primeira.tag, value: primeira.to });
            }}
            className="rounded-md border border-action px-3 py-1.5 text-sm text-action hover:bg-action/10"
          >
            Levar ao Processo
          </button>
        </div>
      ) : null}
    </>
  );
}
