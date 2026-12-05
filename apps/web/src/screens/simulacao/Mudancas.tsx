import { useMemo, useState } from 'react';
import {
  SCHEDULE_AT_S,
  scenarioInput,
  SCENARIO_INPUTS,
  SCENARIO_LOOPS,
  type LoopsMode,
  type ScenarioInput,
  type ScenarioMove,
  type ScenarioResult,
} from '@mp1/shared/simulation/scenario';

import { signedNum } from '../../ui/format';
import { Panel } from '../../ui/Panel';
import { noCursor, relogio } from './cenario';

/**
 * As mudanças do cenário: o que a pessoa mexeu, e quando.
 *
 * Um cartão por mudança, e a cor diz o tipo porque o tipo muda o que a mudança
 * significa. Um **setpoint** em violeta é uma ordem ao controle; um
 * **atuador** em azul é a mão na válvula, por cima do controle; uma
 * **perturbação** em âmbar é o que entra no processo sem ninguém mandar. As
 * três produzem curvas parecidas e querem dizer coisas diferentes, e o cenário
 * mente se as mostrar iguais.
 *
 * ## A escolha do que não se pode escolher
 *
 * Em automático, a MV de uma malha não é da pessoa: ela é a saída do controle.
 * Deixar escolhê-la produziria um cenário que o motor não pode honrar — a
 * malha escreveria por cima no primeiro passo —, então o seletor a desabilita
 * **dizendo o motivo**, em vez de escondê-la. Esconder faria parecer que a
 * variável não existe; dizer o motivo ensina como o simulador funciona, e
 * aponta a saída (trocar as malhas para manual).
 *
 * ## O rodapé
 *
 * "nada é escrito na máquina" fica à vista o tempo todo, e não num aviso que
 * se fecha. É a pergunta que alguém de operação faz ao ver uma tela que mexe
 * em setpoint, e a resposta tem de estar onde a pergunta nasce.
 */

const CORES: Record<ScenarioInput['kind'], { texto: string; borda: string; rotulo: string }> = {
  sp: { texto: 'text-violet', borda: 'border-l-violet', rotulo: 'setpoint' },
  mv: { texto: 'text-action', borda: 'border-l-action', rotulo: 'atuador' },
  dist: { texto: 'text-amber', borda: 'border-l-amber', rotulo: 'perturbação' },
};

const GRUPOS = [
  { kind: 'sp' as const, titulo: 'Setpoints', nota: 'o que o controle persegue' },
  { kind: 'mv' as const, titulo: 'Malhas e atuadores', nota: 'a mão na válvula' },
  { kind: 'dist' as const, titulo: 'Perturbações', nota: 'entra no processo, ninguém controla' },
];

export interface MudancasProps {
  readonly moves: readonly ScenarioMove[];
  readonly mode: LoopsMode;
  readonly result: ScenarioResult;
  readonly cursorS: number;
  readonly onMoves: (next: readonly ScenarioMove[]) => void;
}

