import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToBuffer } from "@react-pdf/renderer";
import { loadBook, resolveAsset, wordCount, BookError, type Book } from "../core/book.js";
import { dropRepeatedTitle, imageBlocks, parseBlocks } from "../core/blocks.js";
import { hasErrors, lintBook, type Issue } from "../core/lint.js";
import { toDrawable } from "../core/sanitize.js";
import { areaPalette, layoutOf } from "./page.js";
import { readImage } from "./image.js";
import { ChapterDoc, CoverDoc, GlossaryDoc, TocDoc, type TocEntry } from "./documents.js";
import { addOutline, countPages, mergePdfBuffers, stampPageNumbers } from "./merge.js";

export type ChapterStat = { file: string; title: string; words: number; pages: number; firstPage: number };
export type BuildResult = { pdf: Buffer; pages: number; chapters: ChapterStat[]; issues: Issue[]; output?: string };

export class BuildError extends Error {
  issues: Issue[];
  constructor(message: string, issues: Issue[]) {
    super(message);
    this.issues = issues;
  }
}

export type BuildOptions = { output?: string; force?: boolean };

/** Densidade: capítulo com poucas palavras por página provavelmente tem página quase vazia. */
function densityIssues(stats: ChapterStat[]): Issue[] {
  return stats
    .filter((c) => c.pages >= 2 && c.words / c.pages < 90)
    .map((c) => ({ level: "aviso" as const, code: "paginas-vazias", message: `${c.pages} páginas para ${c.words} palavras: provavelmente há página quase vazia (quebras de página, imagem ou tabela grandes)`, file: c.file }));
}

export async function buildBook(dirOrBook: string | Book, opts: BuildOptions = {}): Promise<BuildResult> {
  const book = typeof dirOrBook === "string" ? loadBook(dirOrBook) : dirOrBook;
  const { config } = book;
  const issues = lintBook(book);
  if (hasErrors(issues) && !opts.force) throw new BuildError(`o livro tem ${issues.filter((i) => i.level === "erro").length} erro(s) que precisam ser corrigidos antes de gerar o PDF`, issues);
  if (!book.chapters.length) throw new BookError("o livro não tem capítulos");

  const L = layoutOf(config);
  const colors = areaPalette(book.chapters.map((c) => c.area), config.theme);
  const allTitles = book.chapters.map((c) => c.title);
  const loadImg = (ref?: string) => {
    const p = ref ? resolveAsset(book.dir, ref) : null;
    return p ? readImage(fs.readFileSync(p)) : null;
  };

  const cover = await renderToBuffer(
    <CoverDoc layout={L} theme={config.theme} title={config.title} subtitle={config.subtitle} author={config.author} kicker={config.kicker} date={config.date} version={config.version} image={loadImg(config.cover)} />
  );

  const body: Buffer[] = [];
  const stats: ChapterStat[] = [];
  const bodyStart: number[] = []; // página (dentro do corpo) onde cada item do sumário começa
  let bodyPages = 0;
  const push = async (buf: Buffer) => {
    const at = bodyPages;
    body.push(buf);
    bodyPages += await countPages(buf);
    return { at, pages: bodyPages - at };
  };

  const tocEntries: TocEntry[] = [];
  for (const c of book.chapters) {
    const blocks = parseBlocks(dropRepeatedTitle(c.markdown, c.title, allTitles));
    for (const b of imageBlocks(blocks)) {
      const img = loadImg(b.src);
      if (img) b.data = img;
    }
    const color = colors.get(c.area)!;
    const kicker = `Capítulo ${String(c.num).padStart(2, "0")}${c.area !== "Capítulos" ? ` · ${c.area}` : ""}`;
    const { at, pages } = await push(await renderToBuffer(<ChapterDoc layout={L} color={color} kicker={kicker} title={c.title} blocks={blocks} />));
    bodyStart.push(at);
    tocEntries.push({ label: String(c.num).padStart(2, "0"), title: c.title, area: c.area, page: 0 });
    stats.push({ file: c.file, title: c.title, words: wordCount(c.markdown), pages, firstPage: 0 });
  }
  if (config.glossary.length) {
    const { at } = await push(await renderToBuffer(<GlossaryDoc layout={L} color={config.theme.bands[0]} terms={config.glossary} />));
    bodyStart.push(at);
    tocEntries.push({ label: "A1", title: "Glossário", area: "Anexo", page: 0 });
  }
  if (!colors.has("Anexo")) colors.set("Anexo", "#94a3b8");

  // O sumário ocupa páginas antes do corpo: renderiza com um palpite (capa + 1 página) e refaz se mudou de tamanho.
  let toc: Buffer | null = null;
  let tocPages = 0;
  if (config.toc) {
    const render = (first: number) => renderToBuffer(<TocDoc layout={L} colors={colors} disclaimer={config.disclaimer} entries={tocEntries.map((e, i) => ({ ...e, page: first + bodyStart[i] }))} />);
    toc = await render(3);
    tocPages = await countPages(toc);
    if (tocPages !== 1) toc = await render(2 + tocPages);
  }
  const firstBody = 1 + tocPages; // índice (0-based) da primeira página do corpo
  stats.forEach((s, i) => (s.firstPage = firstBody + bodyStart[i] + 1));

  const merged = await mergePdfBuffers([cover, ...(toc ? [toc] : []), ...body]);
  await stampPageNumbers(merged, config.footer ?? config.title);
  addOutline(merged, tocEntries.map((e, i) => ({ title: toDrawable(`${e.label} ${e.title}`), pageIndex: firstBody + bodyStart[i] })));
  merged.setTitle(config.title);
  if (config.author) merged.setAuthor(config.author);
  if (config.subtitle) merged.setSubject(config.subtitle);
  merged.setLanguage(config.language);
  merged.setProducer("livro-pdf");
  merged.setCreator("livro-pdf");
  const pdf = Buffer.from(await merged.save());

  const all = [...issues, ...densityIssues(stats)];
  let output: string | undefined;
  if (opts.output) {
    output = path.resolve(opts.output);
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, pdf);
  }
  return { pdf, pages: merged.getPageCount(), chapters: stats, issues: all, output };
}
