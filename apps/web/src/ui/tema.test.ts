import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Nenhuma cor inventada: toda classe de cor tem variável no `@theme`.
 *
 * ## Por que isto precisa de um teste
 *
 * No Tailwind v4 as cores do projeto são variáveis declaradas num bloco
 * `@theme` do `index.css`, e é delas que saem as classes. Escrever
 * `bg-panel2` sem `--color-panel2` não é erro: a classe simplesmente **não é
 * gerada**. O TypeScript não vê classes, o ESLint não vê classes, a build não
 * reclama e nenhum teste de render falha — o elemento só fica sem fundo.
 *
 * Já aconteceu duas vezes neste repositório:
 *
 * 1. `--color-violet`, na Fase 6. Três origens de mudança no Simulador
 *    (setpoint, atuador, perturbação) produzem curvas parecidas, e a cor é o
 *    que as separa; o violeta do setpoint saía sem cor nenhuma.
 * 2. `--color-line2` e `--color-panel2`, nas Fases 6 e 7, descobertos no
 *    acabamento. O pior deles era a régua da enroladeira: uma linha de 2 px
 *    com `bg-line2` que não aparecia, e por isso um marcador fora da banda
 *    lia-se como um ponto **fora da barra** — um defeito de desenho que a
 *    conta da posição, correta e com testes, não podia explicar.
 *
 * ## Como o teste decide o que é suspeito
 *
 * Não dá para saber, sem rodar o Tailwind, se `text-xs` é utilitário ou cor.
 * Então o teste não tenta: ele só olha para as classes cujo nome **começa com
 * um nome de cor que existe no tema** e continua com outra coisa — `panel2`
 * sobre `panel`, `line2` sobre `line`. É exatamente a forma que o erro toma:
 * alguém inventa a variação de uma cor que já existe, supondo que ela exista
 * também. Nomes que não parecem com nada do tema (`xs`, `dashed`, `auto`)
 * passam sem olhar, e por isso o teste não tem falso positivo.
 *
 * E olha também os `var(--color-…)` escritos à mão no TSX, que é como o
 * violeta entrou: ali a referência é direta e a conferência é exata.
 */

const SRC = join(import.meta.dirname, '..');
const CSS = join(SRC, 'index.css');

/** Os nomes de cor do tema: `--color-fg-2` vira `fg-2`. */
function coresDoTema(): Set<string> {
  const css = readFileSync(CSS, 'utf8');
  const bloco = /@theme\s*\{([\s\S]*?)\n\}/.exec(css);
  if (!bloco?.[1]) throw new Error('não achei o bloco @theme em index.css');

  const nomes = new Set<string>();
  for (const achado of bloco[1].matchAll(/--color-([a-z0-9-]+)\s*:/g)) {
    if (achado[1]) nomes.add(achado[1]);
  }
  return nomes;
}

function arquivos(dir: string, out: string[] = []): string[] {
  for (const entrada of readdirSync(dir, { withFileTypes: true })) {
    const caminho = join(dir, entrada.name);
    if (entrada.isDirectory()) arquivos(caminho, out);
    else if (/\.tsx?$/.test(entrada.name) && !/\.test\.tsx?$/.test(entrada.name)) {
      out.push(caminho);
    }
  }
  return out;
}

/** Os prefixos de classe que pedem uma cor. */
const PREFIXOS = [
  'bg',
  'text',
  'border',
  'border-t',
  'border-r',
  'border-b',
  'border-l',
  'border-x',
  'border-y',
  'ring',
  'outline',
  'fill',
  'stroke',
  'divide',
  'decoration',
  'accent',
  'caret',
  'shadow',
  'from',
  'via',
  'to',
] as const;

const CLASSE = new RegExp(
  `(?:^|[\\s"'\`:\\[{(])(?:${PREFIXOS.join('|')})-([a-z][a-z0-9]*(?:-[a-z0-9]+)*)`,
  'g',
);

describe('as cores do tema', () => {
  const tema = coresDoTema();
  const fontes = arquivos(SRC);

  it('o bloco @theme existe e tem as cores de sempre', () => {
    expect(tema.size).toBeGreaterThan(20);
    for (const obrigatoria of ['fg', 'panel', 'line', 'action', 'band', 'spec-out']) {
      expect(tema, `--color-${obrigatoria} sumiu do tema`).toContain(obrigatoria);
    }
  });

  /**
   * O caso real: alguém escreve `bg-panel2` porque `bg-panel` existe.
   *
   * O nome começa por uma cor do tema e continua — ou com um dígito colado
   * (`panel2`), ou com um sufixo que o tema não declara (`line-fraca`). Nos
   * dois casos a classe não gera nada, e nos dois casos a intenção é óbvia:
   * uma variação da cor de cima. Ou ela entra no tema, ou a classe muda para
   * uma que existe.
   */
  it('nenhuma classe de cor é variação de uma cor que existe sem estar no tema', () => {
    const suspeitas: string[] = [];

    for (const caminho of fontes) {
      const texto = readFileSync(caminho, 'utf8');
      for (const achado of texto.matchAll(CLASSE)) {
        const nome = achado[1];
        if (nome === undefined || tema.has(nome)) continue;

        // só interessa o que se parece com uma cor do tema e não é uma delas
        const raiz = [...tema].find(
          (cor) => nome.startsWith(cor) && nome.length > cor.length && !tema.has(nome),
        );
        if (raiz !== undefined) {
          suspeitas.push(`${caminho.slice(SRC.length + 1)}: "${nome}" (variação de "${raiz}")`);
        }
      }
    }

    expect([...new Set(suspeitas)].sort(), 'classe de cor sem variável no @theme').toEqual([]);
  });

  /** E os `var(--color-…)` escritos à mão, que é por onde o violeta entrou. */
  it('todo var(--color-…) do código aponta para uma cor do tema', () => {
    const perdidos: string[] = [];

    for (const caminho of fontes) {
      const texto = readFileSync(caminho, 'utf8');
      for (const achado of texto.matchAll(/var\(--color-([a-z0-9-]+)\)/g)) {
        const nome = achado[1];
        if (nome !== undefined && !tema.has(nome)) {
          perdidos.push(`${caminho.slice(SRC.length + 1)}: var(--color-${nome})`);
        }
      }
    }

    expect([...new Set(perdidos)].sort(), 'var(--color-…) sem variável no @theme').toEqual([]);
  });
});
