import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { BookError, loadBook, parseFrontMatter, removeChapter, reorderChapters, resolveAsset, safeChapterFile, saveChapter, scaffoldBook } from "../src/core/book.ts";
import { lintBook } from "../src/core/lint.ts";

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "lp-book-"));

test("criar livro: cria arquivos, recusa duplicar", () => {
  const d = path.join(tmp(), "meu");
  const b = scaffoldBook(d, { title: "Meu Livro", author: "Eu" });
  assert.equal(b.chapters.length, 1);
  assert.equal(b.config.pageSize, "A4");
  assert.ok(fs.existsSync(path.join(d, "capitulos", "01-introducao.md")));
  assert.throws(() => scaffoldBook(d, { title: "Outro" }), BookError);
});

test("salvar, substituir, posicionar, reordenar e remover capítulos", () => {
  const d = path.join(tmp(), "l");
  scaffoldBook(d, { title: "L" });
  saveChapter(d, { file: "02-b.md", markdown: "# Segundo\n\ntexto", area: "Parte II" });
  saveChapter(d, { file: "00-a.md", markdown: "# Zero\n\ntexto", position: 1 });
  assert.deepEqual(loadBook(d).chapters.map((c) => c.file), ["00-a.md", "01-introducao.md", "02-b.md"]);
  saveChapter(d, { file: "02-b.md", markdown: "# Segundo v2\n\ntexto" }); // substituir não duplica
  const b = loadBook(d);
  assert.equal(b.chapters.length, 3);
  assert.equal(b.chapters[2].title, "Segundo v2");
  assert.equal(b.chapters[2].area, "Parte II");
  reorderChapters(d, ["02-b.md", "00-a.md", "01-introducao.md"]);
  assert.equal(loadBook(d).chapters[0].file, "02-b.md");
  assert.throws(() => reorderChapters(d, ["02-b.md"]), BookError);
  assert.throws(() => reorderChapters(d, ["02-b.md", "02-b.md", "00-a.md"]), BookError);
  removeChapter(d, "00-a.md");
  assert.equal(loadBook(d).chapters.length, 2);
  assert.ok(fs.existsSync(path.join(d, "capitulos", "00-a.md")));
  removeChapter(d, "02-b.md", true);
  assert.ok(!fs.existsSync(path.join(d, "capitulos", "02-b.md")));
  assert.throws(() => removeChapter(d, "nao-existe.md"), BookError);
});

test("nome de arquivo: sem pastas, sem .., só .md", () => {
  for (const ruim of ["../x.md", "a/b.md", "a\\b.md", "x.txt", "", "..md", "/etc/passwd.md", "a..b.md"]) assert.throws(() => safeChapterFile(ruim), BookError, ruim);
  assert.equal(safeChapterFile("03-mercado e preço.md"), "03-mercado e preço.md");
});

test("o título vem de: livro.json, cabeçalho do arquivo, primeiro # ou nome do arquivo", () => {
  const d = path.join(tmp(), "l");
  scaffoldBook(d, { title: "L" });
  saveChapter(d, { file: "02-a.md", markdown: "---\ntitulo: Do cabeçalho\narea: Parte X\n---\n\ncorpo" });
  saveChapter(d, { file: "03-b.md", markdown: "sem título algum aqui" });
  saveChapter(d, { file: "04-c.md", markdown: "# Do primeiro título\n\ncorpo", title: "Do livro.json" });
  const t = loadBook(d).chapters.map((c) => [c.title, c.area]);
  assert.deepEqual(t.slice(1), [["Do cabeçalho", "Parte X"], ["B", "Capítulos"], ["Do livro.json", "Capítulos"]]);
  assert.deepEqual(parseFrontMatter("sem cabeçalho").meta, {});
});

test("sem lista de capítulos no livro.json, usa capitulos/ em ordem numérica", () => {
  const d = path.join(tmp(), "l");
  scaffoldBook(d, { title: "L" });
  const cfg = JSON.parse(fs.readFileSync(path.join(d, "livro.json"), "utf8"));
  cfg.chapters = [];
  fs.writeFileSync(path.join(d, "livro.json"), JSON.stringify(cfg));
  for (const n of ["10-j.md", "03-b.md", "02-a.md"]) fs.writeFileSync(path.join(d, "capitulos", n), `# ${n}\n\ntexto`);
  assert.deepEqual(loadBook(d).chapters.map((c) => c.file), ["01-introducao.md", "02-a.md", "03-b.md", "10-j.md"]);
});

test("livro.json inválido dá mensagem clara; capítulo registrado sem arquivo também", () => {
  const d = path.join(tmp(), "l");
  scaffoldBook(d, { title: "L" });
  fs.writeFileSync(path.join(d, "livro.json"), "{ nao e json");
  assert.throws(() => loadBook(d), /JSON válido/);
  fs.writeFileSync(path.join(d, "livro.json"), JSON.stringify({ title: "L", theme: { bands: ["vermelho"] } }));
  assert.throws(() => loadBook(d), /#RRGGBB/);
  fs.writeFileSync(path.join(d, "livro.json"), JSON.stringify({ title: "L", chapters: [{ file: "fantasma.md" }] }));
  assert.throws(() => loadBook(d), /não existe/);
  assert.throws(() => loadBook(path.join(tmp(), "vazio")), /não achei livro\.json/);
});

test("resolveAsset não sai da pasta do livro", () => {
  const d = path.join(tmp(), "l");
  scaffoldBook(d, { title: "L" });
  fs.writeFileSync(path.join(d, "imagens", "a.png"), "x");
  fs.writeFileSync(path.join(path.dirname(d), "fora.png"), "x");
  assert.ok(resolveAsset(d, "a.png"));
  assert.equal(resolveAsset(d, "../fora.png"), null);
  assert.equal(resolveAsset(d, path.join(path.dirname(d), "fora.png")), null);
});

test("lintBook: sem capítulos, capa que falta e títulos repetidos", () => {
  const d = path.join(tmp(), "l");
  scaffoldBook(d, { title: "L" });
  saveChapter(d, { file: "02-x.md", markdown: "# Introdução\n\ntexto" });
  const cfg = JSON.parse(fs.readFileSync(path.join(d, "livro.json"), "utf8"));
  cfg.cover = "nao-tem.png";
  fs.writeFileSync(path.join(d, "livro.json"), JSON.stringify(cfg));
  const codes = lintBook(loadBook(d)).map((i) => i.code);
  assert.ok(codes.includes("capa"));
  assert.ok(codes.includes("titulo-repetido"));
});
