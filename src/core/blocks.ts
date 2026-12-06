import { cleanLatex } from "./latex.js";
import { parseChart, type ChartSpec } from "./chartSpec.js";
import { readFrameLine, type FrameSpec } from "./frameSpec.js";
import { BR, toDrawable } from "./sanitize.js";

export { BR };

/** Tipos de aviso: `> [!DICA] texto`. Os nomes em inglês do GitHub (NOTE, TIP, WARNING...) também valem. */
export type CalloutKind = "nota" | "dica" | "atencao" | "importante";

export type Block =
  | { t: "h"; level: number; text: string }
  | { t: "p"; text: string }
  | { t: "formula"; text: string }
  | { t: "quote"; text: string }
  | { t: "callout"; kind: CalloutKind; text: string }
  | { t: "li"; ordered: boolean; n: number; level: number; text: string }
  | { t: "table"; rows: string[][] }
  | { t: "code"; lang: string; lines: string[] }
  | { t: "image"; src: string; alt: string; data?: { data: Buffer; format: "png" | "jpg"; width: number; height: number } }
  | { t: "pagebreak" }
  | { t: "chart"; spec: ChartSpec }
  | { t: "frame"; spec: FrameSpec };

const CALLOUTS: Record<string, CalloutKind> = {
  note: "nota", nota: "nota", info: "nota",
  tip: "dica", dica: "dica",
  warning: "atencao", atencao: "atencao", atenção: "atencao", caution: "atencao", cuidado: "atencao",
  important: "importante", importante: "importante"
};

const PAGEBREAK = /^(?:<!--\s*(?:pagebreak|quebra)\s*-->|\\(?:newpage|pagebreak)|\[\[\s*(?:QUEBRA|PAGEBREAK)\s*\]\])$/i;

// Linha de tabela: começa e termina com "|" (ou só começa).
const isRow = (l: string) => l.trim().startsWith("|");

function splitRow(line: string): string[] {
  const t = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return t.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
}

