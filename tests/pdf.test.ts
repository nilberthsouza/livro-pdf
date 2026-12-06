import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PDFDocument } from "pdf-lib";
import { buildBook, BuildError, inspectPdf, saveChapter, scaffoldBook } from "../src/index.ts";
import { FRAMES, FRAME_TYPES } from "../src/core/frameSpec.ts";
import { CHARTS } from "../src/mcp/guide.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "lp-pdf-"));
const novo = (opts: Parameters<typeof scaffoldBook>[1] = { title: "Livro de teste", author: "Autora" }) => {
  const d = path.join(tmp(), "livro");
  scaffoldBook(d, opts);
  return d;
};
const prosa = (n: number) => Array.from({ length: n }, (_, i) => `Frase ${i} deste capítulo, com acentuação, ação e coração, para ocupar espaço de verdade.`).join(" ");
const isPdf = (b: Buffer) => b.subarray(0, 5).toString() === "%PDF-";

test("o livro de exemplo gera um PDF completo: metadados, páginas e marcadores certos", async () => {
  const r = await buildBook(path.join(here, "..", "exemplo"));
  assert.ok(isPdf(r.pdf));
  assert.equal(r.chapters.length, 5);
  const info = await inspectPdf(r.pdf);
  assert.equal(info.pages, r.pages);
  assert.equal(info.title, "Café em Casa");
  assert.equal(info.language, "pt-BR");
  // um marcador por capítulo + glossário, cada um na primeira página do capítulo
  assert.deepEqual(info.bookmarkPages, [...r.chapters.map((c) => c.firstPage), info.pages]);
  // capa + sumário + capítulos + glossário
  assert.equal(r.pages, 1 + 1 + r.chapters.reduce((n, c) => n + c.pages, 0) + 1);
  assert.equal(r.issues.filter((i) => i.level === "erro").length, 0);
});

test("o exemplo não tem avisos nem erros (o livro de vitrine precisa estar limpo)", async () => {
  const r = await buildBook(path.join(here, "..", "exemplo"));
  assert.deepEqual(r.issues, []);
});

test("grava o arquivo quando recebe saída e cria a pasta", async () => {
  const d = novo();
  const out = path.join(tmp(), "a", "b", "livro.pdf");
  const r = await buildBook(d, { output: out });
  assert.equal(r.output, out);
  assert.ok(isPdf(fs.readFileSync(out)));
});

test("todo quadro (amostra, em branco e no tamanho máximo) e todo gráfico do guia desenham sem erro", async () => {
  const d = novo();
  const big = (v: unknown): unknown => (typeof v === "string" ? (v.length > 8 ? "texto muito comprido ".repeat(15) : v) : Array.isArray(v) ? [...v, ...v, ...v].map(big) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === "tipo" ? x : big(x)])) : v);
  const md = [
    ...FRAME_TYPES().flatMap((t) => [`## ${t}`, `[[QUADRO ${JSON.stringify(FRAMES[t].sample)}]]`, `[[QUADRO ${JSON.stringify({ tipo: t, modelo: true })}]]`, `[[QUADRO ${JSON.stringify(big(FRAMES[t].sample))}]]`]),
    ...CHARTS.map(([, ex]) => `[[GRAFICO ${ex}]]`)
  ].join("\n\n");
  saveChapter(d, { file: "02-quadros.md", markdown: `# Quadros e gráficos\n\n${prosa(10)}\n\n${md}\n\n${prosa(10)}.` });
  const r = await buildBook(d);
  assert.ok(isPdf(r.pdf));
  assert.ok(r.chapters[1].pages >= FRAME_TYPES().length / 4);
});

test("tamanhos de página A5 e Letter", async () => {
  for (const [tamanho, w, h] of [["A5", 419.53, 595.28], ["LETTER", 612, 792], ["A4", 595.28, 841.89]] as const) {
    const d = novo({ title: "T", pageSize: tamanho });
    saveChapter(d, { file: "02-x.md", markdown: `# X\n\n${prosa(40)}\n\n| a | b | c |\n|---|---|---|\n| 1 | 2 | 3 |\n\n\`\`\`\n${"y".repeat(500)}\n\`\`\`` });
    const doc = await PDFDocument.load((await buildBook(d)).pdf);
    const { width, height } = doc.getPage(1).getSize();
    assert.ok(Math.abs(width - w) < 0.1 && Math.abs(height - h) < 0.1, `${tamanho}: ${width}x${height}`);
  }
});

