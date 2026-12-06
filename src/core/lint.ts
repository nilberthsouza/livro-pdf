import fs from "node:fs";
import { cleanLatex, findLatex } from "./latex.js";
import { parseChart } from "./chartSpec.js";
import { readFrameLine } from "./frameSpec.js";
import { unsupportedChars } from "./sanitize.js";
import { resolveAsset, wordCount, type Book } from "./book.js";

// Conferência do texto ANTES de gerar o PDF. Tudo que o PDF descartaria em silêncio (gráfico com JSON quebrado,
// imagem que não existe) ou desenharia errado (marcador sem preencher, símbolo sem fonte) vira um aviso aqui,
// com arquivo e linha. `erro` impede a geração (a menos que se force); `aviso` só informa.

export type Issue = { level: "erro" | "aviso"; code: string; message: string; file: string; line?: number };

// TODO, FIXME, TBD e XXX só contam em maiúsculas ("todo" é uma palavra do português).
const PLACEHOLDER_CAPS = /\b(?:TODO|FIXME|TBD|XXX+)\b/;
const PLACEHOLDER_WORDS = /\b(?:lorem ipsum|a definir|a ser definid[oa]s?)\b|\bdd\/mm\/(?:aaaa|aa|yyyy)\b/i;
// [Nome], [data], [responsável]: colchete com letra que não é link [texto](url), nem marcador [[...]], nem [x] de lista.
const PLACEHOLDER_BRACKET = /\[(?!\[)(?=[^\[\]\n]*[A-Za-zÀ-ÿ])(?![xX ]\])[^\[\]\n]{2,60}\](?!\()/g;
const RAW_HTML = /<\/?(?:div|span|p|img|table|tr|td|a|b|i|u|center|font|h[1-6]|ul|ol|li|section|article|style|script|iframe)\b[^>]*>/i;
const BAD_LINK = /(?<!!)\[[^\]\n]*\]\(\s*(?!https?:\/\/|mailto:|#)[^)\s]+\s*\)/i;

function looksTruncated(text: string) {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const last = lines[lines.length - 1] ?? "";
  if (last.length < 30) return false;
  if (/^(?:[|#>]|[-*+]\s|\d+[.)]\s|\[\[|```|~~~|---|\$\$|<!--)/.test(last)) return false;
  if (/[.!?…:;)"”'’*_`\]%$]$/.test(last)) return false;
  return /[\p{L},\-–—]$/u.test(last);
}

/** Confere o Markdown de um capítulo. `dir` (pasta do livro) serve para conferir as imagens; sem ele, imagens não são checadas. */
export function lintMarkdown(md: string, file: string, dir?: string): Issue[] {
  const out: Issue[] = [];
  const add = (level: Issue["level"], code: string, message: string, line?: number) => out.push({ level, code, message, file, line });
  const lines = md.replace(/\r/g, "").split("\n");
  const body = md.trim();

  if (!body) {
    add("erro", "vazio", "o capítulo está vazio");
    return out;
  }

  let fence: { mark: string; line: number } | null = null;
  let lastHeading = 0;
  const tableStarts: number[] = [];
  const unsupported = new Set<string>();
  let prose = "";

  lines.forEach((raw, idx) => {
    const n = idx + 1;
    const line = raw.trim();
    const fm = line.match(/^(`{3,}|~{3,})/);
    if (fm) {
      if (!fence) fence = { mark: fm[1], line: n };
      else if (line.startsWith(fence.mark)) fence = null;
      return;
    }
    if (fence) return; // dentro de código nada é conferido
    prose += raw + "\n";

    if (/^\[\[\s*GRAFICO/i.test(line)) {
      const m = line.match(/^\[\[\s*GRAFICO\s*(\{.*\})\s*\]\]$/i);
      let ok = false;
      try {
        ok = !!m && !!parseChart(JSON.parse(m[1]));
      } catch {
        ok = false;
      }
      if (!ok) add("erro", "grafico", "gráfico com JSON inválido ou fora do formato: o PDF o descartaria (veja livro_guia para o formato)", n);
      return;
    }
    if (/^\[\[\s*QUADRO/i.test(line)) {
      if (!readFrameLine(line).spec) add("erro", "quadro", "quadro com JSON inválido ou fora do formato: o PDF o descartaria (veja livro_guia para o formato)", n);
      return;
    }
    const h = line.match(/^(#{1,4})\s+\S/);
    if (h) {
      const level = h[1].length;
      if (lastHeading && level > lastHeading + 1) add("aviso", "titulo", `título pula de nível (h${lastHeading} para h${level})`, n);
      lastHeading = level;
    }
    const img = line.match(/^!\[[^\]]*\]\(\s*([^)\s]+)/);
    if (img && dir !== undefined) {
      const p = resolveAsset(dir, img[1]);
      if (!p) add("erro", "imagem", `imagem não encontrada: ${img[1]} (coloque o arquivo em imagens/)`, n);
      else if (!/\.(png|jpe?g)$/i.test(p)) add("erro", "imagem", `formato de imagem não suportado: ${img[1]} (use PNG ou JPG)`, n);
    } else if (/!\[[^\]]*\]\(/.test(line) && !img) add("aviso", "imagem", "imagem no meio do texto: só funciona sozinha na linha", n);
    if (line.startsWith("|") && !(idx > 0 && lines[idx - 1].trim().startsWith("|"))) tableStarts.push(n);
    const strict = line.match(PLACEHOLDER_CAPS) ?? line.match(PLACEHOLDER_WORDS);
    if (strict) add("erro", "marcador", `texto provisório: "${strict[0]}"`, n);
    else if (!/^>\s*\[!/.test(line)) {
      const m = line.replace(/`[^`]*`/g, "").match(PLACEHOLDER_BRACKET);
      if (m && !line.startsWith("|")) add("aviso", "marcador", `possível marcador sem preencher: ${m.slice(0, 3).join(" ")}`, n);
    }
    if (BAD_LINK.test(line)) add("aviso", "link", "link com endereço que não é http(s), mailto ou âncora: vira texto puro no PDF", n);
    if (RAW_HTML.test(line)) add("aviso", "html", "HTML cru: o PDF não interpreta HTML, a tag apareceria como texto", n);
    for (const ch of unsupportedChars(raw)) unsupported.add(ch);
  });

  if (fence) add("erro", "cerca", "bloco de código aberto e nunca fechado (```)", (fence as { line: number }).line);
  if (unsupported.size) add("aviso", "caractere", `caracteres que a fonte do PDF não desenha (saem como "?"): ${[...unsupported].slice(0, 12).join(" ")}`);

  // tabelas
  for (const start of tableStarts) {
    const rows: string[] = [];
    for (let i = start - 1; i < lines.length && lines[i].trim().startsWith("|"); i++) rows.push(lines[i].trim());
    const cols = (r: string) => r.replace(/^\||\|$/g, "").split(/(?<!\\)\|/).length;
    if (rows.length >= 2 && !/^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/.test(rows[1])) add("aviso", "tabela", "tabela sem a linha separadora (|---|---|) depois do cabeçalho", start);
    if (rows.some((r) => cols(r) !== cols(rows[0]))) add("aviso", "tabela", "tabela com número de colunas diferente entre as linhas", start);
    if (cols(rows[0]) > 6) add("aviso", "tabela", `tabela com ${cols(rows[0])} colunas: acima de 6 o texto fica apertado`, start);
  }

  const words = wordCount(prose.replace(/^\[\[.*$/gm, " "));
  if (words < 40) add("aviso", "curto", `capítulo com só ${words} palavras`);
  if (findLatex(cleanLatex(prose)).length) add("aviso", "latex", "sobrou comando LaTeX que não foi convertido em texto");
  if (looksTruncated(prose)) add("aviso", "cortado", "o texto termina no meio de uma frase (parece cortado)");
  const counts = new Map<string, number>();
  for (const l of lines) {
    const k = l.trim();
    if (k.length >= 30 && !k.startsWith("|")) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const worst = Math.max(0, ...counts.values());
  if (worst >= 3) add("aviso", "repeticao", `a mesma linha aparece ${worst} vezes`);
  return out;
}

/** Confere o livro todo: configuração, capa, capítulos e títulos repetidos. */
export function lintBook(book: Book): Issue[] {
  const out: Issue[] = [];
  const cfg = "livro.json";
  if (!book.chapters.length) out.push({ level: "erro", code: "sem-capitulos", message: "o livro não tem capítulos", file: cfg });
  if (book.config.cover && !resolveAsset(book.dir, book.config.cover)) out.push({ level: "erro", code: "capa", message: `capa não encontrada: ${book.config.cover}`, file: cfg });
  if (book.config.cover && resolveAsset(book.dir, book.config.cover) && !/\.(png|jpe?g)$/i.test(book.config.cover)) out.push({ level: "erro", code: "capa", message: "a capa precisa ser PNG ou JPG", file: cfg });
  const seen = new Map<string, string>();
  for (const c of book.chapters) {
    const k = c.title.toLowerCase().trim();
    if (seen.has(k)) out.push({ level: "aviso", code: "titulo-repetido", message: `o título "${c.title}" também é de ${seen.get(k)}`, file: c.file });
    seen.set(k, c.file);
    out.push(...lintMarkdown(c.markdown, c.file, book.dir));
  }
  for (const g of book.config.glossary) {
    if (!g.term.trim() || !g.meaning.trim()) out.push({ level: "erro", code: "glossario", message: "termo do glossário sem texto", file: cfg });
  }
  return out;
}

export const hasErrors = (issues: Issue[]) => issues.some((i) => i.level === "erro");

export function formatIssues(issues: Issue[]): string {
  if (!issues.length) return "Nenhum problema encontrado.";
  return issues.map((i) => `${i.level === "erro" ? "ERRO  " : "aviso "} ${i.file}${i.line ? `:${i.line}` : ""}  [${i.code}] ${i.message}`).join("\n");
}

export const readText = (p: string) => fs.readFileSync(p, "utf8");
