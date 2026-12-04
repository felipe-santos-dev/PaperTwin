/**
 * O motor de cenários do Simulador, num subcaminho só dele.
 *
 * `@mp1/shared/simulation/scenario` — separado do barril de `simulation` porque
 * quem usa isto é uma tela, e só uma. O catálogo de entradas e saídas do
 * cenário, as duas malhas e a análise por saída não têm o que fazer no pedaço
 * inicial da web nem no da API; o empacotador mantém tudo no pedaço de quem
 * pedir este caminho.
 *
 * O que está aqui é puro: nenhuma função toca rede, relógio ou React. Entra um
 * cenário, sai a trajetória — e é por isso que o simulador funciona no GitHub
 * Pages, onde não há API para calcular nada.
 */

export * from './catalog';
export * from './engine';
