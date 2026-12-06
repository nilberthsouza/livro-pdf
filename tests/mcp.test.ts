import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

// Sobe o servidor MCP de verdade (processo filho, stdio) e conversa com ele como uma IA faria.
const here = path.dirname(fileURLToPath(import.meta.url));
const server = path.join(here, "..", "src", "mcp", "server.ts");
const raiz = fs.mkdtempSync(path.join(os.tmpdir(), "lp-mcp-"));
const fora = fs.mkdtempSync(path.join(os.tmpdir(), "lp-fora-"));

async function conectar(env: Record<string, string> = {}) {
  const transport = new StdioClientTransport({ command: process.execPath, args: ["--import", "tsx", server], env: { ...process.env, ...env } as Record<string, string>, stderr: "pipe" });
  const client = new Client({ name: "teste", version: "1" });
  await client.connect(transport);
  return client;
}
type Res = { isError?: boolean; content: { type: string; text?: string; data?: string }[] };
const texto = (r: unknown) => (r as Res).content.filter((c) => c.type === "text").map((c) => c.text).join("\n");
const chamar = async (c: Client, name: string, args: Record<string, unknown> = {}) => (await c.callTool({ name, arguments: args })) as Res;

const clientes: Client[] = [];
after(async () => {
  for (const c of clientes) await c.close();
});

const prosa = Array.from({ length: 25 }, (_, i) => `Frase ${i} do capítulo escrito pela IA, com acentuação e ação suficiente.`).join(" ");

test("lista as 11 ferramentas, cada uma com descrição e esquema", async () => {
  const c = await conectar();
  clientes.push(c);
  const { tools } = await c.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), ["livro_conferir", "livro_configurar", "livro_criar", "livro_gerar", "livro_guia", "livro_listar", "livro_ler_capitulo", "livro_ordenar", "livro_previa", "livro_remover_capitulo", "livro_salvar_capitulo"].sort());
  for (const t of tools) {
    assert.ok(t.description && t.description.length > 30, t.name);
    assert.equal(t.inputSchema.type, "object");
  }
});

