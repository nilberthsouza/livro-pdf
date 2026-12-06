// Rede de segurança: a IA às vezes escreve fórmulas em LaTeX (\[ \text{a} \times \text{b} \]). Nem o PDF nem a página
// interpretam isso, então converte para texto legível.
// Fórmula em destaque vira uma linha "$$ ... $$", que o parser de blocos desenha como fórmula.

const SYMBOLS: [RegExp, string][] = [
  [/\\times\b/g, "x"],
  [/\\cdot\b/g, "x"],
  [/\\div\b/g, "/"],
  [/\\approx\b/g, "~"],
  [/\\geq?\b/g, ">="],
  [/\\leq?\b/g, "<="],
  [/\\neq\b/g, "!="],
  [/\\pm\b/g, "+/-"],
  [/\\(?:rightarrow|to)\b/g, "->"],
  [/\\%/g, "%"],
  [/\\\$/g, "$"],
  [/\\[,;:! ]/g, " "],
  [/\\(?:quad|qquad)\b/g, " "],
  [/\\(?:left|right)\b\s*/g, ""]
];

const wrap = (x: string) => (/^\s*[\w.,%$]+\s*$/.test(x) ? x.trim() : `(${x.trim()})`);

// \frac{a}{b} -> a / b (com parênteses quando não é um termo simples); repete para frações aninhadas
function frac(s: string): string {
  const re = /\\d?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g;
  let prev = "";
  while (prev !== s) {
    prev = s;
    s = s.replace(re, (_, a, b) => `${wrap(a)} / ${wrap(b)}`);
  }
  return s;
}

function inner(s: string): string {
  let out = s.replace(/\{,\}/g, ",");
  for (let i = 0; i < 3; i++) out = out.replace(/\\(?:text|mathrm|textbf|mathbf|mathit|textit|operatorname)\s*\{([^{}]*)\}/g, "$1");
  out = frac(out);
  for (const [re, to] of SYMBOLS) out = out.replace(re, to);
  out = out.replace(/\\sqrt\s*\{([^{}]*)\}/g, "raiz($1)").replace(/\^\{([^{}]*)\}/g, "^$1");
  out = out.replace(/\\[a-zA-Z]+/g, "").replace(/[{}]/g, "");
  return out.replace(/[ \t]{2,}/g, " ").trim();
}

const DISPLAY = /\\\[([\s\S]*?)\\\]|\$\$([\s\S]*?)\$\$/g;
const INLINE = /\\\(([\s\S]*?)\\\)/g;

export function cleanLatex(text: string): string {
  if (!text.includes("\\") && !text.includes("$$")) return text;
  let out = text.replace(DISPLAY, (_, a, b) => `\n\n$$ ${inner(String(a ?? b)).replace(/\s*\n\s*/g, " ")} $$\n\n`);
  out = out.replace(INLINE, (_, a) => inner(a));
  // sobras fora de delimitadores: só comandos conhecidos de matemática/texto, para não mexer em outros usos de "\"
  out = out.replace(
    /\\(?:text|mathrm|textbf|mathbf)\s*\{[^{}]*\}|\\(?:d?frac|times|cdot|div|approx|geq?|leq?|neq|pm|sqrt)\b[^\n]*/g,
    (m) => inner(m)
  );
  return out.replace(/\n{3,}/g, "\n\n");
}

// Sobrou comando LaTeX depois da limpeza?
export function findLatex(text: string): string[] {
  const m = text.match(/\\(?:text|mathrm|frac|dfrac|times|cdot|div|approx|geq?|leq?|sqrt|left|right|begin|end)\b|\\[[\]()]/g);
  return m ? [...new Set(m)].slice(0, 8) : [];
}
