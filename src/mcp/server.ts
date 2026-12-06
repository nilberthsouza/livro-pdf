import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { BookError, BookSchema, PAGE_SIZES, loadBook, readConfig, removeChapter, reorderChapters, safeChapterFile, saveChapter, scaffoldBook, writeConfig, wordCount, CHAPTERS_DIR } from "../core/book.js";
import { formatIssues, hasErrors, lintBook, lintMarkdown } from "../core/lint.js";
import { buildBook, BuildError } from "../pdf/build.js";
import { guiaDeEscrita } from "./guide.js";

// Servidor MCP local (stdio). Cada ferramenta recebe `pasta`, a pasta do livro.
// LIVRO_PDF_RAIZ (opcional) limita as pastas aceitas: a IA só mexe dentro dela.

const ROOT = process.env.LIVRO_PDF_RAIZ ? path.resolve(process.env.LIVRO_PDF_RAIZ) : null;

function pasta(p: string): string {
  const abs = path.resolve(ROOT && !path.isAbsolute(p) ? path.join(ROOT, p) : p);
  if (ROOT && abs !== ROOT && !abs.startsWith(ROOT + path.sep)) throw new BookError(`a pasta precisa ficar dentro de ${ROOT} (LIVRO_PDF_RAIZ)`);
  return abs;
}

type Reply = { content: ({ type: "text"; text: string } | { type: "image"; data: string; mimeType: string })[]; isError?: boolean };
const ok = (text: string): Reply => ({ content: [{ type: "text", text }] });
const fail = (e: unknown): Reply => {
  if (e instanceof BuildError) return { isError: true, content: [{ type: "text", text: `${e.message}\n\n${formatIssues(e.issues)}` }] };
  return { isError: true, content: [{ type: "text", text: e instanceof Error ? e.message : String(e) }] };
};
const run = async (fn: () => Reply | Promise<Reply>): Promise<Reply> => {
  try {
    return await fn();
  } catch (e) {
    return fail(e);
  }
};

const server = new McpServer({ name: "livro-pdf", version: "0.1.0" });
const dir = z.string().describe("Pasta do livro (a que tem o livro.json).");

server.registerTool(
  "livro_guia",
  { title: "Guia de escrita", description: "LEIA ANTES DE ESCREVER. Devolve o fluxo de trabalho, a sintaxe do Markdown, os gráficos e quadros disponíveis e as regras de qualidade do livro.", inputSchema: {} },
  async () => ok(guiaDeEscrita())
);

server.registerTool(
  "livro_criar",
  {
    title: "Criar livro",
    description: "Cria a pasta de um livro novo com livro.json e um capítulo de introdução. Recusa se já existir um livro na pasta.",
    inputSchema: { pasta: dir, titulo: z.string().min(1), subtitulo: z.string().optional(), autor: z.string().optional(), tamanho: z.enum(PAGE_SIZES).optional().describe("A4 (padrão), A5 ou LETTER") }
  },
  async (a) => run(() => {
    const b = scaffoldBook(pasta(a.pasta), { title: a.titulo, subtitle: a.subtitulo, author: a.autor, pageSize: a.tamanho });
    return ok(`Livro criado em ${b.dir}. Capítulos: ${b.chapters.map((c) => c.file).join(", ")}. Próximo passo: leia livro_guia e planeje o sumário.`);
  })
);

server.registerTool(
  "livro_listar",
  { title: "Listar livro", description: "Mostra os dados do livro e a lista de capítulos (arquivo, título, parte, palavras).", inputSchema: { pasta: dir } },
  async (a) => run(() => {
    const b = loadBook(pasta(a.pasta));
    const c = b.config;
    const lines = b.chapters.map((x) => `${String(x.num).padStart(2)}. ${x.file}  |  ${x.title}  |  ${x.area}  |  ${wordCount(x.markdown)} palavras`);
    return ok([`Livro: ${c.title}${c.subtitle ? ` — ${c.subtitle}` : ""}`, `Autor: ${c.author ?? "(sem autor)"} | Página: ${c.pageSize} | Glossário: ${c.glossary.length} termos | Capa: ${c.cover ?? "(sem capa)"}`, "", lines.join("\n") || "(nenhum capítulo)"].join("\n"));
  })
);

