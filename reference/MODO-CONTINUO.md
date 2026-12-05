# Modo contínuo — Fases 3 a 8 do prompt-layout-e-simulador

Combinado com o Felipe em 01/12/2026. Vale por cima da regra 2 ("uma fase por vez, pare") e da regra 3 do prompt. As outras regras continuam valendo.

## O ciclo

Para cada fase, na ordem (3 → 4 → 5 → 6 → 7 → 8):

1. **Leia `reference/revisao.md` antes de começar a fase.** É onde o revisor (outra sessão do Claude, que confere as capturas contra o protótipo) deixa correções. Aplique primeiro o que estiver em "Pendente" e marque cada item como feito no seu relatório. Não edite a `revisao.md`: ela é só do revisor.
2. Faça a fase como o prompt manda, com toda a verificação da regra 4 (typecheck, lint, format:check, testes, build, e2e, capturas 1920×1080 e 1280×800).
3. **Confira as capturas contra `reference/design/papertwin-layout-v2.html`** antes de dar a fase por terminada.
4. Escreva `reference/relatorio-fase-N.md` com:
   - o que foi feito, com os arquivos;
   - o resultado de cada verificação, com números (testes, e2e passando/falhando);
   - o que o e2e ou as capturas acharam sem esperar, e como foi resolvido;
   - decisões tomadas sozinho e o porquê;
   - os commits da fase, um bloco por commit, com os arquivos de cada um.
5. **Commite a fase** (regras abaixo).
6. Siga direto para a próxima fase.

## Commits — das Fases 4 a 8

Combinado com o Felipe em 02/12/2026, por cima do "não commite" que valia até a
Fase 3, e **atualizado por ele em 04/12/2026** (o formato da mensagem; ele
reescreveu as mensagens das Fases 4 e 5 e deu push). Quem commita as Fases 4 a 8
é a sessão; fora deste modo contínuo, quem commita continua sendo ele.

- **Commite cada fase só depois da verificação verde**, em **até 5 commits**,
  cada um com um pedaço coerente do trabalho.
- **O autor é o Felipe.** Rode `git config user.name` e `git config user.email`
  antes do primeiro commit; se não forem dele
  (`Felipe Santos <fs304570@gmail.com>`), pare.
- **Mensagem curta, em português, descrevendo o que mudou, SEM o prefixo
  `fase N:` e sem tipo/escopo.** Exemplos dele: "telas 7 e 8, Notas e Maquina,
  no layout novo", "motor de cenarios do simulador", "registro de alteracoes".
- **Nenhuma menção ao Claude**: sem `Co-Authored-By`, sem "Generated with Claude
  Code", sem link de sessão. Confira com
  `git log -1 --format='%an <%ae>%n%B'` **depois de cada commit**.
- **`git add` só pelo caminho**, nunca `-A` nem `.` (há arquivos soltos na
  pasta, como `Claude outputs/`).
- **Nunca `push`, nunca reescrever commit anterior, nunca `reset --hard`.**
- Outra sessão pode estar na mesma pasta: confira `git status` e `git log` logo
  depois de commitar, e não reescreva o que a outra sessão deixou.

## Quando parar de verdade

Pare, escreva o motivo no relatório da fase e não siga, se:

- a verificação não ficar verde depois de 3 tentativas honestas de corrigir;
- uma decisão não puder ser desfeita ou mudar o que outra fase já entregou (por exemplo, apagar dados, mudar o esquema do banco, mexer no deploy);
- alguma trava bloquear a escrita na pasta principal (não contorne pelo Bash);
- `pwd` não for `C:\Users\clari\OneDrive\Documentos\papeltwin` ou a branch não for `main`.

Dúvida que não bloqueia: escolha a leitura mais conservadora, registre em "Decisões tomadas sozinho" no relatório e siga.

## Limite de uso

Se o limite de uso estiver perto, termine o passo em andamento, escreva o relatório parcial (o que está pronto, o que falta, estado do e2e) e pare. A sessão seguinte retoma lendo este arquivo, o último relatório e a `revisao.md`.

## Fim

Depois da Fase 8, escreva `reference/relatorio-final.md` com a lista dos commits de cada fase, na ordem, e um `git status --short` esperado no fim (vazio).
