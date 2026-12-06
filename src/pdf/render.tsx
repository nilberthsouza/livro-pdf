import React from "react";
import { Image, Link, Text, View, StyleSheet } from "@react-pdf/renderer";
import { Chart } from "../core/charts.js";
import { Frame } from "../core/frames.js";
import { BR, type Block, type CalloutKind } from "../core/blocks.js";
import { darken, tint, type Layout } from "./page.js";
import type { ImageData } from "./image.js";

type Style = import("@react-pdf/renderer").TextProps["style"];

const CALLOUT: Record<CalloutKind, { label: string; color: string }> = {
  nota: { label: "NOTA", color: "#0369a1" },
  dica: { label: "DICA", color: "#047857" },
  atencao: { label: "ATENÇÃO", color: "#b45309" },
  importante: { label: "IMPORTANTE", color: "#b91c1c" }
};

const linkStyle = { color: "#0369a1", textDecoration: "underline" as const };

// Texto com negrito (**x**), itálico (*x*), código (`x`) e links ([t](https://...), endereço solto, e-mail).
export function Inline({ text: raw, style }: { text: string; style?: Style }) {
  const text = raw.replace(new RegExp(BR, "g"), "\n");
  const parts: React.ReactNode[] = [];
  const re = /`([^`\n]+)`|\[([^\]\n]+)\]\(((?:https?:\/\/|mailto:)[^\s)]+)\)|(https?:\/\/[^\s<>()[\]]*[^\s<>()[\].,;:!?])|([\w.+-]+@[\w-]+(?:\.[\w-]+)+)|\*\*(.+?)\*\*|__(.+?)__|\*(.+?)\*/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    if (m[1] !== undefined)
      parts.push(
        <Text key={k++} style={{ fontFamily: "Courier", fontSize: 0.92 * 10, color: "#9f1239" }}>
          {m[1]}
        </Text>
      );
    else if (m[3] !== undefined)
      parts.push(
        <Link key={k++} src={m[3]} style={linkStyle}>
          {m[2]}
        </Link>
      );
    else if (m[4] !== undefined)
      parts.push(
        <Link key={k++} src={m[4]} style={linkStyle}>
          {m[4]}
        </Link>
      );
    else if (m[5] !== undefined)
      parts.push(
        <Link key={k++} src={`mailto:${m[5]}`} style={linkStyle}>
          {m[5]}
        </Link>
      );
    else if (m[6] !== undefined || m[7] !== undefined)
      parts.push(
        <Text key={k++} style={{ fontWeight: 700 }}>
          {m[6] ?? m[7]}
        </Text>
      );
    else
      parts.push(
        <Text key={k++} style={{ fontStyle: "italic" }}>
          {m[8]}
        </Text>
      );
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <Text style={style}>{parts}</Text>;
}

/** Quebra uma linha de código em pedaços que cabem na largura (a fonte de código tem largura fixa). */
export function wrapCodeLine(line: string, max: number): string[] {
  if (line.length <= max) return [line];
  const out: string[] = [];
  for (let i = 0; i < line.length; i += max) out.push((i ? "  " : "") + line.slice(i, i + max - (i ? 2 : 0)));
  return out;
}

/** Pesos das colunas de uma tabela: cada coluna proporcional ao texto mais longo dela (entre limites). */
export function columnWeights(rows: string[][]): number[] {
  const cols = Math.max(...rows.map((r) => r.length));
  const raw = Array.from({ length: cols }, (_, c) => Math.min(40, Math.max(6, ...rows.map((r) => (r[c] ?? "").length + 2))));
  return raw;
}

export function Blocks({ blocks, accent, layout }: { blocks: Block[]; accent: string; layout: Layout }) {
  const fs = layout.fontSize;
  const ink = darken(accent);
  const s = StyleSheet.create({
    p: { fontSize: fs, lineHeight: 1.55, marginBottom: 7, textAlign: "justify" },
    h1: { fontSize: fs + 5.5, fontWeight: 700, marginTop: 14, marginBottom: 6 },
    h2: { fontSize: fs + 3, fontWeight: 700, marginTop: 14, marginBottom: 5, color: ink },
    h3: { fontSize: fs + 1, fontWeight: 700, marginTop: 10, marginBottom: 4 },
    h4: { fontSize: fs, fontWeight: 700, marginTop: 8, marginBottom: 3, color: "#4b5563" },
    formula: { backgroundColor: "#f3f4f6", borderLeftWidth: 3, borderLeftColor: ink, paddingVertical: 6, paddingHorizontal: 10, marginTop: 2, marginBottom: 9, fontSize: fs, lineHeight: 1.5 },
    quote: { borderLeftWidth: 2, borderLeftColor: "#9ca3af", paddingLeft: 10, marginTop: 2, marginBottom: 9, fontSize: fs, lineHeight: 1.5, fontStyle: "italic", color: "#4b5563" },
    li: { flexDirection: "row", marginBottom: 3.5 },
    liMark: { width: 16, fontSize: fs },
    liText: { flex: 1, fontSize: fs, lineHeight: 1.5 },
    table: { marginTop: 4, marginBottom: 10, borderTopWidth: 0.5, borderLeftWidth: 0.5, borderColor: "#9ca3af" },
    tr: { flexDirection: "row" },
    td: { padding: 4, borderRightWidth: 0.5, borderBottomWidth: 0.5, borderColor: "#9ca3af" },
    tdText: { fontSize: fs - 1.5, lineHeight: 1.35 },
    code: { backgroundColor: "#f3f4f6", borderWidth: 0.5, borderColor: "#d1d5db", borderRadius: 3, padding: 8, marginTop: 2, marginBottom: 10 },
    codeLine: { fontFamily: "Courier", fontSize: 8.5, lineHeight: 1.35, color: "#111827" }
  });
  const codeMax = Math.max(20, Math.floor((layout.content - 20) / (8.5 * 0.6)));
  const hStyle = [s.h1, s.h2, s.h3, s.h4];

  // Fragmento (não View): a quebra de página só funciona em filhos diretos da página.
  return (
    <>
      {blocks.map((b, i) => {
        switch (b.t) {
          case "h":
            return (
              <Text key={i} style={hStyle[Math.min(3, b.level - 1)]} minPresenceAhead={40}>
                {b.text}
              </Text>
            );
          case "chart":
            return <Chart key={i} spec={b.spec} />;
          case "frame":
            return <Frame key={i} spec={b.spec} />;
          case "formula":
            return (
              <Text key={i} style={s.formula}>
                {b.text}
              </Text>
            );
          case "quote":
            return <Inline key={i} text={b.text} style={s.quote} />;
          case "p":
            return <Inline key={i} text={b.text} style={s.p} />;
          case "pagebreak":
            return <View key={i} break style={{ height: 1 }} />;
          case "callout": {
            const c = CALLOUT[b.kind];
            return (
              <View key={i} wrap={false} style={{ backgroundColor: tint(c.color), borderLeftWidth: 3, borderLeftColor: c.color, padding: 8, marginTop: 2, marginBottom: 10 }}>
                <Text style={{ fontSize: fs - 2.5, fontWeight: 700, color: c.color, marginBottom: 3, letterSpacing: 1 }}>{c.label}</Text>
                <Inline text={b.text} style={{ fontSize: fs, lineHeight: 1.5, color: "#1f2937" }} />
              </View>
            );
          }
          case "li":
            return (
              <View key={i} style={[s.li, { paddingLeft: 6 + b.level * 16 }]} wrap={false}>
                <Text style={s.liMark}>{b.ordered ? `${b.n}.` : b.level === 0 ? "•" : "–"}</Text>
                <Inline text={b.text} style={s.liText} />
              </View>
            );
          case "code":
            return (
              <View key={i} style={s.code}>
                {b.lines.flatMap((l) => wrapCodeLine(l, codeMax)).map((l, n) => (
                  <Text key={n} style={s.codeLine} wrap={false}>
                    {l === "" ? " " : l.replace(/^ +/, (m) => " ".repeat(m.length))}
                  </Text>
                ))}
              </View>
            );
          case "image": {
            const img = b.data as ImageData | undefined;
            if (!img) return null;
            const maxH = layout.height * 0.5;
            let w = Math.min(layout.content, img.width * 0.75);
            let h = (w * img.height) / img.width;
            if (h > maxH) {
              h = maxH;
              w = (h * img.width) / img.height;
            }
            return (
              <View key={i} wrap={false} style={{ alignItems: "center", marginTop: 4, marginBottom: 10 }}>
                <Image src={{ data: img.data, format: img.format }} style={{ width: w, height: h }} />
                {b.alt ? <Text style={{ fontSize: fs - 2, color: "#6b7280", marginTop: 4, fontStyle: "italic", textAlign: "center" }}>{b.alt}</Text> : null}
              </View>
            );
          }
          case "table": {
            const weights = columnWeights(b.rows);
            return (
              <View key={i} style={s.table}>
                {b.rows.map((row, r) => (
                  <View key={r} style={[s.tr, r === 0 ? { backgroundColor: "#e5e7eb" } : {}]} wrap={false}>
                    {weights.map((wt, c) => (
                      <View key={c} style={[s.td, { flex: wt }]}>
                        <Inline text={row[c] ?? ""} style={r === 0 ? [s.tdText, { fontWeight: 700 }] : s.tdText} />
                      </View>
                    ))}
                  </View>
                ))}
              </View>
            );
          }
        }
      })}
    </>
  );
}
