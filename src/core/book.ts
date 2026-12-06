import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

// Modelo de um livro em disco:
//   minha-pasta/
//     livro.json        título, autor, tema, ordem dos capítulos, glossário
//     capitulos/*.md    um arquivo Markdown por capítulo
//     imagens/*         figuras usadas nos capítulos e a capa

export const PAGE_SIZES = ["A4", "A5", "LETTER"] as const;

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "use cores no formato #RRGGBB");

export const ThemeSchema = z
  .object({
    coverBg: hex.default("#111827"),
    coverFg: hex.default("#ffffff"),
    bands: z.array(hex).min(1).default(["#C9A54A", "#1B7A68", "#38bdf8", "#f472b6", "#a78bfa", "#fb923c"]),
    fontSize: z.number().min(8).max(14).default(10.5)
  })
  .prefault({});

export const ChapterRefSchema = z.object({
  file: z.string().min(1),
  title: z.string().optional(),
  /** Parte ou seção do livro: agrupa o sumário e define a cor da faixa do capítulo. */
  area: z.string().optional()
});

export const BookSchema = z.object({
  title: z.string().min(1, "o livro precisa de um título"),
  subtitle: z.string().optional(),
  author: z.string().optional(),
  kicker: z.string().optional(),
  date: z.string().optional(),
  version: z.string().optional(),
  language: z.string().default("pt-BR"),
  pageSize: z.enum(PAGE_SIZES).default("A4"),
  cover: z.string().optional(),
  toc: z.boolean().default(true),
  footer: z.string().optional(),
  disclaimer: z.string().optional(),
  theme: ThemeSchema,
  chapters: z.array(ChapterRefSchema).default([]),
  glossary: z.array(z.object({ term: z.string(), meaning: z.string() })).default([])
});

export type BookConfig = z.infer<typeof BookSchema>;
export type ChapterRef = z.infer<typeof ChapterRefSchema>;
export type Theme = z.infer<typeof ThemeSchema>;

export type Chapter = {
  num: number;
  file: string;
  path: string;
  title: string;
  area: string;
  markdown: string;
};
export type Book = { dir: string; config: BookConfig; chapters: Chapter[] };

export const CONFIG_FILE = "livro.json";
export const CHAPTERS_DIR = "capitulos";

export class BookError extends Error {}

/** Nome de arquivo de capítulo seguro: só a pasta `capitulos/`, sem subpastas nem `..`. */
export function safeChapterFile(file: string): string {
  const name = file.trim();
  if (!/^[\p{L}\p{N}_ .-]+\.md$/u.test(name) || name.includes("..")) throw new BookError(`nome de arquivo inválido: "${file}" (use algo como 02-mercado.md, sem pastas)`);
  return name;
}

/** Cabeçalho opcional no topo do arquivo: `---` / titulo: ... / area: ... / `---`. */
export function parseFrontMatter(md: string): { meta: Record<string, string>; body: string } {
  const m = md.replace(/^﻿/, "").match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { meta: {}, body: md };
  const meta: Record<string, string> = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/);
    if (kv) meta[kv[1].toLowerCase()] = kv[2].replace(/^["']|["']$/g, "");
  }
  return { meta, body: md.slice(m[0].length) };
}

