import {
  scenarioInput,
  type ScenarioMove,
  type ScenarioResult,
} from '@mp1/shared/simulation/scenario';

import { Panel } from '../../ui/Panel';
import {
  estadoDasSecoes,
  frenteDaPropagacao,
  noCursor,
  relogio,
  SECOES_DO_MAPA,
  SECOES_SEM_MEDICAO,
  type EstadoDaSecao,
  type SecaoId,
} from './cenario';
import { fraseDoCenario } from './frase-cenario';

/**
 * O mapa de propagação: por onde o efeito anda, e quando chega.
 *
 * Esta é a tela inteira em uma figura. O simulador não existe para dizer
 * "a gramatura cai 1,11 g/m²" — isso um número dizia melhor. Ele existe para
 * dizer que a gramatura cai **daqui a 45 s**, que até lá a prensa já mudou, e
 * que o papel que está passando agora pela calandra ainda é o de antes. É o
 * tempo morto que a tela mostra, e é por isso que o mapa tem uma ordem física
 * e um relógio, em vez de ser uma lista de variáveis.
 *
 * ## As três cores não são uma escala
 *
 * "Mexeu", "efeito chegou" e "fora de especificação" respondem a perguntas
 * diferentes — o que você fez, o que o modelo propagou, e o que isso custa —, e
 * uma seção pode ser as três ao mesmo tempo. Quando isso acontece a borda mostra
 * a mais grave, na ordem da legenda, e não uma mistura: uma borda de cor média
 * não seria lida como nada.
 *
 * ## O tempo de chegada é tempo morto de verdade
 *
 * Ele sai de `analysis[tag].arrivalS`, que o motor mede na série integrada: é a
 * soma dos atrasos das relações que o efeito percorreu até ali. Não é uma
 * animação com um atraso escolhido para ficar bonito, e é por isso que ele pode
 * ser desencontrado — uma seção perto da mudança pode receber depois de uma
 * longe, se o caminho até ela passar por uma relação lenta.
 */

export interface PropagacaoProps {
  readonly result: ScenarioResult;
  readonly moves: readonly ScenarioMove[];
  readonly cursorS: number;
  readonly horizonS: number;
  readonly secaoFiltrada: SecaoId | null;
  readonly onFiltrar: (secao: SecaoId | null) => void;
}

export function Propagacao({
  result,
  moves,
  cursorS,
  horizonS,
  secaoFiltrada,
  onFiltrar,
}: PropagacaoProps) {
  const secoes = estadoDasSecoes(result, moves, cursorS);
  const frente = frenteDaPropagacao(secoes, cursorS);

  return (
    <Panel
      title="Mapa de propagação"
      /*
        A dica saiu do cabeçalho, e foi para onde ela cabe.

        A 1.280 px este painel tem ~460 px e o cabeçalho divide esse espaço
        entre o título, a dica e a legenda de três cores. A dica era a que
        cortava — "clique numa s…" —, e é também a menos importante das três:
        a legenda explica o que já está desenhado, e sem ela as bordas são
        enfeite. A dica ficou no subtítulo da seção de baixo, que tem a largura
        inteira da página, e no "?".
      */
      help="simulacao.propagacao"
      aside={<Legenda />}
      /*
        `@container` aqui, senão a consulta das caixas não vale nada.

        As caixas pedem três colunas a partir de 620 px, e a régua tem de ser
        o **painel**, não a janela: este painel tem ~460 px a 1.280 e ~1.050 a
        1.920, e a janela não diz isso. Sem o `@container` no corpo, o
        `@min-[620px]` não tem contra o que medir e some sem erro — a 1.920 as
        caixas ficavam em duas colunas com meia tela sobrando. É a mesma lição
        da falha nº 1 da Fase 4, pelo outro lado: lá a régua errada apertava,
        aqui ela desperdiça.
      */
      bodyClassName="@container flex min-h-0 flex-col gap-3"
    >
      <p className="border-l-2 border-action pl-2.5 text-sm leading-snug">
        {fraseDoCenario(result, moves, cursorS)}
      </p>

      <Acionamentos result={result} moves={moves} cursorS={cursorS} />

      {/*
        Dois relógios na mesma caixa, cada um com o nome dele.

        O tempo no canto é do cenário (quando o efeito chega ali) e o Δ da linha
        é do cursor. Sem dizer qual é qual, quem lê a caixa do QCS com "00:15" no
        canto e "−1,73" na linha junta os dois numa frase que o modelo não
        disse: em 00:15 a gramatura caiu 0,44 g/m², e −1,73 é onde o cursor
        está. Esta linha fica aqui, e não no cabeçalho do painel, porque a
        1.280 px o cabeçalho divide ~460 px entre título, legenda e "?" — foi
        onde a dica já cortou uma vez.
      */}
      <p className="text-[10px] leading-snug text-fg-3">
        Cada caixa mostra quando o efeito chega ali e o Δ de cada variável no instante do cursor,{' '}
        <b className="font-mono font-normal text-fg-2">{relogio(cursorS)}</b>.
      </p>

      <ul className="grid grid-cols-2 gap-2 @min-[620px]:grid-cols-3">
        {secoes.map((secao) => (
          <Caixa
            key={secao.id}
            secao={secao}
            cursorS={cursorS}
            filtrada={secaoFiltrada === secao.id}
            onClick={() => {
              onFiltrar(secaoFiltrada === secao.id ? null : secao.id);
            }}
          />
        ))}
      </ul>

      <LinhaDoPapel secoes={secoes} frente={frente} />
      <Chegadas secoes={secoes} cursorS={cursorS} horizonS={horizonS} />

      <SemMedidor />
    </Panel>
  );
}

