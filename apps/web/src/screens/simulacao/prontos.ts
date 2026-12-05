import { scenarioInput, type ScenarioMove } from '@mp1/shared/simulation/scenario';

/**
 * Os oito cenários prontos: um clique carrega as mudanças e já reproduz.
 *
 * Eles não são exemplos bonitos. Cada um existe para mostrar **uma** coisa que
 * o modelo sabe e que uma tabela de números não conta:
 *
 * - a malha devolvendo o que uma perturbação tirou (2 e 3);
 * - o tempo morto longo, que faz o efeito aparecer só no laboratório (4);
 * - o encadeamento de duas pernas, do vapor à umidade final (5);
 * - a resposta quase instantânea da calandra, com τ de 4,5 s (6);
 * - duas mudanças no mesmo cenário, uma depois da outra (7).
 *
 * Os valores são os do prompt da Fase 7, e todos caem dentro da faixa do
 * catálogo e na grade do `step` da entrada — `cenarios.test.ts` cobra as duas
 * coisas, porque um cartão que carrega um valor que o controle não sabe mostrar
 * é o mesmo defeito que a Fase 6 achou na abertura da tela.
 */

export interface CenarioPronto {
  readonly id: string;
  readonly nome: string;
  /** Uma linha: o que este cenário ensina, e não o que ele faz. */
  readonly conta: string;
  readonly moves: readonly ScenarioMove[];
}

export const CENARIOS_PRONTOS: readonly CenarioPronto[] = Object.freeze([
  {
    id: 'grade-78',
    nome: 'Troca de grade 75 → 78 g/m²',
    conta:
      'Muda o setpoint de gramatura. A malha abre a vazão de massa e a umidade final acompanha de carona.',
    moves: [{ tag: 'AIC-902-SP', to: 78, atS: 0 }],
  },
  {
    id: 'velocidade-1300',
    nome: 'Subir a velocidade para 1.300 m/min',
    conta:
      'Mais produção. A gramatura cai até a malha compensar, e a folha sai mais úmida enquanto isso.',
    moves: [{ tag: 'SIC-1104', to: 1300, atS: 0 }],
  },
  {
    id: 'massa-diluida',
    nome: 'Massa chega mais diluída',
    conta:
      'Perturbação: a consistência cai 0,10 %. Ninguém avisa, e a malha de gramatura só percebe pelo desvio.',
    moves: [{ tag: 'AIC-104', to: 3.4, atS: 0 }],
  },
  {
    id: 'refino-70',
    nome: 'Mais refino para ganhar tração',
    conta:
      'Efeito lento: 270 s de tempo morto nos tanques e τ de 450 s. Ele só aparece no laboratório.',
    moves: [{ tag: 'JIC-101', to: 70, atS: 0 }],
  },
  {
    id: 'vapor-g4',
    nome: 'Economizar vapor no G4',
    conta:
      'Menos vapor no grupo principal. A umidade antes da colagem sobe e chega à umidade final pela relação estimada.',
    moves: [{ tag: 'PIC-514', to: 190, atS: 0 }],
  },
  {
    id: 'calandra-140',
    nome: 'Mais carga na calandra',
    conta: 'A espessura cai quase junto com a mudança (τ de 4,5 s) e a opacidade perde um pouco.',
    moves: [{ tag: 'WIC-801', to: 140, atS: 0 }],
  },
  {
    id: 'velocidade-e-vapor',
    nome: 'Velocidade e vapor em sequência',
    conta:
      'Sobe a velocidade e, dois minutos depois, mais vapor no G4 para segurar a umidade que ela trouxe.',
    moves: [
      { tag: 'SIC-1104', to: 1300, atS: 0 },
      { tag: 'PIC-514', to: 280, atS: 120 },
    ],
  },
  {
    id: 'curl-faces',
    nome: 'Curl fora: diferencial de vapor entre faces',
    conta: 'Mexe no diferencial entre as faces da pós-secagem, que é o que entorta a folha.',
    moves: [{ tag: 'PDIC-702', to: 40, atS: 0 }],
  },
]);

/** O resumo das mudanças de um cartão: "SIC-1104 → 1.300 · PIC-514 → 280 em 02:00". */
export function resumoDoCenario(cenario: CenarioPronto): string {
  return cenario.moves
    .map((move) => {
      const entrada = scenarioInput(move.tag);
      const valor = entrada ? move.to.toFixed(entrada.decimals) : String(move.to);
      const quando = move.atS === 0 ? '' : ` em ${relogioCurto(move.atS)}`;
      return `${move.tag} → ${valor}${quando}`;
    })
    .join(' · ');
}

function relogioCurto(segundos: number): string {
  const min = Math.floor(segundos / 60);
  const seg = Math.round(segundos % 60);
  return `${String(min).padStart(2, '0')}:${String(seg).padStart(2, '0')}`;
}