test("fluxo completo de uma IA: guia, criar, escrever, configurar, conferir, gerar", async () => {
  const c = await conectar();
  clientes.push(c);
  const pasta = path.join(raiz, "livro1");
  const guia = texto(await chamar(c, "livro_guia"));
  assert.match(guia, /\[\[GRAFICO/);
  assert.match(guia, /\*\*swot\*\*/);

  assert.match(texto(await chamar(c, "livro_criar", { pasta, titulo: "Livro da IA", autor: "Autora de teste" })), /Livro criado/);
  const dup = await chamar(c, "livro_criar", { pasta, titulo: "de novo" });
  assert.equal(dup.isError, true);

  const salvo = texto(await chamar(c, "livro_salvar_capitulo", { pasta, arquivo: "02-mercado.md", parte: "Parte I", markdown: `# O mercado\n\n${prosa}\n\n[[GRAFICO {"tipo":"barras","titulo":"Vendas","itens":[{"nome":"a","valor":3}]}]]` }));
  assert.match(salvo, /Capítulo salvo: 02-mercado\.md/);
  assert.match(salvo, /Nenhum problema/);

  await chamar(c, "livro_configurar", { pasta, subtitulo: "Gerado por IA", cores: ["#112233", "#445566"], glossario: [{ termo: "Mercado", significado: "Onde se compra e vende." }] });
  const lista = texto(await chamar(c, "livro_listar", { pasta }));
  assert.match(lista, /Gerado por IA/);
  assert.match(lista, /Glossário: 1 termos/);
  assert.match(lista, /02-mercado\.md/);

  assert.match(texto(await chamar(c, "livro_ler_capitulo", { pasta, arquivo: "02-mercado.md" })), /# O mercado/);
  await chamar(c, "livro_ordenar", { pasta, ordem: ["02-mercado.md", "01-introducao.md"] });
  assert.match(texto(await chamar(c, "livro_listar", { pasta })), / 1\. 02-mercado\.md/);

  const conf = texto(await chamar(c, "livro_conferir", { pasta }));
  assert.match(conf, /SEM ERROS/);

  const out = path.join(pasta, "saida", "livro.pdf");
  const ger = await chamar(c, "livro_gerar", { pasta });
  assert.ok(!ger.isError, texto(ger));
  assert.match(texto(ger), /PDF gerado/);
  assert.equal(fs.readFileSync(out).subarray(0, 5).toString(), "%PDF-");
});

test("a IA recebe o erro de gráfico inválido na hora de salvar e a geração é bloqueada", async () => {
  const c = await conectar();
  clientes.push(c);
  const pasta = path.join(raiz, "livro2");
  await chamar(c, "livro_criar", { pasta, titulo: "L2" });
  const salvo = texto(await chamar(c, "livro_salvar_capitulo", { pasta, arquivo: "02-x.md", markdown: `# X\n\n${prosa}\n\n[[GRAFICO {"tipo":"pareto"}]]\n\nTODO resto` }));
  assert.match(salvo, /ERRO.*\[grafico\]/);
  assert.match(salvo, /ERRO.*\[marcador\]/);
  const ger = await chamar(c, "livro_gerar", { pasta });
  assert.equal(ger.isError, true);
  assert.match(texto(ger), /erro\(s\) que precisam ser corrigidos/);
  const forcado = await chamar(c, "livro_gerar", { pasta, forcar: true });
  assert.ok(!forcado.isError);
});

test("nomes de arquivo perigosos são recusados e nada é escrito fora da pasta do livro", async () => {
  const c = await conectar();
  clientes.push(c);
  const pasta = path.join(raiz, "livro3");
  await chamar(c, "livro_criar", { pasta, titulo: "L3" });
  for (const arquivo of ["../fuga.md", "..\\fuga.md", "a/b.md", "/tmp/x.md", "x.txt"]) {
    const r = await chamar(c, "livro_salvar_capitulo", { pasta, arquivo, markdown: "# x\n\ntexto" });
    assert.equal(r.isError, true, arquivo);
    const l = await chamar(c, "livro_ler_capitulo", { pasta, arquivo });
    assert.equal(l.isError, true, arquivo);
  }
  assert.ok(!fs.existsSync(path.join(pasta, "fuga.md")));
  assert.ok(!fs.existsSync(path.join(raiz, "fuga.md")));
});

test("LIVRO_PDF_RAIZ confina as pastas aceitas", async () => {
  const c = await conectar({ LIVRO_PDF_RAIZ: raiz });
  clientes.push(c);
  const dentro = await chamar(c, "livro_criar", { pasta: "livro-confinado", titulo: "ok" }); // relativa à raiz
  assert.ok(!dentro.isError, texto(dentro));
  assert.ok(fs.existsSync(path.join(raiz, "livro-confinado", "livro.json")));
  const fugir = await chamar(c, "livro_criar", { pasta: path.join(fora, "x"), titulo: "fora" });
  assert.equal(fugir.isError, true);
  assert.match(texto(fugir), /LIVRO_PDF_RAIZ/);
  const sobe = await chamar(c, "livro_criar", { pasta: "../escapou", titulo: "fora" });
  assert.equal(sobe.isError, true);
  assert.ok(!fs.existsSync(path.join(fora, "x")));
  const geraFora = await chamar(c, "livro_gerar", { pasta: "livro-confinado", saida: path.join(fora, "x.pdf") });
  assert.equal(geraFora.isError, true);
});

test("erros viram resposta de erro, nunca derrubam o servidor", async () => {
  const c = await conectar();
  clientes.push(c);
  const naoExiste = await chamar(c, "livro_listar", { pasta: path.join(raiz, "nao-existe") });
  assert.equal(naoExiste.isError, true);
  assert.match(texto(naoExiste), /livro\.json/);
  const semPdf = await chamar(c, "livro_previa", { pasta: path.join(raiz, "livro3") });
  assert.equal(semPdf.isError, true);
  assert.match(texto(await chamar(c, "livro_guia")), /Guia para montar/); // continua respondendo
});

test("prévia devolve uma imagem PNG quando o pdftoppm existe", async (t) => {
  const c = await conectar();
  clientes.push(c);
  const r = await chamar(c, "livro_previa", { pasta: path.join(raiz, "livro1"), pagina: 1 });
  if (r.isError && /pdftoppm|Poppler/.test(texto(r))) return t.skip("pdftoppm não instalado");
  assert.ok(!r.isError, texto(r));
  const img = r.content.find((x) => x.type === "image");
  assert.ok(img?.data);
  assert.equal(Buffer.from(img!.data!, "base64").subarray(1, 4).toString(), "PNG");
});
