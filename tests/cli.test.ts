import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const here = path.dirname(fileURLToPath(import.meta.url));
const cli = path.join(here, "..", "src", "cli.ts");
const run = (...args: string[]) => spawnSync(process.execPath, ["--import", "tsx", cli, ...args], { encoding: "utf8" });

test("init, check e build pela linha de comando", () => {
  const d = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "lp-cli-")), "livro");
  const init = run("init", d, "--titulo", "Livro CLI", "--autor", "Eu");
  assert.equal(init.status, 0, init.stderr);
  const check = run("check", d);
  assert.equal(check.status, 0, check.stdout + check.stderr);
  const out = path.join(d, "saida", "x.pdf");
  const build = run("build", d, "-o", out);
  assert.equal(build.status, 0, build.stderr);
  assert.match(build.stdout, /PDF gerado/);
  assert.equal(fs.readFileSync(out).subarray(0, 5).toString(), "%PDF-");
});

test("check sai com código 1 quando há erro; build recusa sem --forcar", () => {
  const d = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "lp-cli-")), "livro");
  run("init", d, "--titulo", "L");
  fs.writeFileSync(path.join(d, "capitulos", "01-introducao.md"), "# Intro\n\nTODO escrever");
  assert.equal(run("check", d).status, 1);
  const b = run("build", d, "-o", path.join(d, "x.pdf"));
  assert.equal(b.status, 1);
  assert.match(b.stderr, /FALHOU/);
  assert.equal(run("build", d, "-o", path.join(d, "x.pdf"), "--forcar").status, 0);
});

test("ajuda e comando desconhecido", () => {
  assert.match(run("--help").stdout, /livro-pdf/);
  const r = run("voar", "x");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /desconhecido/);
});
