# livro-pdf: guia para quem altera este repositório

Gerador de livros em PDF a partir de Markdown + servidor MCP. Leia o `README.md` primeiro.

## Mapa

- `src/core/`: parser (`blocks.ts`), modelo do livro em disco (`book.ts`), conferência (`lint.ts`), gráficos e quadros (`chartSpec.ts`, `frameSpec.ts`: módulos puros, sem React). `charts.tsx` e `frames.tsx` os desenham.
- `src/pdf/`: desenho (`render.tsx`, `documents.tsx`), montagem (`build.tsx`, `merge.ts`: junta, numera, marcadores).
- `src/mcp/`: servidor MCP (`server.ts`) e o guia que a IA lê (`guide.ts`, gerado a partir do registro de quadros).
- `src/cli.ts`, `src/index.ts`: linha de comando e API pública.
- `exemplo/`: livro de vitrine. **Precisa gerar sem avisos** (há teste).
- `scripts/build.mjs` empacota em `dist/`; `scripts/prints.mjs` refaz as imagens do README.

## Regras

- Rode `npm test` e `npm run typecheck` antes de qualquer commit.
- Formato novo de gráfico ou quadro: atualizar `guide.ts`; o teste `graficos-quadros` falha se o guia ensinar sintaxe que o parser recusa.
- Bloco novo no Markdown: parser em `blocks.ts`, desenho em `render.tsx`, regra em `lint.ts` se puder dar errado em silêncio, e teste nos três.
- Quebra de página só funciona em filhos diretos do `<Page>`: `Blocks` devolve um fragmento de propósito.
- O `@react-pdf/renderer` não hifeniza (registrado em `documents.tsx`) e só tem as fontes padrão: todo texto que vai ao PDF passa por `toDrawable`.
- Caminhos vindos da IA nunca saem da pasta do livro: use `safeChapterFile` e `resolveAsset`.
- Texto de interface e mensagens em português do Brasil.
