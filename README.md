# livro-pdf

Gera **livros, ebooks e manuais em PDF** a partir de arquivos Markdown, com capa, sumário com número de página, gráficos, quadros de gestão, tabelas, código, imagens, glossário e marcadores do PDF.

Vem com um **servidor MCP local**: você pede para uma IA (Claude Code, Claude Desktop, qualquer cliente MCP) escrever um livro sobre um tema, e ela cria a pasta, escreve capítulo por capítulo, confere os problemas e gera o PDF.

A conferência foi pensada para texto escrito por IA: o que o PDF descartaria em silêncio (gráfico com JSON quebrado, imagem que falta, marcador `TODO`) vira um erro explicado, com arquivo e linha, antes de gerar.

| Capa | Sumário | Capítulo |
| --- | --- | --- |
| ![Capa](docs/img/capa.png) | ![Sumário](docs/img/sumario.png) | ![Capítulo com lista, aviso e citação](docs/img/capitulo.png) |

| Tabela e gráfico | Código, fórmula e imagem | Gráfico de Pareto e quadro PDCA |
| --- | --- | --- |
| ![Tabela, aviso e gráfico de barras](docs/img/tabela-grafico.png) | ![Código, fórmula e imagem](docs/img/codigo-imagem.png) | ![Pareto, PDCA e aviso](docs/img/quadros.png) |

> Estas imagens são páginas do livro de exemplo em [`exemplo/`](exemplo). Para regenerá-las: `npm run prints`.

## Sumário

