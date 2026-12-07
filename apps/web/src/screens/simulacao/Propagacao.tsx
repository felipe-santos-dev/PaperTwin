import {
  scenarioInput,
  type ScenarioMove,
  type ScenarioResult,
} from '@mp1/shared/simulation/scenario';

import { signedNum } from '../../ui/format';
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
 * ## Uma fila só, apoiada na linha do papel
 *
 * As nove seções ficam lado a lado, da esquerda para a direita, na ordem em
 * que a folha as atravessa, e a linha do papel passa por baixo delas com um
 * marcador sob cada uma. A grade de duas ou três colunas que esteve aqui
 * antes lia-se como uma tabela de seções, e uma tabela não tem sentido de
 * folha: na segunda linha da grade, "Pré-secagem" aparecia à esquerda de
 * "Speed Sizer", que é o contrário do que a máquina faz.
 *
 * As caixas são estreitas porque são nove, e o que elas mostram foi cortado
 * até caber: TAG e Δ, um sobre o outro. O nome por extenso e a unidade estão
 * na pilha de curvas logo abaixo e na barra da enroladeira ao lado; aqui o que
 * importa é **onde** e **quanto**, e a TAG basta para os dois.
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
        A fila reparte a largura do painel, não a da janela.

        Nove caixas de `flex-1 basis-0` fazem isso sozinhas, e a conta da
        frente de propagação é em `calc()` sobre a largura do pai, que é a
        mesma régua.

        O `@container` continua aqui por causa do corpo do nome das seções: ele
        é 9 px na caixa estreita de 1.280 e 11 px quando o painel passa de
        800 px, e quem decide isso tem de ser o **painel**, não a janela —
        este painel tem 576 px a 1.280 e ~1.060 a 1.920, e a janela não diz
        isso. Sem o `@container`, o `@min-[800px]` some sem erro.
      */
      bodyClassName="@container flex min-h-0 flex-col gap-3"
    >
      <p className="border-l-2 border-action pl-2.5 text-sm leading-snug">
        {fraseDoCenario(result, moves)}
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

      {/*
        A fila e a linha do papel são uma peça só, e por isso dividem o `div`.

        Separá-las por um `gap` do painel poria ar entre a caixa e o marcador
        que lhe pertence, e o marcador deixaria de parecer o pé da caixa para
        parecer um ponto solto numa régua abaixo dela.
      */}
      <div>
        <ul className={`flex items-stretch ${GAP}`}>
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
      </div>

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
        <span className="font-mono text-action">{signedNum(delta, velocidade.decimals)}</span>
      )}
    </div>
  );
}

/**
 * O vão entre as caixas da fila, em classe e em pixel.
 *
 * Os dois precisam concordar: a linha do papel calcula o centro de cada caixa
 * em `calc()` para pôr a frente de propagação exatamente debaixo dela, e essa
 * conta precisa do vão em pixel. Declarado nos dois lugares, um dia um muda e
 * o outro não, e a frente para meia caixa antes do marcador — um erro que
 * ninguém vê num teste e todo mundo vê na tela.
 */
const GAP_PX = 4;
const GAP = 'gap-1';

/** Quantas seções a fila tem, que é o que divide a largura. */
const N = SECOES_DO_MAPA.length;