export function Mudancas({ moves, mode, result, cursorS, onMoves }: MudancasProps) {
  const [abrindo, setAbrindo] = useState(false);

  const escolhidas = useMemo(() => new Set(moves.map((move) => move.tag)), [moves]);

  /** Em automático a malha manda na MV, e a pessoa não. */
  const travadas = useMemo(() => {
    if (mode === 'manual') return new Map<string, string>();
    return new Map(
      SCENARIO_LOOPS.map((loop) => [
        loop.mv,
        `a malha ${loop.name} escreve nesta saída enquanto estiver em automático`,
      ]),
    );
  }, [mode]);

  /** As MVs que a malha move sozinha, para o cartão tracejado da ação de controle. */
  const acoes = useMemo(() => {
    if (mode === 'manual') return [];
    return SCENARIO_LOOPS.flatMap((loop) => {
      if (escolhidas.has(loop.mv)) return [];
      const entrada = scenarioInput(loop.mv);
      const serie = result.inputs[loop.mv];
      if (!entrada || !serie) return [];
      const delta = noCursor(serie, cursorS) - entrada.base;
      if (Math.abs(delta) < 10 ** -entrada.decimals / 2) return [];
      return [{ loop, entrada, serie, delta }];
    });
  }, [mode, result, cursorS, escolhidas]);

  return (
    <Panel
      title="Mudanças do cenário"
      /*
        Sem contagem aqui.

        O cabeçalho da tela já diz "1 mudança", e repetir a contagem num
        painel de 340 px custava o lugar do "+ Adicionar": o título cortava em
        "1 mud…" e o botão quebrava em duas linhas. Entre a contagem e o botão,
        o botão — a contagem está duas linhas acima e os cartões estão logo
        abaixo, contáveis a olho.
      */
      help="simulacao.mudancas"
      aside={
        <button
          type="button"
          onClick={() => {
            setAbrindo((atual) => !atual);
          }}
          aria-expanded={abrindo}
          /*
            `shrink-0 whitespace-nowrap`: este aside não cede, e tem de dizê-lo.

            A coluna tem 280 px a 1.280, e o cabeçalho do painel reparte-a
            entre o título, este botão e o "?". O `Panel` põe `min-w-0` em todo
            filho do aside, para que uma legenda comprida encolha em vez de
            estourar; um **botão** não é legenda — encolhido, ou ele quebra o
            rótulo em duas linhas por cima do "?", ou corta "+ Adicionar" em
            silêncio aos 58 px. Ele pede 66 px e são 66 px que ele precisa.

            Com os três sem ceder, o cabeçalho cabe: medido pelo teste de
            larguras, nas quatro (1.280, 1.366, 1.440 e 1.920), sem corte nem
            sobreposição. Se um dia um título mais longo entrar aqui, é o
            teste que avisa — e aí a saída é encurtar o título, porque meio
            botão não se clica e meio título ainda se lê.
          */
          className="shrink-0 rounded border border-line2 px-1.5 py-0.5 text-[11px] whitespace-nowrap text-fg-2 hover:border-action hover:text-fg"
        >
          + Adicionar
        </button>
      }
      bodyClassName="flex min-h-0 flex-col gap-2.5"
    >
      {abrindo ? (
        <Seletor
          escolhidas={escolhidas}
          travadas={travadas}
          onEscolher={(tag) => {
            const entrada = scenarioInput(tag);
            if (!entrada) return;
            onMoves([...moves, { tag, to: entrada.base, atS: 0 }]);
            setAbrindo(false);
          }}
          onFechar={() => {
            setAbrindo(false);
          }}
        />
      ) : null}

      {moves.length === 0 && acoes.length === 0 ? (
        <p className="text-sm text-fg-3">
          Nenhuma mudança no cenário. Use <b className="text-fg-2">+ Adicionar</b> para escolher uma
          variável e ver o efeito andar pela máquina.
        </p>
      ) : null}

      {moves.map((move, index) => {
        const entrada = scenarioInput(move.tag);
        if (!entrada) return null;
        return (
          <Cartao
            key={move.tag}
            entrada={entrada}
            move={move}
            onChange={(novo) => {
              onMoves(moves.map((item, i) => (i === index ? novo : item)));
            }}
            onRemove={() => {
              onMoves(moves.filter((_, i) => i !== index));
            }}
          />
        );
      })}

      {acoes.map(({ loop, entrada, serie, delta }) => (
        <AcaoDaMalha
          key={loop.id}
          nome={loop.name}
          entrada={entrada}
          serie={serie}
          delta={delta}
          cursorS={cursorS}
        />
      ))}

      <div className="mt-auto flex items-center justify-between border-t border-line pt-2 text-xs text-fg-3">
        <span>nada é escrito na máquina</span>
        {moves.length > 0 ? (
          <button
            type="button"
            onClick={() => {
              onMoves([]);
            }}
            className="text-action hover:underline"
          >
            limpar
          </button>
        ) : null}
      </div>
    </Panel>
  );
}