function Legenda() {
  return (
    <ul className="flex flex-wrap items-center gap-2.5 text-[11px] text-fg-3">
      {[
        { cor: 'bg-action', texto: 'mexeu' },
        { cor: 'bg-fg', texto: 'efeito chegou' },
        { cor: 'bg-spec-out', texto: 'fora de especificação' },
      ].map((item) => (
        <li key={item.texto} className="flex items-center gap-1">
          <i aria-hidden="true" className={`size-2 rounded-xs ${item.cor}`} />
          {item.texto}
        </li>
      ))}
    </ul>
  );
}

/**
 * A faixa de acionamentos, atravessando a máquina.
 *
 * A velocidade não é de uma seção: ela é a mesma em toda a máquina, por
 * construção, e uma mudança nela chega em todo lugar ao mesmo tempo. Pô-la numa
 * caixa ao lado das outras diria que ela é um lugar; a faixa diz que ela é o
 * chão por onde todas as outras andam.
 */
function Acionamentos({
  result,
  moves,
  cursorS,
}: {
  readonly result: ScenarioResult;
  readonly moves: readonly ScenarioMove[];
  readonly cursorS: number;
}) {
  const velocidade = scenarioInput('SIC-1104');
  if (!velocidade) return null;
  const serie = result.inputs[velocidade.tag];
  const agora = noCursor(serie, cursorS);
  const delta = agora - velocidade.base;
  const mexida = moves.some((move) => move.tag === velocidade.tag);

  return (
    <div
      className={`flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs ${
        mexida ? 'border-action bg-action/5' : 'border-line bg-panel2/50'
      }`}
    >
      <span className="text-[10px] tracking-wide text-fg-3 uppercase">Acionamentos</span>
      <span className="text-fg-2">{velocidade.name}</span>
      <span className="ml-auto font-mono">
        {agora.toFixed(velocidade.decimals)}
        <small className="ml-1 text-[10px] text-fg-3">{velocidade.unit}</small>
      </span>
      {Math.abs(delta) < 10 ** -velocidade.decimals / 2 ? null : (
        <span className="font-mono text-action">
          {delta > 0 ? '+' : ''}
          {delta.toFixed(velocidade.decimals)}
        </span>
      )}
    </div>
  );
}

