#!/usr/bin/env node
import path from "node:path";
import { buildBook, BuildError } from "./pdf/build.js";
import { loadBook, scaffoldBook, BookError } from "./core/book.js";
import { formatIssues, hasErrors, lintBook } from "./core/lint.js";

const HELP = `livro-pdf: livros, ebooks e manuais em PDF a partir de Markdown

Uso:
  livro-pdf init <pasta> --titulo "Meu livro" [--autor "Nome"] [--tamanho A4|A5|LETTER]
  livro-pdf check <pasta>                       confere o texto sem gerar o PDF
  livro-pdf build <pasta> [-o saida.pdf] [--forcar]
  livro-pdf mcp                                 inicia o servidor MCP local (para a IA)
`;

function flag(args: string[], ...names: string[]): string | undefined {
  for (const n of names) {
    const i = args.indexOf(n);
    if (i >= 0) return args[i + 1];
  }
  return undefined;
}

async function main() {
  const [cmd, dir, ...rest] = process.argv.slice(2);
  const args = [dir ?? "", ...rest];
  if (!cmd || cmd === "--help" || cmd === "-h" || cmd === "ajuda") return console.log(HELP);
  if (cmd === "mcp") {
    await import("./mcp/server.js");
    return;
  }
  if (!dir) throw new BookError("informe a pasta do livro");
  if (cmd === "init") {
    const titulo = flag(args, "--titulo", "--title") ?? path.basename(path.resolve(dir));
    const b = scaffoldBook(dir, { title: titulo, author: flag(args, "--autor", "--author"), pageSize: flag(args, "--tamanho") as "A4" | undefined });
    console.log(`Livro criado em ${b.dir}\n  livro.json e capitulos/01-introducao.md\nPróximo passo: livro-pdf build ${dir} -o saida/livro.pdf`);
    return;
  }
  if (cmd === "check") {
    const issues = lintBook(loadBook(dir));
    console.log(formatIssues(issues));
    process.exitCode = hasErrors(issues) ? 1 : 0;
    return;
  }
  if (cmd === "build") {
    const out = flag(args, "-o", "--saida") ?? path.join("saida", path.basename(path.resolve(dir)) + ".pdf");
    const r = await buildBook(dir, { output: out, force: args.includes("--forcar") });
    if (r.issues.length) console.log(formatIssues(r.issues) + "\n");
    console.log(`PDF gerado: ${r.output}\n${r.pages} páginas, ${r.chapters.length} capítulos`);
    for (const c of r.chapters) console.log(`  ${String(c.firstPage).padStart(3)}  ${c.title} (${c.pages} pág., ${c.words} palavras)`);
    return;
  }
  throw new BookError(`comando desconhecido: ${cmd}\n\n${HELP}`);
}

main().catch((e) => {
  if (e instanceof BuildError) console.error(formatIssues(e.issues) + `\n\nFALHOU: ${e.message}. Corrija ou use --forcar.`);
  else console.error(e instanceof BookError ? `Erro: ${e.message}` : e);
  process.exit(1);
});
