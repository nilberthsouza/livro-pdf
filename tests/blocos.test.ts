import { test } from "node:test";
import assert from "node:assert/strict";
import { dropRepeatedTitle, parseBlocks } from "../src/core/blocks.ts";
import { cleanLatex } from "../src/core/latex.ts";
import { sanitize, toDrawable, unsupportedChars } from "../src/core/sanitize.ts";

const kinds = (md: string) => parseBlocks(md).map((b) => b.t);

test("sanitize troca o que a fonte não tem e toDrawable nunca deixa caractere sem fonte", () => {
  assert.equal(sanitize("a → b × c ÷ d ≥ e ≤ f ≈ g"), "a -> b x c / d >= e <= f ~ g");
  assert.equal(sanitize("“oi” ‘x’ ✓ 🚀 fim"), "\"oi\" 'x' (ok)  fim");
  assert.deepEqual(unsupportedChars("preço € ação π 漢"), ["π", "漢"]);
  assert.equal(toDrawable("raio π"), "raio ?");
  assert.equal(toDrawable("ação — tudo é bom ™"), "ação — tudo é bom ™");
});

test("títulos, parágrafos e listas, inclusive aninhadas", () => {
  const b = parseBlocks("## Título **forte**\n\nLinha um\nlinha dois\n\n- item a\n  - filho\n    - neto\n1. primeiro\n2) segundo");
  assert.deepEqual(b[0], { t: "h", level: 2, text: "Título forte" });
  assert.deepEqual(b[1], { t: "p", text: "Linha um linha dois" });
  const li = b.filter((x) => x.t === "li") as Extract<(typeof b)[number], { t: "li" }>[];
  assert.deepEqual(li.map((x) => x.level), [0, 1, 2, 0, 0]);
  assert.equal(li[3].ordered, true);
  assert.equal(li[3].n, 1);
});

test("bloco de código não é interpretado e preserva a indentação", () => {
  const b = parseBlocks("Antes\n\n```python\ndef f(x):\n    return [[GRAFICO {}]] # **nada**\n```\n\nDepois");
  assert.deepEqual(b.map((x) => x.t), ["p", "code", "p"]);
  const code = b[1] as Extract<(typeof b)[number], { t: "code" }>;
  assert.equal(code.lang, "python");
  assert.equal(code.lines[1], "    return [[GRAFICO {}]] # **nada**");
});

test("cerca de código sem fechar vai até o fim, sem lançar erro", () => {
  assert.deepEqual(kinds("```js\nlet a = 1;\nmais"), ["code"]);
});

test("citação, avisos (português e inglês) e quebra de página", () => {
  const b = parseBlocks("> citação simples\n> segunda linha\n\n> [!DICA] use com calma\n\n> [!WARNING]\n> cuidado\n\n<!-- pagebreak -->");
  assert.deepEqual(b.map((x) => x.t), ["quote", "callout", "callout", "pagebreak"]);
  assert.equal((b[0] as { text: string }).text, "citação simples segunda linha");
  assert.deepEqual([(b[1] as { kind: string }).kind, (b[2] as { kind: string }).kind], ["dica", "atencao"]);
});

test("imagem sozinha na linha vira bloco; no meio do texto continua texto", () => {
  const b = parseBlocks("![Legenda aqui](fig.png)\n\nVeja ![x](a.png) no meio");
  assert.deepEqual(b[0], { t: "image", alt: "Legenda aqui", src: "fig.png" });
  assert.equal(b[1].t, "p");
});

test("tabela ignora o separador, aceita \\| na célula e <br>", () => {
  const b = parseBlocks("| A | B |\n|---|:--:|\n| 1 \\| 2 | x<br>y |");
  assert.equal(b.length, 1);
  assert.equal((b[0] as { rows: string[][] }).rows[1][0], "1 | 2");
});

test("fórmula em LaTeX vira fórmula em texto simples", () => {
  const b = parseBlocks("Antes.\n\\[ \\text{Vendas} = \\frac{\\text{Custo}}{\\text{Margem}} \\]\nDepois.\n\n$$ lucro = receita - custo $$");
  assert.equal(b.filter((x) => x.t === "formula").length, 2);
  assert.ok(!JSON.stringify(b).includes("\\\\"));
  assert.equal(cleanLatex("sem latex"), "sem latex");
});

test("gráfico e quadro com JSON inválido somem, nunca aparecem crus", () => {
  const b = parseBlocks("Antes\n[[GRAFICO {quebrado}]]\n[[QUADRO {\"tipo\":\"nao-existe\"}]]\nDepois");
  assert.ok(!JSON.stringify(b).match(/GRAFICO|QUADRO/));
  assert.deepEqual(b.map((x) => x.t), ["p", "p"]); // só "Antes" e "Depois" sobram
});

test("gráfico válido vira bloco", () => {
  const b = parseBlocks('[[GRAFICO {"tipo":"barras","titulo":"T","itens":[{"nome":"a","valor":1}]}]]');
  assert.deepEqual(b.map((x) => x.t), ["chart"]);
});

test("separador --- não gera bloco e texto vazio gera lista vazia", () => {
  assert.deepEqual(parseBlocks("---"), []);
  assert.deepEqual(parseBlocks(""), []);
});

test("dropRepeatedTitle tira só o primeiro título repetido", () => {
  const titles = ["Quem é o seu cliente", "Sua oferta"];
  assert.equal(dropRepeatedTitle("## Capítulo 1: Quem é o seu cliente\n\nTexto.", titles[0], titles), "Texto.");
  assert.equal(dropRepeatedTitle("# Sua oferta\nTexto.", titles[0], titles), "Texto.");
  const keep = "## Resumo do capítulo\n\nTexto.";
  assert.equal(dropRepeatedTitle(keep, titles[0], titles), keep);
});

test("o parser nunca lança erro com entrada estranha (fuzz com semente fixa)", () => {
  let seed = 42;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const pieces = ["#", "## ", "- ", "  - ", "1. ", "> ", "> [!NOTA] ", "|", "| a | b |", "|---|", "```", "~~~js", "[[GRAFICO ", "[[QUADRO {", "]]", "{", "}", "![", "](x.png)", "$$", "\\[", "\\frac{", "<br>", "\t", "\u0000", "漢字", "😀", "**", "`", "\n", "\n\n", "palavra ", "x".repeat(300)];
  for (let n = 0; n < 400; n++) {
    let md = "";
    for (let k = 0, len = 1 + Math.floor(rnd() * 40); k < len; k++) md += pieces[Math.floor(rnd() * pieces.length)];
    assert.doesNotThrow(() => parseBlocks(md), JSON.stringify(md));
  }
});