function Caixa({
  secao,
  cursorS,
  filtrada,
  onClick,
}: {
  readonly secao: EstadoDaSecao;
  readonly cursorS: number;
  readonly filtrada: boolean;
  readonly onClick: () => void;
}) {
  // a mais grave primeiro, na ordem da legenda
  const borda = secao.foraDeEspec
    ? 'border-spec-out'
    : secao.mexeu
      ? 'border-action'
      : secao.chegou
        ? 'border-fg'
        : 'border-line';

  const chegou = secao.chegadaS !== null && cursorS >= secao.chegadaS;

  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        aria-pressed={filtrada}
        className={`flex h-full w-full flex-col items-stretch rounded-md border bg-panel2/40 p-2 text-left ${borda} ${
          filtrada ? 'ring-1 ring-action' : ''
        } ${chegou || secao.mexeu ? '' : 'opacity-55'}`}
      >
        <div className="flex items-baseline gap-1.5">
          <span className="text-xs font-medium">{secao.label}</span>
          {secao.chegadaS === null ? null : (
            <span className="ml-auto font-mono text-[10px] whitespace-nowrap text-fg-3">
              <span className="font-sans">chega </span>
              {relogio(secao.chegadaS)}
            </span>
          )}
        </div>

        {secao.linhas.length === 0 ? (
          /*
            "Nada se mexeu aqui" é diferente de "não sei".

            O recorte do cenário tem variável em todas as nove seções, então
            uma caixa vazia quer dizer que o modelo olhou e nada mudou — e é
            isso que a frase diz. "Sem efeito" sozinho seria ambíguo com o
            caso em que não há o que olhar.
          */
          <p className="mt-1 text-[10px] text-fg-3">nada se mexeu aqui</p>
        ) : (
          <dl className="mt-1 flex flex-col gap-px">
            {secao.linhas.map((linha) => (
              <div key={linha.tag} className="flex items-baseline gap-1.5">
                <dt
                  className={`truncate text-[10px] ${
                    linha.papel === 'entrada'
                      ? 'text-action'
                      : linha.papel === 'malha'
                        ? 'text-violet'
                        : 'text-fg-3'
                  }`}
                  title={linha.name}
                >
                  {linha.tag}
                </dt>
                <dd className="ml-auto font-mono text-[10px]">
                  {linha.delta > 0 ? '+' : ''}
                  {linha.delta.toFixed(linha.decimals)}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </button>
    </li>
  );
}

/**
 * A linha do papel, com a frente de propagação.
 *
 * O papel anda da esquerda para a direita e o efeito anda com ele. Durante a
 * reprodução esta linha é o que faz o tempo morto virar uma coisa que se vê em
 * vez de um número numa tabela.
 */
function LinhaDoPapel({
  secoes,
  frente,
}: {
  readonly secoes: readonly EstadoDaSecao[];
  readonly frente: number;
}) {
  const total = secoes.length;
  const avanço = frente < 0 ? 0 : ((frente + 1) / total) * 100;

  return (
    <div
      role="img"
      aria-label={
        frente < 0
          ? 'O efeito ainda não chegou a nenhuma seção'
          : `O efeito chegou até ${secoes[frente]?.label ?? ''}`
      }
      className="relative h-1.5 overflow-hidden rounded-full bg-band"
    >
      <div
        className="absolute inset-y-0 left-0 bg-action/60"
        style={{ width: `${avanço.toFixed(1)}%` }}
      />
    </div>
  );
}

/**
 * "Quando chega em cada seção": os tempos sobre o eixo, e o cursor entre eles.
 *
 * ## O que a conferência das capturas achou aqui
 *
 * **O rótulo da ponta saía do painel.** O marcador é posicionado pela hora de
 * chegada e centrado nela (`-translate-x-1/2`), e a primeira chegada do cenário
 * de abertura é em 00:15 de 30 min — 0,8 % da largura. Metade do "00:15" caía
 * fora da caixa e a captura lia "0:15". Agora o rótulo da ponta encosta em vez
 * de centrar: à esquerda ele começa no marcador, à direita ele termina nele.
 *
 * **Dois tempos próximos escreviam um por cima do outro.** No cenário do vapor
 * do G4 a pré-secagem chega em 00:25 e o QCS em 01:00: a 30 min de horizonte
 * são 1,4 % e 3,3 %, e os dois rótulos de cinco caracteres se sobrepõem. Eles
 * se alternam entre a linha de cima e a de baixo, que é o que dobra o espaço
 * sem mentir sobre a posição — o ponto continua na hora exata.
 *
 * **E o eixo não dizia o que era.** Com tudo no primeiro minuto, o resto da
 * faixa era um vão vazio sem explicação. As pontas agora estão escritas (00:00
 * e o horizonte): o vazio à direita passa a ser "não chega mais nada até lá",
 * que é a informação que ele sempre carregou e não mostrava.
 */
function Chegadas({
  secoes,
  cursorS,
  horizonS,
}: {
  readonly secoes: readonly EstadoDaSecao[];
  readonly cursorS: number;
  readonly horizonS: number;
}) {
  const comChegada = secoes
    .filter((secao) => secao.chegadaS !== null)
    .sort((a, b) => (a.chegadaS ?? 0) - (b.chegadaS ?? 0));

  if (comChegada.length === 0) {
    return (
      <p className="text-[11px] text-fg-3">
        Quando chega em cada seção · nenhuma seção alcançada neste horizonte
      </p>
    );
  }

  return (
    <div>
      <p className="mb-1 text-[11px] text-fg-3">Quando chega em cada seção</p>
      <div className="relative h-9">
        <div className="absolute inset-x-0 top-4 h-px bg-line" />

        {comChegada.map((secao, index) => {
          const chegadaS = secao.chegadaS ?? 0;
          const x = Math.min(100, (chegadaS / horizonS) * 100);
          const chegou = cursorS >= chegadaS;
          // alternados: vizinhos de 1 % de distância não cabem na mesma linha
          const emCima = index % 2 === 0;
          // na ponta o rótulo encosta, senão metade dele fica fora do painel
          const ancora =
            x < 5 ? 'translate-x-0' : x > 95 ? '-translate-x-full' : '-translate-x-1/2';

          return (
            <div
              key={secao.id}
              className={`absolute ${emCima ? 'top-0' : 'top-[22px]'} ${ancora}`}
              style={{ left: `${x.toFixed(1)}%` }}
              title={`${secao.label} · ${relogio(chegadaS)}`}
            >
              <span
                className={`block font-mono text-[9px] whitespace-nowrap ${
                  chegou ? 'text-fg-2' : 'text-fg-3'
                }`}
              >
                {relogio(chegadaS)}
              </span>
            </div>
          );
        })}

        {comChegada.map((secao) => {
          const chegadaS = secao.chegadaS ?? 0;
          const x = Math.min(100, (chegadaS / horizonS) * 100);
          return (
            <i
              key={secao.id}
              aria-hidden="true"
              className={`absolute top-[13px] size-1.5 -translate-x-1/2 rounded-full ${
                cursorS >= chegadaS ? 'bg-action' : 'bg-line2'
              }`}
              style={{ left: `${x.toFixed(1)}%` }}
            />
          );
        })}

        <div
          aria-hidden="true"
          className="absolute top-2 h-5 w-px bg-fg"
          style={{ left: `${Math.min(100, (cursorS / horizonS) * 100).toFixed(1)}%` }}
        />
      </div>

      {/* as pontas do eixo: sem elas, o vazio da direita não diz que é tempo */}
      <div className="flex justify-between font-mono text-[9px] text-fg-3">
        <span>00:00</span>
        <span>{relogio(horizonS)}</span>
      </div>
    </div>
  );
}

/**
 * A nota do que o mapa não sabe — e só o que ele não sabe.
 *
 * A primeira versão desta linha dizia que "as seções do meio da máquina têm as
 * entradas, e não medições", e isso não era verdade: o recorte mede o processo
 * no fim da formação (AIC-306), depois das prensas (AI-407) e no fim da
 * pré-secagem (AIC-901, o scanner 1), além do pickup no Speed Sizer (XI-606A).
 * Quatro seções do meio **têm** medidor e têm tempo de chegada de verdade — é
 * por isso que economizar vapor no G4 acende a pré-secagem antes do QCS, que é
 * a história que o mapa existe para contar.
 *
 * A nota ficou para as seções que realmente não têm medidor no recorte, e a
 * lista sai do catálogo: se amanhã uma delas ganhar uma saída, a nota se
 * corrige sozinha em vez de continuar avisando de um problema que passou.
 */
function SemMedidor() {
  const nomes = SECOES_SEM_MEDICAO.map(
    (id) => SECOES_DO_MAPA.find((secao) => secao.id === id)?.label ?? id,
  );
  if (nomes.length === 0) return null;

  const lista =
    nomes.length === 1
      ? nomes[0]
      : `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1] ?? ''}`;

  return (
    <p className="text-[10px] leading-snug text-fg-3">
      Os tempos de chegada saem das variáveis medidas no cenário. {lista}{' '}
      {nomes.length === 1 ? 'não tem medidor' : 'não têm medidor'} no recorte: {''}
      {nomes.length === 1 ? 'essa seção acende' : 'essas seções acendem'} quando se mexe nelas, e
      não quando o efeito passa.
    </p>
  );
}