1. [Instalação](#instalação)
2. [Tutorial 1: seu primeiro livro, sem IA](#tutorial-1-seu-primeiro-livro-sem-ia)
3. [Tutorial 2: uma IA escreve o livro (MCP)](#tutorial-2-uma-ia-escreve-o-livro-mcp)
4. [A pasta do livro e o livro.json](#a-pasta-do-livro-e-o-livrojson)
5. [Sintaxe dos capítulos](#sintaxe-dos-capítulos)
6. [Conferência antes de gerar](#conferência-antes-de-gerar)
7. [Testes](#testes)
8. [Usar como biblioteca](#usar-como-biblioteca)
9. [Limites e próximos passos](#limites-e-próximos-passos)

## Instalação

Precisa de **Node 20 ou mais novo**.

```powershell
git clone <endereço deste repositório> livro-pdf
cd livro-pdf
npm install
```

O `npm install` já compila o programa em `dist/` (script `prepare`). Para usar o comando `livro-pdf` de qualquer pasta:

```powershell
npm link
livro-pdf --help
```

Opcional: o **Poppler** (`pdftoppm`) permite a prévia de páginas como imagem (`livro_previa`) e a geração dos prints do README. No Windows ele acompanha o MiKTeX/TeX Live ou `winget install poppler`; no Mac, `brew install poppler`.

## Tutorial 1: seu primeiro livro, sem IA

**1. Crie a pasta do livro.**

```powershell
livro-pdf init meu-manual --titulo "Manual da Equipe" --autor "Maria"
```

Isso cria `meu-manual/livro.json` e `meu-manual/capitulos/01-introducao.md`.

**2. Escreva os capítulos.** Cada capítulo é um arquivo `.md` em `capitulos/`. Crie `capitulos/02-processos.md`:

````markdown
# Nossos processos

Todo pedido passa por **três etapas**: recebimento, produção e entrega.

| Etapa | Responsável | Prazo |
| --- | --- | --- |
| Recebimento | Atendimento | 1 dia |
| Produção | Cozinha | 2 dias |

> [!DICA] Anote o prazo real de cada etapa durante duas semanas antes de prometer prazo ao cliente.

[[GRAFICO {"tipo":"funil","titulo":"Do pedido à entrega","etapas":[{"nome":"Pedidos","valor":100},{"nome":"Produzidos","valor":96},{"nome":"Entregues","valor":93}]}]]
````

**3. Registre o capítulo no `livro.json`** (ou deixe a lista `chapters` vazia: o programa usa os arquivos de `capitulos/` em ordem alfabética, por isso o prefixo `01-`, `02-`):

```json
"chapters": [
  { "file": "01-introducao.md", "area": "Primeira parte" },
  { "file": "02-processos.md",  "area": "Primeira parte" }
]
```

`area` é a parte do livro: agrupa o sumário e define a cor da faixa de cada capítulo.

**4. Confira o texto sem gerar o PDF.**

```powershell
livro-pdf check meu-manual
```

Mostra erros (impedem a geração) e avisos, com arquivo e linha. Veja [a lista de conferências](#conferência-antes-de-gerar).

**5. Gere o PDF.**

```powershell
livro-pdf build meu-manual -o saida/manual.pdf
```

A saída lista cada capítulo com a página em que começa. Se houver erros, o comando para; `--forcar` gera mesmo assim.

Para ver tudo funcionando de uma vez, gere o livro de exemplo: `npm run exemplo` (cria `saida/exemplo.pdf`).

## Tutorial 2: uma IA escreve o livro (MCP)

O servidor MCP roda no **seu computador** e é lançado pelo cliente de IA. Ele não envia nada para a internet: lê e escreve só nas pastas de livro.

### Conectar

**Claude Code** (troque o caminho pelo da sua pasta):

```powershell
claude mcp add livro-pdf -- node "C:\caminho\para\livro-pdf\dist\cli.mjs" mcp
```

Para limitar a IA a uma pasta de livros, defina `LIVRO_PDF_RAIZ`:

```powershell
claude mcp add livro-pdf -e LIVRO_PDF_RAIZ="C:\Users\voce\Livros" -- node "C:\caminho\para\livro-pdf\dist\cli.mjs" mcp
```

**Claude Desktop** (`claude_desktop_config.json`) e outros clientes que usam o mesmo formato:

```json
{
  "mcpServers": {
    "livro-pdf": {
      "command": "node",
      "args": ["C:\\caminho\\para\\livro-pdf\\dist\\cli.mjs", "mcp"],
      "env": { "LIVRO_PDF_RAIZ": "C:\\Users\\voce\\Livros" }
    }
  }
}
```

Reinicie o cliente. As ferramentas aparecem com o prefixo `livro_`.

### Pedir o livro

Um pedido que funciona bem:

> Use o livro-pdf para criar um manual de 6 capítulos sobre **primeiros socorros em casa**, para leigos, na pasta `primeiros-socorros`. Leia o guia primeiro, planeje o sumário antes de escrever, escreva um capítulo por vez e corrija todos os problemas que a conferência apontar. No fim, gere o PDF e me mostre a primeira página do capítulo 3.

O caminho que a IA percorre:

1. `livro_guia` → lê a sintaxe, os gráficos e quadros disponíveis e as regras de qualidade.
2. `livro_criar` → cria a pasta.
3. `livro_salvar_capitulo` (uma vez por capítulo) → a resposta já traz os problemas do capítulo; ela corrige e salva de novo.
4. `livro_configurar` → capa, cores, glossário.
5. `livro_conferir` → confere o livro todo.
6. `livro_gerar` → gera o PDF. `livro_previa` → devolve uma página como imagem para ela conferir o visual.

### As ferramentas

| Ferramenta | O que faz |
| --- | --- |
| `livro_guia` | Devolve o guia de escrita. A IA deve ler antes de começar. |
| `livro_criar` | Cria um livro novo (recusa se a pasta já tiver um). |
| `livro_listar` | Dados do livro e lista de capítulos com contagem de palavras. |
| `livro_salvar_capitulo` | Cria ou substitui um capítulo e devolve a conferência dele. |
| `livro_ler_capitulo` | Lê o Markdown de um capítulo, para revisar. |
| `livro_remover_capitulo` | Tira um capítulo do livro (o arquivo fica, a menos que se peça para apagar). |
| `livro_ordenar` | Define a nova ordem dos capítulos. |
| `livro_configurar` | Título, autor, capa, tamanho de página, cores, glossário. |
| `livro_conferir` | Confere o livro todo sem gerar o PDF. |
| `livro_gerar` | Gera o PDF. Bloqueia se houver erros, salvo `forcar`. |
| `livro_previa` | Uma página do PDF como imagem PNG (precisa do Poppler). |

### Segurança

- Nomes de capítulo só aceitam arquivos `.md` dentro de `capitulos/`: `../`, subpastas e caminhos absolutos são recusados.
- Imagens só são lidas de dentro da pasta do livro.
- Com `LIVRO_PDF_RAIZ`, nenhuma ferramenta aceita pasta (nem saída de PDF) fora dela.
- O servidor não faz chamadas de rede.

## A pasta do livro e o livro.json

```text
meu-livro/
  livro.json          título, tema, ordem dos capítulos, glossário
  capitulos/          um .md por capítulo
  imagens/            figuras e a capa (PNG ou JPG)
  saida/              PDFs gerados (padrão)
```

Todos os campos do `livro.json` (só `title` é obrigatório):

| Campo | O que é | Padrão |
| --- | --- | --- |
| `title`, `subtitle`, `author` | Capa e metadados do PDF | |
| `kicker` | Texto pequeno acima do título na capa | |
| `date`, `version` | Aparecem na capa | |
| `pageSize` | `A4`, `A5` ou `LETTER` | `A4` |
| `cover` | Imagem da capa (arquivo em `imagens/`) | sem imagem |
| `toc` | Gera o sumário com páginas | `true` |
| `footer` | Texto do rodapé antes do número da página | o título |
| `disclaimer` | Aviso no fim do sumário | |
| `language` | Idioma gravado no PDF | `pt-BR` |
| `theme.bands` | Paleta das partes do livro, `#RRGGBB` | dourado e verde primeiro |
| `theme.coverBg`, `theme.coverFg` | Fundo e texto da capa | escuro e branco |
| `theme.fontSize` | Tamanho do texto, de 8 a 14 | `10.5` |
| `chapters` | Lista de `{ file, title?, area? }` | arquivos de `capitulos/` em ordem |
| `glossary` | Lista de `{ term, meaning }`: vira uma página de glossário | vazio |

O título do capítulo vem, nesta ordem, de: `title` no `livro.json` → `titulo:` no cabeçalho do arquivo → primeiro `#` do texto → nome do arquivo. Um cabeçalho opcional no topo do `.md`:

```markdown
---
titulo: Meu capítulo
area: Parte II
---
```

## Sintaxe dos capítulos

Markdown comum, mais alguns blocos próprios.

| Recurso | Como escrever |
| --- | --- |
| Títulos | `##`, `###`, `####` (o `#` é o título do capítulo) |
| Ênfase e link | `**negrito**`, `*itálico*`, `` `código` ``, `[texto](https://...)`, e-mails e endereços soltos viram link |
| Listas | `-` ou `1.`; sublistas recuadas com 2 espaços (até 4 níveis) |
| Tabela | `\| A \| B \|` com a linha `\|---\|---\|`; colunas ganham largura pelo conteúdo |
| Citação | `> texto` |
| Aviso | `> [!NOTA] texto`, `> [!DICA]`, `> [!ATENCAO]`, `> [!IMPORTANTE]` (também vale `NOTE`, `TIP`, `WARNING`) |
| Código | cerca de três crases com a linguagem; o conteúdo não é interpretado e a indentação é preservada |
| Fórmula | `$$ lucro = receita - custo $$` (LaTeX simples como `\frac` é convertido em texto) |
| Imagem | `![Legenda](arquivo.png)` sozinha na linha; o arquivo fica em `imagens/` |
| Quebra de página | `<!-- pagebreak -->` |

### Gráficos

Uma linha com JSON válido, numa linha só. Se o JSON estiver fora do formato, o gráfico **não aparece** e a conferência acusa o erro com a linha.

| Tipo | Exemplo |
| --- | --- |
| `pareto` | `[[GRAFICO {"tipo":"pareto","titulo":"Causas","unidade":"%","itens":[{"nome":"A","valor":40},{"nome":"B","valor":25},{"nome":"C","valor":10}]}]]` |
| `barras` | `[[GRAFICO {"tipo":"barras","titulo":"Vendas","unidade":"R$","meta":{"valor":50,"rotulo":"meta"},"itens":[{"nome":"Jan","valor":30}]}]]` |
| `funil` | `[[GRAFICO {"tipo":"funil","titulo":"Funil","etapas":[{"nome":"Contatos","valor":100},{"nome":"Vendas","valor":10}]}]]` |
| `risco` | `[[GRAFICO {"tipo":"risco","titulo":"Riscos","itens":[{"nome":"Fornecedor","prob":3,"impacto":5}]}]]` |
| `quadrantes` | `[[GRAFICO {"tipo":"quadrantes","titulo":"Prioridades","caixas":[{"titulo":"Já","itens":["a"]},{"titulo":"Depois","itens":["b"]}]}]]` |
| `sipoc` | `[[GRAFICO {"tipo":"sipoc","titulo":"Processo","fornecedores":["x"],"entradas":["y"],"processo":["1","2","3"],"saidas":["z"],"clientes":["w"]}]]` |
| `linha_do_tempo` | `[[GRAFICO {"tipo":"linha_do_tempo","titulo":"Plano","fases":[{"nome":"30 dias","itens":["a"]},{"nome":"60 dias","itens":["b"]}]}]]` |

Dados que são só exemplo: marque `"estimado":true` e explique na `"nota"`.

### Quadros de ferramentas de gestão

Quadros prontos para métodos conhecidos. Você manda só os itens; o texto "como usar" de cada método é escrito pelo sistema. Os tipos: `swot`, `tows`, `5w2h`, `eisenhower`, `pomodoro`, `pdca`, `kanban`, `okr`, `5s`, `bcg`, `design_thinking`, `ishikawa`, `raci` e `rotina`.

```text
[[QUADRO {"tipo":"swot","forcas":["..."],"fraquezas":["..."],"oportunidades":["..."],"ameacas":["..."]}]]
```

O formato exato de cada um está em `livro_guia` (gerado do código, então nunca fica desatualizado). `{"tipo":"swot","modelo":true}` desenha o quadro em branco para o leitor preencher.

### Fonte e símbolos

O PDF usa a fonte padrão (Helvetica, com acentos do português). Emojis, setas Unicode (`→` vira `->`) e símbolos matemáticos (`≥` vira `>=`) são trocados por equivalentes ASCII; o que não tem troca sai como `?` e a conferência avisa.

## Conferência antes de gerar

`livro-pdf check`, `livro_conferir` e a geração rodam as mesmas regras. **Erro** impede a geração; **aviso** só informa.

| Código | Nível | O que acusa |
| --- | --- | --- |
| `vazio` | erro | capítulo sem texto |
| `marcador` | erro / aviso | `TODO`, `FIXME`, `XXX`, `a definir`, lorem ipsum (erro); `[Nome]`, `[data]` (aviso) |
| `grafico`, `quadro` | erro | JSON quebrado ou fora do formato (o PDF descartaria em silêncio) |
| `imagem` | erro | arquivo não encontrado, fora da pasta ou que não é PNG/JPG |
| `cerca` | erro | bloco de código aberto e nunca fechado |
| `capa`, `sem-capitulos`, `glossario` | erro | problemas do `livro.json` |
| `curto` | aviso | capítulo com menos de 40 palavras |
| `tabela` | aviso | sem linha separadora, colunas desiguais, mais de 6 colunas |
| `titulo`, `titulo-repetido` | aviso | pulo de nível; dois capítulos com o mesmo título |
| `caractere` | aviso | símbolo que a fonte não desenha |
| `html`, `link`, `latex` | aviso | HTML cru, link com endereço não suportado, LaTeX que sobrou |
| `cortado`, `repeticao` | aviso | texto que termina no meio da frase; mesma linha repetida |
| `paginas-vazias` | aviso | depois de gerar: muitas páginas para poucas palavras (página quase vazia) |

## Testes

```powershell
npm test            # 56 testes, cerca de 40 s
npm run typecheck
```

O que está coberto:

- **Parser** (`tests/blocos.test.ts`): cada tipo de bloco, listas aninhadas, código com indentação, avisos, LaTeX, JSON quebrado, e um **teste de fuzz** com 400 entradas aleatórias que nunca podem lançar erro.
- **Conferência** (`tests/lint.test.ts`): cada código da tabela acima, em caso positivo e negativo (inclusive "todo" em português, que não pode virar erro).
- **Livro em disco** (`tests/book.test.ts`): criar, salvar, reordenar, remover, títulos, `livro.json` inválido, e nomes de arquivo perigosos.
- **Gráficos e quadros** (`tests/graficos-quadros.test.ts`): todo exemplo que o guia ensina à IA passa no parser, então o guia não pode ficar desatualizado.
- **PDF de verdade** (`tests/pdf.test.ts`): gera PDFs e confere cabeçalho, número de páginas, título, idioma, **marcadores apontando para a página certa**, A4/A5/Letter, PNG e JPG, sumário de 2+ páginas (70 capítulos), todos os quadros em três tamanhos, e um teste de estresse (palavra de 3000 letras, tabela de 8 colunas, 300 itens, unicode estranho, código de 2000 colunas).
- **MCP** (`tests/mcp.test.ts`): sobe o servidor como processo e conversa como uma IA: fluxo completo, erros devolvidos como resposta, `../` recusado, `LIVRO_PDF_RAIZ` respeitado.
- **CLI** (`tests/cli.test.ts`): `init`, `check`, `build`, códigos de saída.

## Usar como biblioteca

```ts
import { buildBook, lintBook, loadBook } from "./src/index.ts";

const issues = lintBook(loadBook("meu-manual"));
const { pdf, pages, chapters } = await buildBook("meu-manual", { output: "saida/manual.pdf" });
```

`buildBook` lança `BuildError` (com `issues`) quando há erros; passe `{ force: true }` para ignorá-los.

## Limites e próximos passos

Limites conhecidos:

- Fonte única (Helvetica): sem símbolos fora do Latin-1/WinAnsi, sem alfabetos não latinos.
- A conferência de "página quase vazia" é por densidade de palavras, não por medida do layout. Não há comparação visual de imagens.
- Imagem só sozinha na linha, só PNG/JPG; sem notas de rodapé nem índice remissivo.
- Os quadros de gestão têm vocabulário de empresas (SWOT, 5W2H, OKR...); servem a livros de gestão, não a todo tema.

Próximos passos sugeridos:

1. Fontes próprias embutidas (resolve símbolos e abre outros idiomas).
2. Sumário clicável e referências cruzadas entre capítulos.
3. Testes visuais: comparar páginas renderizadas com imagens de referência.
4. Saída em EPUB a partir dos mesmos blocos.
5. Temas prontos (`tema: "tecnico"`, `"ebook"`) e formatos de livro (6x9 polegadas).