server.registerTool(
  "livro_salvar_capitulo",
  {
    title: "Salvar capítulo",
    description: "Cria ou substitui um capítulo (Markdown) e o registra no livro. Devolve a conferência do capítulo: corrija os ERROS. Use o formato descrito em livro_guia.",
    inputSchema: {
      pasta: dir,
      arquivo: z.string().describe("Nome do arquivo, ex.: 02-mercado.md (sem pastas)."),
      markdown: z.string().min(1).describe("Texto completo do capítulo em Markdown."),
      titulo: z.string().optional().describe("Título; sem ele vale o primeiro # do texto."),
      parte: z.string().optional().describe("Parte do livro (agrupa o sumário e define a cor), ex.: 'Parte I · Fundamentos'."),
      posicao: z.number().int().min(1).optional().describe("Posição na ordem do livro (a partir de 1). Sem ela, vai para o fim.")
    }
  },
  async (a) => run(() => {
    const root = pasta(a.pasta);
    const ch = saveChapter(root, { file: a.arquivo, markdown: a.markdown, title: a.titulo, area: a.parte, position: a.posicao });
    const issues = lintMarkdown(a.markdown, ch.file, root);
    return ok(`Capítulo salvo: ${ch.file} (nº ${ch.num}, "${ch.title}", ${wordCount(a.markdown)} palavras).\n${formatIssues(issues)}`);
  })
);

server.registerTool(
  "livro_ler_capitulo",
  { title: "Ler capítulo", description: "Devolve o Markdown de um capítulo, para revisar ou editar.", inputSchema: { pasta: dir, arquivo: z.string() } },
  async (a) => run(() => ok(fs.readFileSync(path.join(pasta(a.pasta), CHAPTERS_DIR, safeChapterFile(a.arquivo)), "utf8")))
);

server.registerTool(
  "livro_remover_capitulo",
  { title: "Remover capítulo", description: "Tira um capítulo do livro. Por padrão o arquivo continua na pasta; apagar_arquivo=true também apaga o arquivo.", inputSchema: { pasta: dir, arquivo: z.string(), apagar_arquivo: z.boolean().optional() } },
  async (a) => run(() => {
    removeChapter(pasta(a.pasta), a.arquivo, a.apagar_arquivo === true);
    return ok(`Capítulo ${a.arquivo} removido do livro${a.apagar_arquivo ? " e apagado do disco" : " (o arquivo continua em capitulos/)"}.`);
  })
);

server.registerTool(
  "livro_ordenar",
  { title: "Reordenar capítulos", description: "Define a nova ordem dos capítulos. A lista precisa ter exatamente os arquivos que o livro já tem.", inputSchema: { pasta: dir, ordem: z.array(z.string()).min(1) } },
  async (a) => run(() => {
    reorderChapters(pasta(a.pasta), a.ordem);
    return ok(`Nova ordem: ${a.ordem.join(", ")}`);
  })
);

