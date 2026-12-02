import { int, num } from '../../ui/format';
import { Panel } from '../../ui/Panel';
import type { ShiftScore } from './derive';

/**
 * Últimos turnos: os quatro números do turno, cortados no mesmo minuto.
 *
 * O corte é o bloco todo. Comparar 189 t de 240 min com 371 t de 480 min não
 * responde nada; comparar "até os 240 min" de cada turno responde à pergunta
 * que alguém faz ao olhar o indicador de produção e não saber se está bem ou
 * mal — ver `shiftScore`, que faz a conta e explica por que ela é mais grossa
 * que a do indicador.
 *
 * ## Por que quatro painéis, e não uma tabela
 *
 * Uma tabela de 4 × 4 põe a comparação na coluna, e a coluna é o eixo errado:
 * o que se compara é um número entre turnos, não quatro números de um turno. Um
 * painel por grandeza põe os quatro turnos lado a lado com a mesma escala, e a
 * barra faz a diferença aparecer sem ninguém subtrair nada.
 */

interface Metrica {
  readonly nome: string;
  readonly unidade: string;
  readonly valor: (score: ShiftScore) => number;
  readonly texto: (value: number) => string;
}

const METRICAS: readonly Metrica[] = [
  {
    nome: 'Produção',
    unidade: 't',
    valor: (score) => score.productionT,
    texto: (value) => int(value),
  },
  {
    nome: 'Eficiência de tempo',
    unidade: '%',
    valor: (score) => score.efficiencyPct,
    texto: (value) => num(value, 1),
  },
  {
    nome: 'Refugo',
    unidade: '%',
    valor: (score) => score.scrapPct,
    texto: (value) => num(value, 1),
  },
  {
    nome: 'Quebras',
    unidade: '',
    valor: (score) => score.breaks,
    texto: (value) => int(value),
  },
];

export function UltimosTurnos({
  scores,
  minutes,
}: {
  readonly scores: readonly ShiftScore[];
  readonly minutes: number;
}) {
  if (scores.length === 0) {
    return (
      <Panel help="turno.ultimos-turnos" title="Últimos turnos">
        <p className="text-[12px] text-fg-2">
          Nenhum turno anterior registrado: a comparação precisa de pelo menos dois.
        </p>
      </Panel>
    );
  }

  return (
    <div className="grid grid-cols-4 gap-4">
      {METRICAS.map((metrica) => {
        const valores = scores.map(metrica.valor);
        const teto = Math.max(...valores) * 1.15 || 1;
        return (
          <Panel
            key={metrica.nome}
            help="turno.ultimos-turnos"
            title={metrica.nome}
            label={`${metrica.nome} nos últimos turnos`}
            context={metrica.unidade || undefined}
            bodyClassName="flex flex-col gap-2.5"
          >
            {scores.map((score) => {
              const valor = metrica.valor(score);
              return (
                <div
                  key={score.id}
                  title={`${score.label}${score.current ? ' (em curso)' : ''}: ${metrica.texto(valor)} ${metrica.unidade} nos primeiros ${int(minutes)} min`}
                  className="grid grid-cols-[62px_minmax(0,1fr)_56px] items-center gap-2.5"
                >
                  <span className="font-mono text-[10px] whitespace-nowrap text-fg-3">
                    {score.label}
                  </span>
                  <span className="relative block h-2 bg-cell">
                    <span
                      className={`absolute inset-y-0 left-0 ${score.current ? 'bg-action' : 'bg-band'}`}
                      style={{ width: `${((valor / teto) * 100).toFixed(1)}%` }}
                    />
                  </span>
                  <span
                    className={`text-right font-mono text-[12px] ${score.current ? 'text-fg' : 'text-fg-2'}`}
                  >
                    {metrica.texto(valor)}
                    {metrica.unidade ? (
                      <span className="ml-0.5 text-[10px] text-fg-3">{metrica.unidade}</span>
                    ) : null}
                  </span>
                </div>
              );
            })}
          </Panel>
        );
      })}
    </div>
  );
}
