// A fonte padrão do PDF (Helvetica, tabela WinAnsi) não tem setas, símbolos matemáticos nem emojis.
// `sanitize` troca o que tem equivalente em ASCII e tira o resto; `unsupportedChars` diz o que sobraria
// (usado pela conferência para avisar o autor antes de gerar o PDF).

const MAP: [RegExp, string][] = [
  [/[→⇒➔➜➡]/g, "->"],
  [/[←⇐⬅]/g, "<-"],
  [/[↔⇔]/g, "<->"],
  [/[−‒]/g, "-"],
  [/×/g, "x"],
  [/÷/g, "/"],
  [/≥/g, ">="],
  [/≤/g, "<="],
  [/≠/g, "!="],
  [/≈/g, "~"],
  [/∞/g, "infinito"],
  [/[✓✔☑]/g, "(ok)"],
  [/[✗✘☒]/g, "(x)"],
  [/[“”„]/g, '"'],
  [/[‘’‚]/g, "'"],
  [/[   ]/g, " "],
  [/[    ]/g, " "],
  [/…/g, "..."],
  [/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}‍]/gu, ""]
];

export function sanitize(s: string): string {
  let out = s;
  for (const [re, to] of MAP) out = out.replace(re, to);
  return out;
}

// Caracteres que a fonte padrão desenha: ASCII, Latin-1 (acentos do português) e alguns da WinAnsi (— – • € ™).
const WIN_ANSI_EXTRA = new Set("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ".split(""));
export function isDrawable(ch: string): boolean {
  const c = ch.codePointAt(0)!;
  return c === 1 || c === 9 || c === 10 || (c >= 32 && c <= 126) || (c >= 160 && c <= 255) || WIN_ANSI_EXTRA.has(ch);
}

/** Caracteres do texto que o PDF não consegue desenhar mesmo depois de `sanitize` (sem repetição). */
export function unsupportedChars(text: string): string[] {
  const seen = new Set<string>();
  for (const ch of sanitize(text)) if (!isDrawable(ch)) seen.add(ch);
  return [...seen];
}

/** `sanitize` e troca por "?" o que a fonte ainda não desenha, para nunca sair um quadrado ou um buraco. */
export function toDrawable(s: string): string {
  return [...sanitize(s)].map((ch) => (isDrawable(ch) ? ch : "?")).join("");
}

/** Marcador de quebra de linha dentro de célula de tabela e de parágrafo (vira "\n" só na hora de desenhar). */
export const BR = "\u0001";
