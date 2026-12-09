# PaperTwin

Simulador web de uma máquina de papel. Mude uma variável do processo e veja o
efeito andar pela máquina até o papel na enroladeira, com o atraso de cada
seção, a reação das malhas de controle e o tempo fora de especificação.

Em volta do simulador estão a máquina em 3D, o turno, o laboratório, as bobinas,
os mancais, as rondas e as notas de manutenção, todos ligados ao mesmo modelo.

**Demo:** (https://felipe-santos-dev.github.io/PaperTwin/)
(abre sem servidor, em modo de demonstração)

> Projeto pessoal de estudo e portfólio. Não se conecta a nenhuma máquina, e
> todos os dados são simulados. Não use para decidir ajustes numa máquina real.

## O que tem

| Tecla | Tela      | Para que serve                                                   |
| ----- | --------- | ---------------------------------------------------------------- |
| 1     | Turno     | Produção, eventos, alarmes e pendências da passagem de turno     |
| 2     | Processo  | Variáveis por seção, faixa, tendência, malhas e setpoints        |
| 3     | Lab.      | Ensaios por bobina, carta de controle e sensor virtual de tração |
| 4     | Bobinas   | Linha das bobinas, mapa de umidade e rastreabilidade             |
| 5     | Mancais   | Severidade ISO 20816-3, projeção da tendência e mapa 2D          |
| 6     | Rondas    | Leitura de campo comparada com a leitura online                  |
| 7     | Notas     | Quadro de manutenção, com notas sugeridas pela tendência         |
| 8     | Máquina   | Cena 3D navegável, gerada do modelo da máquina                   |
| 9     | Simulação | Cenários, propagação, papel na enroladeira e modo objetivo       |
| —     | Replay    | Os 10 minutos antes de uma quebra de folha, em ordem de desvio   |

## O simulador

- **Modelo:** 28 relações de primeira ordem com tempo morto (FOPDT), com ganho,
  tempo morto e constante de tempo. O simulador usa 23 delas; uma é estimada e a
  tela avisa quando ela entra no resultado.
- **Entradas:** 2 setpoints, 13 atuadores e 1 perturbação. Várias mudanças por
  cenário, cada uma no seu instante.
- **Malhas:** gramatura e umidade final, controle PI em automático ou manual.
- **Saídas:** 12 variáveis, 9 delas propriedades finais do papel.
- **Roda no navegador:** 60 minutos simulados em cerca de 3 ms, então a resposta
  acompanha o controle deslizante e funciona sem API.
- **Modo objetivo:** escolha uma propriedade e um alvo, e o sistema mostra onde
  mexer, quanto e com que efeito colateral.

Os números do processo vêm de `reference/research/` (catálogo de 356 variáveis e
tabela de relações). Cada valor declara a origem: pesquisa, norma ou suposição.

## Estrutura

Monorepo com npm workspaces:

| Pacote             | O que é                                                         |
| ------------------ | --------------------------------------------------------------- |
| `packages/shared`  | Domínio: modelo da máquina, catálogo, relações, motores, regras |
| `apps/api`         | Node.js + Fastify + PostgreSQL: simulação contínua e operação   |
| `apps/web`         | React 19 + Vite + Three.js (React Three Fiber) + Tailwind 4     |
| `tools/scene-bake` | Python + Blender: geometria e luz pré-calculada da cena         |

As regras do domínio ficam em `shared` e valem igual na API e na web.

## Rodando

Node.js 20.19 ou superior.

```bash
npm ci
npm run dev
```

API em `http://127.0.0.1:3333` e web em `http://127.0.0.1:5173`. Sem
`DATABASE_URL`, a API usa o PGlite embutido, sem Docker.

| Script                                  | O que faz                             |
| --------------------------------------- | ------------------------------------- |
| `npm run dev`                           | API e web juntas, em watch            |
| `npm test`                              | Vitest nos três pacotes               |
| `npm run typecheck`                     | `tsc` em cada pacote                  |
| `npm run lint` / `npm run format:check` | ESLint e Prettier                     |
| `npm run build`                         | Build de produção                     |
| `npm run test:e2e -w @mp1/web`          | Playwright (precisa do Chromium)      |
| `npm run capturas -w @mp1/web`          | Gera as capturas em `docs/capturas`   |
| `npm run db:up`                         | PostgreSQL local opcional, via Docker |

## Dados e API

- PostgreSQL comum, sem extensões obrigatórias. PGlite no desenvolvimento e nos
  testes, PostgreSQL gerenciado em produção. Um único repositório de dados roda
  sobre os dois drivers.
- 7 migrations, 21 tabelas e 32 rotas.
- **Historiador:** 321 pontos, relato por exceção e compressão por porta
  oscilante, 7 dias de arquivo.
- **Simulação que sobrevive a um host que dorme:** grade de tempo absoluta,
  ruído calculado por posição e estado gravado. Ao acordar, a API calcula o
  período perdido, até 4 horas.
- **Tempo real:** SSE do servidor para a tela.

### Modo de demonstração

No build, a própria API roda sobre o PGlite e as respostas são gravadas em
`apps/web/public/demo/` (994 arquivos). O site tenta a API por 4 s e, se ela não
responder, usa esses arquivos. Sem API, a tela inicial é a Máquina.

## Origem dos dados

**Nenhuma TAG e nenhuma leitura deste repositório pertence a uma planta real.**
As TAGs imitam o padrão ISA-5.1, mas são fictícias.

O modelo da máquina tem 153 ativos em 10 seções. Das 70 medidas de geometria, 6
foram conferidas em campo; as outras 64 são suposições, listadas por
`assumptions()` em `@mp1/shared`. Um teste impede que uma medida entre sem origem.

Material interno, como fotos e mapa de rolos, não é versionado. Use
`reference/private/`, que está no `.gitignore`.

## Verificação

Em cópia limpa, na revisão de 07/12/2026:

| Verificação           | Resultado                              |
| --------------------- | -------------------------------------- |
| `packages/shared`     | 557 testes                             |
| `apps/api`            | 372 testes, 111 pulados sem PostgreSQL |
| `apps/web`            | 341 testes                             |
| Ponta a ponta         | 220 testes, em 4 larguras de tela      |
| Tipos, lint e formato | limpos                                 |

A interface é verificada em 1280×720, 1366×768, 1440×900 e 1920×1080.

## Limitações

- O modelo não foi validado contra uma máquina real. Os testes provam que o
  código reproduz os parâmetros declarados, não que eles descrevem uma máquina.
- O modelo é linear e vale perto do ponto de operação (75 g/m², 1.250 m/min).
- A classe ISO dos mancais é uma suposição.
- Não há autenticação. A API não deve ser exposta com escrita para terceiros.

## Deploy

| Parte | Onde         | Variáveis                                                      |
| ----- | ------------ | -------------------------------------------------------------- |
| Web   | GitHub Pages | `VITE_API_URL` em Actions Variables (opcional)                 |
| API   | Render       | `DATABASE_URL`, `CORS_ORIGINS`, `HOST`, `PORT`, `SEED_ON_BOOT` |
| Banco | Neon         | String só no host da API, nunca no repositório                 |

Ordem: banco, depois a API (conferir `/health` com `"databaseUp": true`), e só
então `VITE_API_URL`. Sem `VITE_API_URL`, o site funciona em demonstração.

A documentação completa do desenvolvimento, fase a fase, está em
[`docs/progress.md`](docs/progress.md).

## Autor

**Felipe Santos** — eletricista de manutenção industrial em fábrica de papel e
estudante de Engenharia de Software na FIAP.

- GitHub: [felipe-santos-dev](https://github.com/felipe-santos-dev)
- LinkedIn: [felipe-santos-devv](https://www.linkedin.com/in/felipe-santos-devv/)
