import { Panel } from '../../ui/Panel';
import { CENARIOS_PRONTOS, resumoDoCenario, type CenarioPronto } from './prontos';

/**
 * Cenários prontos: a tela se explica antes de alguém digitar.
 *
 * Quem abre um simulador pela primeira vez não sabe o que vale perguntar. Com
 * dezesseis entradas e doze saídas, a chance de a primeira tentativa cair numa
 * entrada que mexe em tudo é pequena, e a de cair numa que mexe em nada é
 * grande — e aí a tela parece quebrada. Os oito cartões são oito perguntas que
 * o modelo responde bem, cada um com a linha do que ele ensina.
 *
 * ## O clique carrega **e** reproduz
 *
 * Carregar sem reproduzir deixaria a tela no instante 00:00, onde nada chegou
 * ainda: a pessoa clicaria num cartão chamado "Subir a velocidade" e veria o
 * mapa apagado. O cenário só conta a história quando o relógio anda, então o
 * clique volta o cursor para zero e dá play.
 */

export interface CenariosProps {
  /** O cenário carregado agora, quando é um dos prontos. */
  readonly ativo: string | null;
  readonly onCarregar: (cenario: CenarioPronto) => void;
  readonly className?: string;
}

export function Cenarios({ ativo, onCarregar, className = '' }: CenariosProps) {
  return (
    <Panel
      title="Cenários prontos"
      context={`${String(CENARIOS_PRONTOS.length)} perguntas que o modelo responde`}
      help="simulacao.cenarios"
      className={className}
    >
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {CENARIOS_PRONTOS.map((cenario) => {
          const selecionado = cenario.id === ativo;
          return (
            <li key={cenario.id} className="min-w-0">
              <button
                type="button"
                aria-pressed={selecionado}
                onClick={() => {
                  onCarregar(cenario);
                }}
                className={`flex h-full w-full flex-col gap-1.5 rounded-md border px-2.5 py-2 text-left ${
                  selecionado
                    ? 'border-action bg-action/10'
                    : 'border-line bg-cell hover:border-line-strong hover:bg-hover'
                }`}
              >
                <span className="text-[12px] leading-[1.3] font-semibold text-fg">
                  {cenario.nome}
                </span>
                <span className="text-[11px] leading-[1.4] text-fg-3">{cenario.conta}</span>
                {/*
                  O resumo das mudanças fica no pé do cartão, como no protótipo.

                  Ele é a letra miúda: quem está escolhendo um cenário lê o nome
                  e o que ele ensina; a TAG e o valor são o que se confere depois
                  de escolher, e entre as duas frases eles separavam o título do
                  seu próprio subtítulo.
                */}
                <span className="mt-auto font-mono text-[10px] text-action">
                  {resumoDoCenario(cenario)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