/** Converte o Markdown de um capítulo em blocos prontos para desenhar. Nunca lança erro: o que não entende vira parágrafo. */
export function parseBlocks(md: string): Block[] {
  const src = cleanLatex(md).replace(/\r/g, "").replace(/<br\s*\/?>/gi, BR).split("\n");
  const blocks: Block[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) blocks.push({ t: "p", text: toDrawable(para.join(" ")) });
    para = [];
  };
  const dropStrayJson = () => {
    // se o marcador veio dentro de um bloco de código, sobra uma linha "json" solta antes dele
    const prev = blocks[blocks.length - 1];
    if (prev && prev.t === "p" && /^json$/i.test(prev.text.trim())) blocks.pop();
  };

  for (let i = 0; i < src.length; i++) {
    const raw = src[i];
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    // Bloco de código: ``` ... ```  (o conteúdo não é interpretado)
    const fence = line.match(/^(`{3,}|~{3,})\s*([\w+#.-]*)\s*$/);
    if (fence) {
      flush();
      const lines: string[] = [];
      let j = i + 1;
      while (j < src.length && !src[j].trim().startsWith(fence[1])) lines.push(src[j++]);
      i = j; // pula a cerca de fechamento (se faltar, o bloco vai até o fim)
      blocks.push({ t: "code", lang: fence[2] || "", lines: lines.map((l) => toDrawable(l.replace(/\t/g, "    ").replace(new RegExp(BR, "g"), "\n"))) });
      continue;
    }
    if (PAGEBREAK.test(line)) {
      flush();
      blocks.push({ t: "pagebreak" });
      continue;
    }
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(line)) {
      flush();
      continue;
    }
    // Gráfico: [[GRAFICO {json}]]. JSON inválido: a linha some (o leitor nunca vê JSON cru).
    if (/^\[\[\s*GRAFICO/i.test(line)) {
      flush();
      const m = line.match(/^\[\[\s*GRAFICO\s*(\{.*\})\s*\]\]$/i);
      let spec: ChartSpec | null = null;
      try {
        spec = m ? parseChart(JSON.parse(m[1])) : null;
      } catch {
        spec = null;
      }
      dropStrayJson();
      if (spec) blocks.push({ t: "chart", spec });
      continue;
    }
    // Quadro de ferramenta de gestão: [[QUADRO {json}]]. Inválido: some.
    if (/^\[\[\s*QUADRO/i.test(line)) {
      flush();
      dropStrayJson();
      const { spec } = readFrameLine(line);
      if (spec) blocks.push({ t: "frame", spec });
      continue;
    }
    // Imagem sozinha na linha: ![legenda](caminho.png)
    const img = line.match(/^!\[([^\]]*)\]\(\s*([^)\s]+)(?:\s+"[^"]*")?\s*\)$/);
    if (img) {
      flush();
      blocks.push({ t: "image", alt: toDrawable(img[1]), src: img[2] });
      continue;
    }
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      flush();
      blocks.push({ t: "h", level: h[1].length, text: toDrawable(h[2].replace(/\*+/g, "").trim()) });
      continue;
    }
    // Fórmula em destaque: $$ ... $$ (o LaTeX já foi convertido em texto por cleanLatex)
    const fm = line.match(/^\$\$\s*(.+?)\s*\$\$$/);
    if (fm) {
      flush();
      blocks.push({ t: "formula", text: toDrawable(fm[1].replace(/\*+/g, "")) });
      continue;
    }
    if (isRow(line)) {
      flush();
      const rows: string[][] = [];
      while (i < src.length && isRow(src[i])) {
        const cells = splitRow(src[i]);
        if (!cells.every((c) => /^:?-{2,}:?$/.test(c))) rows.push(cells.map(toDrawable));
        i++;
      }
      i--;
      if (rows.length) blocks.push({ t: "table", rows });
      continue;
    }
    // Citação e avisos: linhas seguidas começando por ">"
    if (line.startsWith(">")) {
      flush();
      const quoted: string[] = [];
      let j = i;
      while (j < src.length && src[j].trim().startsWith(">")) quoted.push(src[j++].trim().replace(/^>\s?/, ""));
      i = j - 1;
      blocks.push(...quoteBlocks(quoted));
      continue;
    }
    const li = raw.match(/^(\s*)(?:([-*+•])|(\d+)[.)])\s+(.*)$/);
    if (li) {
      flush();
      const indent = li[1].replace(/\t/g, "    ").length;
      const level = Math.min(3, Math.floor(indent / 2));
      blocks.push({ t: "li", ordered: li[3] !== undefined, n: li[3] ? Number(li[3]) : 0, level, text: toDrawable(li[4]) });
      continue;
    }
    para.push(line);
  }
  flush();
  return blocks;
}

function quoteBlocks(quoted: string[]): Block[] {
  const first = quoted[0]?.match(/^\[!\s*([A-Za-zÀ-ÿ]+)\s*\]\s*(.*)$/);
  const kind = first ? CALLOUTS[first[1].toLowerCase()] : undefined;
  if (first && kind) {
    const text = [first[2], ...quoted.slice(1)].filter((x) => x.trim()).join(" ");
    return [{ t: "callout", kind, text: toDrawable(text.replace(/\*\*/g, "")) }];
  }
  return [{ t: "quote", text: toDrawable(quoted.join(" ").replace(/\s+/g, " ").trim()) }];
}

// Compara títulos ignorando acento, caixa, pontuação e a numeração do começo ("Capítulo 3 —", "3.").
function titleKey(s: string): string {
  return s
    .replace(/\*+/g, "")
    .replace(/^\s*(cap[ií]tulo\s*)?\d+\s*[-–—:.)]*\s*/i, "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * O capítulo já abre com o título dele no PDF. Se o texto começa com o mesmo título (ou o de outro capítulo),
 * tira esse primeiro título para não aparecer duas vezes.
 */
export function dropRepeatedTitle(md: string, title: string, allTitles: string[] = []): string {
  const lines = md.replace(/\r/g, "").split("\n");
  const first = lines.findIndex((l) => l.trim() !== "");
  if (first < 0) return md;
  const h = lines[first].trim().match(/^#{1,4}\s+(.*)$/);
  if (!h) return md;
  const key = titleKey(h[1]);
  if (!key) return md;
  const same = (t: string) => {
    const k = titleKey(t);
    return k !== "" && (k === key || (Math.min(k.length, key.length) >= 8 && (k.includes(key) || key.includes(k))));
  };
  if (![title, ...allTitles].some(same)) return md;
  return lines.slice(first + 1).join("\n").replace(/^\s*\n/, "");
}

/** Percorre os blocos de imagem (para resolver os arquivos antes de desenhar). */
export const imageBlocks = (blocks: Block[]) => blocks.filter((b): b is Extract<Block, { t: "image" }> => b.t === "image");
