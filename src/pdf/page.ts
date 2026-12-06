import type { BookConfig, Theme } from "../core/book.js";

// Tamanhos de página em pontos (1 pt = 1/72 polegada).
export const PAGE_POINTS = { A4: [595.28, 841.89], A5: [419.53, 595.28], LETTER: [612, 792] } as const;

export type Layout = {
  size: "A4" | "A5" | "LETTER";
  width: number;
  height: number;
  margin: number;
  /** Largura útil do texto, em pontos. */
  content: number;
  fontSize: number;
};

export function layoutOf(config: Pick<BookConfig, "pageSize" | "theme">): Layout {
  const [width, height] = PAGE_POINTS[config.pageSize];
  const margin = config.pageSize === "A5" ? 40 : 54;
  return { size: config.pageSize, width, height, margin, content: width - margin * 2, fontSize: config.theme.fontSize };
}

/** Escurece uma cor #RRGGBB (0 a 1) para o texto colorido ter contraste no papel branco. */
export function darken(color: string, amount = 0.35): string {
  const n = parseInt(color.slice(1), 16);
  const ch = (shift: number) => Math.round(((n >> shift) & 255) * (1 - amount));
  return "#" + [16, 8, 0].map((s) => ch(s).toString(16).padStart(2, "0")).join("");
}

/** Mistura a cor com branco (0 a 1) para fundos suaves. */
export function tint(color: string, amount = 0.85): string {
  const n = parseInt(color.slice(1), 16);
  const ch = (shift: number) => Math.round(((n >> shift) & 255) * (1 - amount) + 255 * amount);
  return "#" + [16, 8, 0].map((s) => ch(s).toString(16).padStart(2, "0")).join("");
}

/** A cor de cada parte do livro, na ordem em que as partes aparecem pela primeira vez. */
export function areaPalette(areas: string[], theme: Theme): Map<string, string> {
  const map = new Map<string, string>();
  for (const a of areas) if (!map.has(a)) map.set(a, theme.bands[map.size % theme.bands.length]);
  return map;
}
