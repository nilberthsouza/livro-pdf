// API pública: usar o livro-pdf como biblioteca em outro projeto.
export { buildBook, BuildError, type BuildResult, type ChapterStat } from "./pdf/build.js";
export { inspectPdf } from "./pdf/merge.js";
export { loadBook, scaffoldBook, saveChapter, removeChapter, reorderChapters, BookError, type Book, type BookConfig, type Chapter } from "./core/book.js";
export { lintBook, lintMarkdown, formatIssues, hasErrors, type Issue } from "./core/lint.js";
export { parseBlocks, type Block } from "./core/blocks.js";