test("imagens PNG e JPG entram no PDF; arquivo que falta bloqueia a geração", async () => {
  const d = novo();
  fs.copyFileSync(path.join(here, "..", "exemplo", "imagens", "fluxo.png"), path.join(d, "imagens", "fluxo.png"));
  fs.copyFileSync(path.join(here, "fixtures", "foto.jpg"), path.join(d, "imagens", "foto.jpg"));
  saveChapter(d, { file: "02-img.md", markdown: `# Imagens\n\n${prosa(8)}\n\n![PNG](fluxo.png)\n\n![JPG](foto.jpg)\n\n${prosa(8)}.` });
  const com = await buildBook(d);
  const sem = await buildBook(novo());
  assert.ok(com.pdf.length > sem.pdf.length + 5000, "o PDF com imagens deveria ser bem maior");
  saveChapter(d, { file: "03-falta.md", markdown: `# Falta\n\n${prosa(8)}\n\n![x](nao-existe.png)` });
  await assert.rejects(() => buildBook(d), (e: unknown) => e instanceof BuildError && e.issues.some((i) => i.code === "imagem"));
});

test("erros de conferência bloqueiam; forcar gera mesmo assim", async () => {
  const d = novo();
  saveChapter(d, { file: "02-ruim.md", markdown: `# Ruim\n\n${prosa(8)}\n\nTODO escrever o resto\n\n[[GRAFICO {"tipo":"pareto"}]]` });
  await assert.rejects(() => buildBook(d), BuildError);
  const r = await buildBook(d, { force: true });
  assert.ok(isPdf(r.pdf));
  assert.ok(r.issues.some((i) => i.code === "marcador"));
});

test("sumário de várias páginas: 70 capítulos, números de página e marcadores coerentes", async () => {
  const d = novo();
  for (let i = 2; i <= 70; i++) saveChapter(d, { file: `${String(i).padStart(2, "0")}-c.md`, markdown: `# Capítulo número ${i} com um título razoavelmente comprido\n\n${prosa(6)}`, area: `Parte ${Math.ceil(i / 10)}` });
  const r = await buildBook(d);
  const info = await inspectPdf(r.pdf);
  assert.equal(info.bookmarkPages.length, 70);
  assert.deepEqual(info.bookmarkPages, r.chapters.map((c) => c.firstPage));
  const tocPages = info.pages - r.chapters.reduce((n, c) => n + c.pages, 0) - 1;
  assert.ok(tocPages >= 2, `sumário deveria ter 2+ páginas, tem ${tocPages}`);
  assert.equal(r.chapters[0].firstPage, 2 + tocPages);
});

test("sumário desligado: sem página de sumário", async () => {
  const d = novo();
  const cfg = JSON.parse(fs.readFileSync(path.join(d, "livro.json"), "utf8"));
  cfg.toc = false;
  fs.writeFileSync(path.join(d, "livro.json"), JSON.stringify(cfg));
  const r = await buildBook(d);
  assert.equal(r.chapters[0].firstPage, 2);
});

test("estresse: palavra enorme, tabela larga, 300 itens, 6 níveis de lista, unicode estranho, linhas de código gigantes", async () => {
  const d = novo();
  const wide = `| ${Array.from({ length: 8 }, (_, i) => `Coluna ${i}`).join(" | ")} |\n|${"---|".repeat(8)}\n${Array.from({ length: 30 }, (_, r) => `| ${Array.from({ length: 8 }, (_, c) => `célula ${r}-${c} ${"texto ".repeat(c)}`).join(" | ")} |`).join("\n")}`;
  const md = [
    "# Estresse",
    "x".repeat(3000),
    wide,
    Array.from({ length: 300 }, (_, i) => `- item ${i} com texto`).join("\n"),
    "- a\n  - b\n    - c\n      - d\n        - e\n          - f\n            - g",
    "漢字 😀 π ∑ ✓ → ← ≈ \u0000 ​ ‮ texto depois",
    "```\n" + "z".repeat(2000) + "\n" + Array.from({ length: 200 }, (_, i) => `    linha ${i}`).join("\n") + "\n```",
    "$$ " + "a + ".repeat(200) + "b $$",
    "> [!NOTA] " + "aviso comprido ".repeat(80),
    prosa(300)
  ].join("\n\n");
  saveChapter(d, { file: "02-estresse.md", markdown: md });
  const r = await buildBook(d, { force: true });
  assert.ok(isPdf(r.pdf));
  assert.ok(r.pages > 5);
});

test("a conferência de densidade acusa capítulo com página quase vazia", async () => {
  const d = novo();
  saveChapter(d, { file: "02-vazio.md", markdown: `# Vazio\n\n${prosa(3)}\n\n<!-- pagebreak -->\n\n${prosa(1)}\n\n<!-- pagebreak -->\n\n${prosa(1)}` });
  const r = await buildBook(d);
  assert.ok(r.issues.some((i) => i.code === "paginas-vazias" && i.file === "02-vazio.md"));
});