/**
 * Uma seção da fila: nome, hora de chegada e os Δ das variáveis dela.
 *
 * `flex-1 basis-0` em vez de `w-[11%]`: as nove repartem a largura em partes
 * iguais seja qual for ela, e `min-w-0` é o que deixa o texto truncar em vez
 * de esticar a caixa e quebrar a fila. Sem ele, uma TAG longa empurra as
 * vizinhas e a fila deixa de ser nove colunas iguais.
 */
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

  // apagada até o efeito chegar: `secao.chegou` é o horizonte, e aqui vale o cursor
  const chegou = secao.chegadaS !== null && cursorS >= secao.chegadaS;

  return (
    <li className="flex min-w-0 flex-1 basis-0">
      <button
        type="button"
        onClick={onClick}
        aria-pressed={filtrada}
        title={secao.label}
        /* o nome da caixa vai partido; o inteiro fica aqui, para leitor de tela */
        aria-label={secao.label}
        className={`flex min-h-[132px] w-full flex-col items-stretch rounded-md border bg-panel2/40 px-1 py-1.5 text-left ${borda} ${
          filtrada ? 'ring-1 ring-action' : ''
        } ${chegou || secao.mexeu ? '' : 'opacity-55'}`}
      >
        {/*
          Duas linhas inteiras, escolhidas no catálogo, e `whitespace-nowrap`.

          A quebra automática partia no meio da palavra — "Pre-paro",
          "Pré-seca-gem" —, e um nome assim não se lê de relance, que é o único
          jeito de ler um mapa de nove caixas. Com o nome já partido onde ele
          se parte, o navegador não tem o que decidir, e `nowrap` garante que
          ele não decida mesmo assim.

          A segunda linha existe sempre, mesmo vazia: sem ela as caixas de nome
          curto subiriam uma linha e a fila deixaria de ter os Δ na mesma
          altura, que é o que permite compará-los correndo o olho.
        */}
        <span className="-mx-0.5 text-[9px] leading-[1.25] font-medium whitespace-nowrap @min-[800px]:mx-0 @min-[800px]:text-[11px]">
          {secao.titulo[0]}
          <br />
          {secao.titulo[1] === '' ? ' ' : secao.titulo[1]}
        </span>

        {/* sem hora não há linha: dois travessões empilhados leem-se como um erro */}
        {secao.chegadaS === null ? null : (
          <span className="mt-0.5 font-mono text-[9px] text-fg-3">{relogio(secao.chegadaS)}</span>
        )}

        {secao.linhas.length === 0 ? (
          /*
            "Nada se mexeu aqui" é diferente de "não sei".

            O recorte do cenário tem variável em todas as nove seções, então
            uma caixa vazia quer dizer que o modelo olhou e nada mudou — e é
            isso que a frase diz. Numa caixa de ~60 px ela não cabe escrita;
            cabe no `title` do botão e na nota do rodapé, e o que fica na
            caixa é o travessão, que é como a tela escreve "nada" em todo
            lugar.
          */
          <p className="mt-2 text-[10px] text-fg-3">—</p>
        ) : (
          <dl className="mt-2 flex flex-col gap-1.5">
            {secao.linhas.map((linha) => (
              <div key={linha.tag}>
                <dt
                  className={`truncate font-mono text-[9px] ${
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
                <dd className="truncate font-mono text-[11px] font-semibold">
                  {signedNum(linha.delta, linha.decimals)}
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
 * A linha do papel, com um marcador por seção e a frente de propagação.
 *
 * O papel anda da esquerda para a direita e o efeito anda com ele. Durante a
 * reprodução esta linha é o que faz o tempo morto virar uma coisa que se vê em
 * vez de um número numa tabela — e ela só diz isso porque passa **debaixo da
 * fila**, com cada marcador no pé da sua caixa.
 *
 * Os marcadores repetem a estrutura da fila (`flex-1 basis-0`, mesmo vão) em
 * vez de serem posicionados por porcentagem: assim eles ficam alinhados com as
 * caixas por construção, e não por uma conta que erra quando a largura muda.
 *
 * A frente, essa sim, é uma barra com largura calculada, porque precisa parar
 * no meio de um marcador e não no fim de uma coluna. A conta é o centro da
 * última seção alcançada: `b·(i + ½) + vão·i`, com `b = (100% − 8·vão)/9`.
 */
function LinhaDoPapel({
  secoes,
  frente,
}: {
  readonly secoes: readonly EstadoDaSecao[];
  readonly frente: number;
}) {
  const caixa = `((100% - ${String(GAP_PX * (N - 1))}px) / ${String(N)})`;
  const ate =
    frente < 0 ? '0px' : `calc(${caixa} * ${String(frente + 0.5)} + ${String(GAP_PX * frente)}px)`;

  return (
    <div className="mt-1.5">
      <div className="relative">
        <div className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-line2" />
        <div
          className="absolute top-1/2 left-0 h-0.5 -translate-y-1/2 rounded-full bg-action/70"
          style={{ width: ate }}
        />

        <ul
          role="img"
          aria-label={
            frente < 0
              ? 'O efeito ainda não chegou a nenhuma seção'
              : `O efeito chegou até ${secoes[frente]?.label ?? ''}`
          }
          className={`relative flex ${GAP}`}
        >
          {secoes.map((secao, index) => (
            <li key={secao.id} className="flex flex-1 basis-0 justify-center">
              <i
                aria-hidden="true"
                className={`size-2.5 rounded-full ${
                  index <= frente
                    ? secao.foraDeEspec
                      ? 'bg-spec-out'
                      : 'bg-fg'
                    : secao.mexeu
                      ? 'bg-action'
                      : 'bg-line2'
                }`}
              />
            </li>
          ))}
        </ul>
      </div>

      {/* as pontas da máquina, para a linha ser a folha e não uma barra de progresso */}
      <div className="mt-0.5 flex items-baseline justify-between text-[9px] text-fg-3">
        <span>celulose</span>
        <span>sentido da folha →</span>
        <span>bobina</span>
      </div>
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