function Cartao({
  entrada,
  move,
  onChange,
  onRemove,
}: {
  readonly entrada: ScenarioInput;
  readonly move: ScenarioMove;
  readonly onChange: (next: ScenarioMove) => void;
  readonly onRemove: () => void;
}) {
  const cor = CORES[entrada.kind];
  const delta = move.to - entrada.base;

  return (
    <div className={`rounded-md border border-line2 border-l-2 bg-panel2 p-2.5 ${cor.borda}`}>
      <div className="flex items-center gap-1.5">
        <span className="font-mono text-[11px] text-fg-3">{entrada.tag}</span>
        <span className={`text-[10px] uppercase ${cor.texto}`}>{cor.rotulo}</span>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Tirar ${entrada.tag} do cenário`}
          className="ml-auto px-0.5 text-sm leading-none text-fg-3 hover:text-spec-out"
        >
          ×
        </button>
      </div>

      {/* nome inteiro, sempre: é por ele que alguém reconhece a variável */}
      <p className="my-1 text-sm font-medium">{entrada.name}</p>

      <div className="flex items-baseline justify-between">
        <span className="font-mono text-[11px] text-fg-3">
          {entrada.base.toFixed(entrada.decimals)} →
        </span>
        <b className="font-mono text-lg">
          {move.to.toFixed(entrada.decimals)}
          <small className="ml-1 text-[11px] font-normal text-fg-3">{entrada.unit}</small>
        </b>
      </div>

      {/*
        O controle recalcula ao vivo e não perde o foco.

        É um `input` controlado comum, e é isso que o faz funcionar: o motor
        roda no navegador em menos de um quadro, então cada passo do controle
        já traz o cenário inteiro recalculado sem desmontar nada. Quem arrasta
        com o teclado continua com o foco no mesmo controle do começo ao fim.
      */}
      <input
        type="range"
        aria-label={`Valor de ${entrada.name}`}
        aria-valuetext={`${move.to.toFixed(entrada.decimals)} ${entrada.unit}`}
        min={entrada.min}
        max={entrada.max}
        step={entrada.step}
        value={move.to}
        onChange={(event) => {
          onChange({ ...move, to: Number(event.target.value) });
        }}
        className="my-1.5 w-full accent-action"
      />

      {/*
        O Δ e os cinco instantes em linhas separadas, e não na mesma.

        Na mesma linha eles não cabiam: cinco botões de "00:00" ocupam uns
        230 px e o cartão tem 300 px de dentro, então o Δ empurrava a fila e o
        último botão — "10:00", justamente o de maior atraso — saía pela borda
        direita do cartão. Cortado, ele parecia um botão pela metade em vez de
        um valor escolhível, e nas duas larguras, porque o cartão tem a mesma
        largura em 1280 e em 1920.

        Empilhar resolve sem esconder nada: o Δ fica inteiro na sua linha, a
        fila ganha o cartão todo e `flex-wrap` segura o caso de uma unidade
        mais longa aparecer no catálogo depois.
      */}
      <div className="text-[11px] text-fg-3">
        <p className={delta === 0 ? '' : cor.texto}>
          Δ {signedNum(delta, entrada.decimals)} {entrada.unit}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-1">
          <span>em</span>
          {SCHEDULE_AT_S.map((atS) => (
            <button
              key={atS}
              type="button"
              aria-pressed={move.atS === atS}
              onClick={() => {
                onChange({ ...move, atS });
              }}
              className={`rounded-sm border px-1.5 py-px font-mono text-[10px] ${
                move.atS === atS ? 'border-action text-fg' : 'border-line2 text-fg-3'
              }`}
            >
              {relogio(atS)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * A ação da malha: o cartão tracejado.
 *
 * Em automático, metade do que acontece no cenário é a malha corrigindo, e sem
 * isto essa metade seria invisível — a tela mostraria a perturbação entrando e
 * a saída voltando ao lugar, sem dizer quem a trouxe. O tracejado diz que isto
 * não é escolha da pessoa: é consequência, desenhada ao lado das escolhas.
 */
function AcaoDaMalha({
  nome,
  entrada,
  serie,
  delta,
  cursorS,
}: {
  readonly nome: string;
  readonly entrada: ScenarioInput;
  readonly serie: readonly number[];
  readonly delta: number;
  readonly cursorS: number;
}) {
  return (
    <div className="rounded-md border border-dashed border-line2 border-l-2 border-l-violet bg-panel2/60 p-2.5">
      <div className="flex items-center gap-1.5">
        <span className="font-mono text-[11px] text-fg-3">{entrada.tag}</span>
        <span className="text-[10px] text-violet uppercase">ação da malha {nome}</span>
      </div>
      <p className="my-1 text-sm font-medium text-fg-2">{entrada.name}</p>
      <div className="flex items-center gap-2">
        <CurvaDaMv serie={serie} cursorS={cursorS} />
        <b className="shrink-0 font-mono text-sm text-violet">
          {delta > 0 ? '+' : ''}
          {delta.toFixed(entrada.decimals)}
          <small className="ml-1 text-[10px] font-normal text-fg-3">{entrada.unit}</small>
        </b>
      </div>
    </div>
  );
}

/** A curva da MV, pequena, com o cursor onde a reprodução está. */
function CurvaDaMv({
  serie,
  cursorS,
}: {
  readonly serie: readonly number[];
  readonly cursorS: number;
}) {
  const largura = 120;
  const altura = 26;
  if (serie.length < 2) return <div style={{ width: largura, height: altura }} />;

  let min = Infinity;
  let max = -Infinity;
  for (const valor of serie) {
    if (valor < min) min = valor;
    if (valor > max) max = valor;
  }
  const vao = max - min || 1;
  const d = serie
    .map((valor, index) => {
      const x = (index / (serie.length - 1)) * largura;
      const y = altura - ((valor - min) / vao) * (altura - 2) - 1;
      return `${index === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  const fração = Math.min(1, Math.max(0, cursorS / ((serie.length - 1) * 5)));

  return (
    <svg
      viewBox={`0 0 ${String(largura)} ${String(altura)}`}
      width={largura}
      height={altura}
      aria-hidden="true"
      className="flex-1"
      preserveAspectRatio="none"
    >
      <path d={d} fill="none" stroke="var(--color-violet)" strokeWidth="1.2" />
      <line
        x1={fração * largura}
        x2={fração * largura}
        y1={0}
        y2={altura}
        stroke="var(--color-fg-3)"
        strokeWidth="0.8"
      />
    </svg>
  );
}

/**
 * O seletor: busca, grupos, e o motivo de cada coisa desabilitada.
 *
 * Ele fica **dentro** do painel, cobrindo o corpo, e não num diálogo: o que se
 * escolhe aqui entra na lista que está atrás, e tirar a lista da vista para
 * escolher o que entra nela é perder a única referência do que já foi
 * escolhido.
 */
function Seletor({
  escolhidas,
  travadas,
  onEscolher,
  onFechar,
}: {
  readonly escolhidas: ReadonlySet<string>;
  readonly travadas: ReadonlyMap<string, string>;
  readonly onEscolher: (tag: string) => void;
  readonly onFechar: () => void;
}) {
  const [busca, setBusca] = useState('');

  const filtro = busca.trim().toLocaleLowerCase('pt-BR');
  const achou = (entrada: ScenarioInput) =>
    filtro === '' ||
    entrada.tag.toLocaleLowerCase('pt-BR').includes(filtro) ||
    entrada.name.toLocaleLowerCase('pt-BR').includes(filtro);

  return (
    <div className="rounded-md border border-line2 bg-bg p-2">
      <div className="flex items-center gap-2">
        {/*
          O foco vai para a busca porque o seletor só abre por clique.

          Quem apertou "+ Adicionar" já disse o que quer fazer, e a próxima
          coisa é digitar. Sem isto, o foco fica no botão que acabou de abrir
          o painel e a primeira tecla não vai a lugar nenhum. O Escape fecha,
          então não há como ficar preso aqui.
        */}
        <input
          autoFocus
          value={busca}
          onChange={(event) => {
            setBusca(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') onFechar();
          }}
          placeholder="Buscar variável ou TAG…"
          aria-label="Buscar variável ou TAG"
          className="h-8 flex-1 rounded-md border border-line2 bg-panel px-2.5 text-sm outline-none focus:border-action"
        />
        <button
          type="button"
          onClick={onFechar}
          aria-label="Fechar o seletor"
          className="px-1 text-fg-3 hover:text-fg"
        >
          ×
        </button>
      </div>

      <div role="group" aria-label="Variáveis para o cenário" className="mt-2 flex flex-col gap-2">
        {GRUPOS.map((grupo) => {
          const itens = SCENARIO_INPUTS.filter(
            (entrada) => entrada.kind === grupo.kind && achou(entrada),
          );
          if (itens.length === 0) return null;
          return (
            <div key={grupo.kind}>
              <p className="px-1 text-[10px] tracking-wide text-fg-3 uppercase">
                {grupo.titulo} <span className="normal-case">· {grupo.nota}</span>
              </p>
              {itens.map((entrada) => {
                const jaEstá = escolhidas.has(entrada.tag);
                const travada = travadas.get(entrada.tag);
                const motivo = jaEstá ? 'já está no cenário' : travada;
                return (
                  <button
                    key={entrada.tag}
                    type="button"
                    disabled={motivo !== undefined}
                    onClick={() => {
                      onEscolher(entrada.tag);
                    }}
                    className="flex w-full items-baseline gap-2 rounded px-1 py-1 text-left hover:bg-panel2 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
                  >
                    <span className="text-sm">{entrada.name}</span>
                    <span className="font-mono text-[10px] text-fg-3">{entrada.tag}</span>
                    {motivo === undefined ? null : (
                      <span className="ml-auto text-right text-[10px] text-fg-3">{motivo}</span>
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