server.registerTool(
  "livro_configurar",
  {
    title: "Configurar livro",
    description: "Altera dados do livro: título, subtítulo, autor, data, versão, rodapé, aviso do sumário, capa (arquivo em imagens/), tamanho da página, cores (tema) e glossário. Só os campos enviados mudam.",
    inputSchema: {
      pasta: dir,
      titulo: z.string().optional(), subtitulo: z.string().optional(), autor: z.string().optional(), chamada: z.string().optional().describe("Texto pequeno acima do título na capa (kicker)."),
      data: z.string().optional(), versao: z.string().optional(), rodape: z.string().optional(), aviso: z.string().optional(), capa: z.string().optional(),
      tamanho: z.enum(PAGE_SIZES).optional(), sumario: z.boolean().optional(),
      cores: z.array(z.string().regex(/^#[0-9a-fA-F]{6}$/)).min(1).optional().describe("Paleta das partes do livro, #RRGGBB."),
      fundo_capa: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(), texto_capa: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
      tamanho_fonte: z.number().min(8).max(14).optional(),
      glossario: z.array(z.object({ termo: z.string(), significado: z.string() })).optional().describe("Substitui o glossário inteiro.")
    }
  },
  async (a) => run(() => {
    const root = pasta(a.pasta);
    const c = readConfig(root);
    const next = {
      ...c,
      ...(a.titulo !== undefined && { title: a.titulo }), ...(a.subtitulo !== undefined && { subtitle: a.subtitulo }), ...(a.autor !== undefined && { author: a.autor }),
      ...(a.chamada !== undefined && { kicker: a.chamada }), ...(a.data !== undefined && { date: a.data }), ...(a.versao !== undefined && { version: a.versao }),
      ...(a.rodape !== undefined && { footer: a.rodape }), ...(a.aviso !== undefined && { disclaimer: a.aviso }), ...(a.capa !== undefined && { cover: a.capa }),
      ...(a.tamanho !== undefined && { pageSize: a.tamanho }), ...(a.sumario !== undefined && { toc: a.sumario }),
      theme: {
        ...c.theme,
        ...(a.cores && { bands: a.cores }), ...(a.fundo_capa && { coverBg: a.fundo_capa }), ...(a.texto_capa && { coverFg: a.texto_capa }), ...(a.tamanho_fonte && { fontSize: a.tamanho_fonte })
      },
      ...(a.glossario && { glossary: a.glossario.map((g) => ({ term: g.termo, meaning: g.significado })) })
    };
    const parsed = BookSchema.parse(next);
    writeConfig(root, parsed);
    return ok("livro.json atualizado.");
  })
);

server.registerTool(
  "livro_conferir",
  { title: "Conferir livro", description: "Confere o livro todo sem gerar o PDF: marcadores sem preencher, gráficos e quadros inválidos, imagens que faltam, tabelas, símbolos sem fonte, texto cortado. ERRO impede a geração.", inputSchema: { pasta: dir } },
  async (a) => run(() => {
    const issues = lintBook(loadBook(pasta(a.pasta)));
    return ok(`${hasErrors(issues) ? "COM ERROS" : "SEM ERROS"} — ${issues.filter((i) => i.level === "erro").length} erro(s), ${issues.filter((i) => i.level === "aviso").length} aviso(s)\n${formatIssues(issues)}`);
  })
);

server.registerTool(
  "livro_gerar",
  {
    title: "Gerar PDF",
    description: "Gera o PDF do livro (capa, sumário com páginas, capítulos, glossário, numeração e marcadores). Falha se a conferência achar ERROS, a menos que forcar=true.",
    inputSchema: { pasta: dir, saida: z.string().optional().describe("Caminho do PDF. Padrão: <pasta>/saida/livro.pdf"), forcar: z.boolean().optional() }
  },
  async (a) => run(async () => {
    const root = pasta(a.pasta);
    const out = a.saida ? pasta(a.saida) : path.join(root, "saida", "livro.pdf");
    const r = await buildBook(root, { output: out, force: a.forcar === true });
    const list = r.chapters.map((c) => `  pág. ${String(c.firstPage).padStart(3)}  ${c.title} (${c.pages} pág., ${c.words} palavras)`).join("\n");
    return ok(`PDF gerado: ${r.output}\n${r.pages} páginas, ${r.chapters.length} capítulos\n${list}\n\n${formatIssues(r.issues)}`);
  })
);

server.registerTool(
  "livro_previa",
  {
    title: "Prévia de página",
    description: "Devolve uma página do PDF já gerado como imagem PNG, para conferir o visual. Precisa do pdftoppm (Poppler) ou do mutool instalados; sem eles, avisa.",
    inputSchema: { pasta: dir, pagina: z.number().int().min(1).default(1), pdf: z.string().optional().describe("PDF a usar. Padrão: <pasta>/saida/livro.pdf") }
  },
  async (a) => run(() => {
    const root = pasta(a.pasta);
    const pdf = a.pdf ? pasta(a.pdf) : path.join(root, "saida", "livro.pdf");
    if (!fs.existsSync(pdf)) throw new BookError(`o PDF ainda não existe (${pdf}). Rode livro_gerar antes.`);
    const tmp = fs.mkdtempSync(path.join(root, ".previa-"));
    try {
      const base = path.join(tmp, "p");
      let r = spawnSync("pdftoppm", ["-png", "-r", "70", "-f", String(a.pagina), "-l", String(a.pagina), "-singlefile", pdf, base], { encoding: "utf8" });
      if (r.error) r = spawnSync("mutool", ["draw", "-r", "70", "-o", base + ".png", pdf, String(a.pagina)], { encoding: "utf8" });
      if (r.error || !fs.existsSync(base + ".png")) throw new BookError("não consegui gerar a imagem: instale o Poppler (pdftoppm) ou o MuPDF (mutool) e tente de novo. O PDF em si está pronto em " + pdf);
      return { content: [{ type: "text", text: `Página ${a.pagina} de ${pdf}` }, { type: "image", data: fs.readFileSync(base + ".png").toString("base64"), mimeType: "image/png" }] };
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  })
);

await server.connect(new StdioServerTransport());
