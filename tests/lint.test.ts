import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { lintMarkdown } from "../src/core/lint.ts";

const codes = (md: string, dir?: string) => lintMarkdown(md, "c.md", dir).map((i) => `${i.level}:${i.code}`);
const filler = Array.from({ length: 30 }, (_, i) => `Frase número ${i} do capítulo de teste com palavras suficientes.`).join(" ");

test("capítulo bom não tem problema", () => {
  assert.deepEqual(codes(`# Título\n\n${filler}\n\n## Parte\n\n${filler}.`), []);
});

test("capítulo vazio é erro e curto é aviso", () => {
  assert.deepEqual(codes("  \n"), ["erro:vazio"]);
  assert.ok(codes("# T\n\nPouca coisa.").includes("aviso:curto"));
});

test("marcadores sem preencher: TODO em maiúsculas e [Nome]; 'todo' em português não conta", () => {
  assert.ok(codes(`${filler}\n\nTODO escrever isto`).includes("erro:marcador"));
  assert.ok(codes(`${filler}\n\nOlá [Nome do cliente], tudo bem?`).includes("aviso:marcador"));
  assert.ok(codes(`${filler}\n\nTodo mundo sabe que todo dia é dia.`).every((c) => c !== "erro:marcador"));
  assert.ok(!codes(`${filler}\n\n> [!NOTA] aviso normal`).includes("aviso:marcador"));
  assert.ok(!codes(`${filler}\n\nUse \`[Nome]\` no código`).includes("aviso:marcador"));
});

test("dentro de bloco de código nada é conferido; cerca aberta é erro com linha", () => {
  assert.deepEqual(codes(`${filler}\n\n\`\`\`\nTODO [Nome] [[GRAFICO {ruim}]]\n\`\`\``), []);
  const open = lintMarkdown(`${filler}\n\n\`\`\`js\nlet a`, "c.md");
  assert.equal(open.find((i) => i.code === "cerca")?.level, "erro");
  assert.ok(open.find((i) => i.code === "cerca")?.line);
});

test("gráfico e quadro inválidos são erros (o PDF os descartaria em silêncio)", () => {
  assert.ok(codes(`${filler}\n\n[[GRAFICO {"tipo":"pareto"}]]`).includes("erro:grafico"));
  assert.ok(codes(`${filler}\n\n[[QUADRO {"tipo":"swot"}]]`).includes("erro:quadro"));
  assert.ok(!codes(`${filler}\n\n[[GRAFICO {"tipo":"barras","titulo":"T","itens":[{"nome":"a","valor":1}]}]]`).includes("erro:grafico"));
});

test("imagem que não existe é erro; existente passa; formato errado é erro", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lp-lint-"));
  fs.mkdirSync(path.join(dir, "imagens"));
  fs.writeFileSync(path.join(dir, "imagens", "a.png"), "x");
  fs.writeFileSync(path.join(dir, "imagens", "b.gif"), "x");
  assert.ok(codes(`${filler}\n\n![x](nao-tem.png)`, dir).includes("erro:imagem"));
  assert.ok(!codes(`${filler}\n\n![x](a.png)`, dir).includes("erro:imagem"));
  assert.ok(codes(`${filler}\n\n![x](b.gif)`, dir).includes("erro:imagem"));
  assert.ok(!codes(`${filler}\n\n![x](../../etc/passwd)`, dir).includes("aviso:link"));
  assert.ok(codes(`${filler}\n\n![x](../../etc/passwd)`, dir).includes("erro:imagem"));
  fs.rmSync(dir, { recursive: true, force: true });
});

test("tabela, título, símbolo, html, link e texto cortado geram aviso", () => {
  assert.ok(codes(`${filler}\n\n| a | b |\n| 1 | 2 |`).includes("aviso:tabela"));
  assert.ok(codes(`${filler}\n\n| a | b |\n|---|---|\n| 1 | 2 | 3 |`).includes("aviso:tabela"));
  assert.ok(codes(`# A\n\n### C\n\n${filler}`).includes("aviso:titulo"));
  assert.ok(codes(`${filler}\n\nValor de π e 漢`).includes("aviso:caractere"));
  assert.ok(codes(`${filler}\n\n<div>oi</div>`).includes("aviso:html"));
  assert.ok(codes(`${filler}\n\n[clique](javascript:alert(1))`).includes("aviso:link"));
  assert.ok(codes(`${filler}\n\nE o resultado final foi que a equipe decidiu seguir com a`).includes("aviso:cortado"));
});

test("a mesma linha repetida muitas vezes gera aviso", () => {
  const l = "Esta linha longa se repete várias vezes no mesmo capítulo.";
  assert.ok(codes(`${filler}\n\n${l}\n\n${l}\n\n${l}`).includes("aviso:repeticao"));
});
