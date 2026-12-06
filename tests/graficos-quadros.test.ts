import { test } from "node:test";
import assert from "node:assert/strict";
import { FRAMES, FRAME_TYPES, parseFrame, readFrameLine } from "../src/core/frameSpec.ts";
import { parseChart } from "../src/core/chartSpec.ts";
import { CHARTS, guiaDeEscrita } from "../src/mcp/guide.ts";

// Contrato: tudo o que o guia ensina a IA a escrever precisa passar no parser. Se um formato mudar e o guia
// não for atualizado, estes testes quebram em vez de a IA aprender sintaxe que o PDF descartaria.

test("todo exemplo de gráfico do guia passa no parser", () => {
  for (const [tipo, exemplo] of CHARTS) {
    const spec = parseChart(JSON.parse(exemplo));
    assert.ok(spec, `gráfico ${tipo} do guia não passa no parser`);
  }
});

test("todo quadro do registro: exemplo e amostra válidos, modelo em branco, texto 'como usar' do código", () => {
  assert.ok(FRAME_TYPES().length >= 10);
  for (const t of FRAME_TYPES()) {
    const def = FRAMES[t];
    const sample = parseFrame(def.sample);
    assert.ok(sample && !sample.blank, `amostra de ${t}`);
    assert.ok(def.about.length > 60, `como usar de ${t}`);
    const blank = parseFrame({ tipo: t, modelo: true });
    assert.ok(blank?.blank, `modelo em branco de ${t}`);
  }
});

test("quadro: JSON com aspas curvas é aceito; vazio, desconhecido e fora do esquema são recusados", () => {
  assert.ok(readFrameLine('[[QUADRO {“tipo”:“pdca”,“problema”:“x”,“planejar”:[“a”],“fazer”:[“b”],“checar”:[“c”],“agir”:[“d”]}]]').spec);
  assert.equal(parseFrame(null), null);
  assert.equal(parseFrame({ tipo: "inexistente" }), null);
  for (const t of FRAME_TYPES()) assert.equal(parseFrame({ tipo: t }), null, `${t} vazio passou`);
});

test("texto enorme em todo campo passa cortado, nunca com 400 caracteres numa célula", () => {
  const big = (v: unknown): unknown => (typeof v === "string" ? "x".repeat(400) : Array.isArray(v) ? v.map(big) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === "tipo" ? x : big(x)])) : v);
  for (const t of FRAME_TYPES()) {
    const spec = parseFrame(big(FRAMES[t].sample));
    if (spec) assert.ok(!JSON.stringify(spec).includes("x".repeat(250)), t);
  }
});

test("gráfico: tipos, mínimos e valores ruins", () => {
  assert.equal(parseChart(null), null);
  assert.equal(parseChart({ tipo: "pareto", titulo: "T", itens: [{ nome: "a", valor: 1 }] }), null); // pareto pede 3 itens
  assert.equal(parseChart({ tipo: "barras", titulo: "", itens: [{ nome: "a", valor: 1 }] }), null); // sem título
  assert.equal(parseChart({ tipo: "barras", titulo: "T", itens: [{ nome: "a", valor: -5 }] }), null);
  assert.ok(parseChart({ tipo: "barras", titulo: "T", itens: [{ nome: "a", valor: "R$ 1.200,50" }] }));
});

test("o guia cita todos os tipos de quadro", () => {
  const g = guiaDeEscrita();
  for (const t of FRAME_TYPES()) assert.ok(g.includes(`**${t}**`), t);
});