function titleFromFile(file: string, body: string): string {
  const h = body.match(/^\s*#{1,2}\s+(.+?)\s*$/m);
  if (h) return h[1].replace(/\*+/g, "").trim();
  return file.replace(/\.md$/i, "").replace(/^\d+[-_. ]*/, "").replace(/[-_]+/g, " ").replace(/^./, (c) => c.toUpperCase());
}

export function readConfig(dir: string): BookConfig {
  const file = path.join(dir, CONFIG_FILE);
  if (!fs.existsSync(file)) throw new BookError(`não achei ${CONFIG_FILE} em ${dir}. Crie o livro antes (livro-pdf init ${dir}).`);
  let raw: unknown;
  try {
    raw = JSON.parse(fs.readFileSync(file, "utf8").replace(/^﻿/, ""));
  } catch (e) {
    throw new BookError(`${CONFIG_FILE} não é um JSON válido: ${(e as Error).message}`);
  }
  const parsed = BookSchema.safeParse(raw);
  if (!parsed.success) throw new BookError(`${CONFIG_FILE} inválido: ${parsed.error.issues.map((i) => `${i.path.join(".") || "(raiz)"}: ${i.message}`).join("; ")}`);
  return parsed.data;
}

export function writeConfig(dir: string, config: BookConfig) {
  fs.writeFileSync(path.join(dir, CONFIG_FILE), JSON.stringify(config, null, 2) + "\n", "utf8");
}

/** Lê o livro inteiro. Sem lista de capítulos no livro.json, usa os arquivos de `capitulos/` em ordem alfabética. */
export function loadBook(dir: string): Book {
  const root = path.resolve(dir);
  const config = readConfig(root);
  const chDir = path.join(root, CHAPTERS_DIR);
  let refs = config.chapters;
  if (!refs.length && fs.existsSync(chDir)) {
    refs = fs.readdirSync(chDir).filter((f) => /\.md$/i.test(f)).sort((a, b) => a.localeCompare(b, "pt", { numeric: true })).map((file) => ({ file }));
  }
  const chapters: Chapter[] = refs.map((ref, i) => {
    const file = safeChapterFile(ref.file);
    const p = path.join(chDir, file);
    if (!fs.existsSync(p)) throw new BookError(`o capítulo "${file}" está no livro.json mas o arquivo não existe em ${CHAPTERS_DIR}/`);
    const { meta, body } = parseFrontMatter(fs.readFileSync(p, "utf8"));
    return {
      num: i + 1,
      file,
      path: p,
      title: ref.title ?? meta.titulo ?? meta.title ?? titleFromFile(file, body),
      area: ref.area ?? meta.area ?? meta.parte ?? "Capítulos",
      markdown: body
    };
  });
  return { dir: root, config, chapters };
}

const TEMPLATE_CHAPTER = (title: string) => `# ${title}

Escreva aqui a abertura do capítulo. Parágrafos curtos, uma ideia por parágrafo.

## Subtítulo

- Item de lista
- Outro item

> [!DICA] Avisos como este destacam o que o leitor não pode perder.
`;

export type NewBookOptions = { title: string; subtitle?: string; author?: string; pageSize?: (typeof PAGE_SIZES)[number]; sample?: boolean };

/** Cria a pasta do livro com `livro.json` e um primeiro capítulo. Recusa se já existir um livro lá. */
export function scaffoldBook(dir: string, opts: NewBookOptions): Book {
  const root = path.resolve(dir);
  if (fs.existsSync(path.join(root, CONFIG_FILE))) throw new BookError(`já existe um livro em ${root}`);
  fs.mkdirSync(path.join(root, CHAPTERS_DIR), { recursive: true });
  fs.mkdirSync(path.join(root, "imagens"), { recursive: true });
  const config = BookSchema.parse({
    title: opts.title,
    subtitle: opts.subtitle,
    author: opts.author,
    pageSize: opts.pageSize ?? "A4",
    date: new Date().toLocaleDateString("pt-BR", { month: "long", year: "numeric" }),
    chapters: [{ file: "01-introducao.md", title: "Introdução", area: "Primeira parte" }]
  });
  writeConfig(root, config);
  fs.writeFileSync(path.join(root, CHAPTERS_DIR, "01-introducao.md"), TEMPLATE_CHAPTER("Introdução"), "utf8");
  return loadBook(root);
}

/** Grava (cria ou substitui) um capítulo e o registra no livro.json. `position` conta a partir de 1. */
export function saveChapter(dir: string, input: { file: string; markdown: string; title?: string; area?: string; position?: number }): Chapter {
  const root = path.resolve(dir);
  const config = readConfig(root);
  const file = safeChapterFile(input.file);
  fs.mkdirSync(path.join(root, CHAPTERS_DIR), { recursive: true });
  fs.writeFileSync(path.join(root, CHAPTERS_DIR, file), input.markdown.replace(/\r\n/g, "\n"), "utf8");
  const existing = config.chapters.findIndex((c) => c.file === file);
  const ref: ChapterRef = { file, ...(input.title ? { title: input.title } : {}), ...(input.area ? { area: input.area } : {}) };
  if (existing >= 0) config.chapters[existing] = { ...config.chapters[existing], ...ref };
  else if (input.position && input.position >= 1 && input.position <= config.chapters.length) config.chapters.splice(input.position - 1, 0, ref);
  else config.chapters.push(ref);
  writeConfig(root, config);
  return loadBook(root).chapters.find((c) => c.file === file)!;
}

export function removeChapter(dir: string, file: string, deleteFile = false) {
  const root = path.resolve(dir);
  const config = readConfig(root);
  const name = safeChapterFile(file);
  if (!config.chapters.some((c) => c.file === name)) throw new BookError(`"${name}" não está no livro`);
  config.chapters = config.chapters.filter((c) => c.file !== name);
  writeConfig(root, config);
  if (deleteFile) fs.rmSync(path.join(root, CHAPTERS_DIR, name), { force: true });
}

/** Reordena os capítulos. A lista precisa conter exatamente os mesmos arquivos que o livro já tem. */
export function reorderChapters(dir: string, order: string[]) {
  const root = path.resolve(dir);
  const config = readConfig(root);
  const names = order.map(safeChapterFile);
  const have = config.chapters.map((c) => c.file);
  if (names.length !== have.length || new Set(names).size !== names.length || !have.every((f) => names.includes(f)))
    throw new BookError(`a nova ordem precisa listar exatamente os capítulos atuais: ${have.join(", ")}`);
  config.chapters = names.map((f) => config.chapters.find((c) => c.file === f)!);
  writeConfig(root, config);
}

/** Resolve um arquivo de imagem do livro (relativo à pasta do livro ou a `imagens/`), sem sair da pasta. */
export function resolveAsset(dir: string, ref: string): string | null {
  const root = path.resolve(dir);
  for (const cand of [path.resolve(root, ref), path.resolve(root, "imagens", ref), path.resolve(root, CHAPTERS_DIR, ref)]) {
    if (!cand.startsWith(root + path.sep)) continue;
    if (fs.existsSync(cand) && fs.statSync(cand).isFile()) return cand;
  }
  return null;
}

export const wordCount = (text: string) => (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;
