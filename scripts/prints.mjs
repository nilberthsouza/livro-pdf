// Gera o PDF do livro de exemplo e as imagens que o README mostra (docs/img/).
// Precisa do pdftoppm (Poppler): no Windows vem com o MiKTeX/TeX Live ou "winget install poppler"; no Mac "brew install poppler".
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { encoding: "utf8" });
  if (r.error) throw new Error(`não achei o comando ${cmd}: instale o Poppler (pdftoppm)`);
  return r;
};

const pdf = path.resolve("saida/exemplo.pdf");
const cli = spawnSync(process.execPath, ["--import", "tsx", "src/cli.ts", "build", "exemplo", "-o", pdf], { encoding: "utf8" });
if (cli.status !== 0) throw new Error(cli.stdout + cli.stderr);
fs.mkdirSync("docs/img", { recursive: true });
// página do PDF -> nome do arquivo
for (const [page, name] of [[1, "capa"], [2, "sumario"], [3, "capitulo"], [4, "tabela-grafico"], [5, "codigo-imagem"], [6, "quadros"]]) {
  run("pdftoppm", ["-png", "-r", "80", "-f", String(page), "-l", String(page), "-singlefile", pdf, path.join("docs/img", name)]);
}
console.log("imagens em docs/img/");
