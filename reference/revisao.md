# Revisão — canal do revisor para o Claude Code

Só o revisor escreve aqui. O Claude Code lê no começo de cada fase, aplica o que está em "Pendente" e registra no relatório da fase.

## Pendente

### Para fechar a Fase 3

1. **Falhas de cena 3D (10).** Na Fase 2 o e2e fechou com 209 passando e 0 falhas, incluindo `scene.spec.ts`. Então elas não são pré-existentes até prova em contrário. Rode `scene.spec.ts` sozinho primeiro; se passar sozinho, é carga/ambiente, e o relatório diz isso com o número. Se falhar sozinho, compare com `b65c7a4` (fim da Fase 2) e ache o que da Fase 3 quebrou. Se usar `git stash`, confira `git stash list` antes e depois e pare se o `pop` der conflito.
2. **`e-se.spec.ts` e `manutencao.spec.ts`:** troque os seletores para o layout novo e mantenha o que eles verificam (escrita de setpoint com motivo; baixa da pendência da passagem). Nenhuma asserção sai só para o teste passar.
3. **`docs/progress.md`:** revise o tom da seção da Fase 3. O que foi feito, o que o e2e achou e como foi resolvido. Nada descrito como pronto antes de verificado.
4. **Largura no Turno (1280/1366/1440):** rode o `largura.spec.ts` sobre o código atual antes de mexer; as quatro correções posteriores podem já ter resolvido parte.

## Feito

(vazio)
