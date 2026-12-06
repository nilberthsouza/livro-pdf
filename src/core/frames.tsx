import React from "react";
import { View, Text, StyleSheet } from "@react-pdf/renderer";
import type { FrameBox, FrameSpec } from "./frameSpec.js";

// Desenho dos quadros das ferramentas de gestão (fase 9d). Três formas cobrem todas as ferramentas: grade de caixas
// (SWOT, Eisenhower, BCG), colunas (PDCA, Kanban, 5S) e tabela (5W2H, OKR, RACI). Os títulos das caixas, as colunas e o
// "como usar" vêm do código; da IA só vêm os itens.

const INK = "#111827";
const MUTED = "#6b7280";
const LINE = "#d1d5db";
const PALETTE = ["#059669", "#dc2626", "#0284c7", "#d97706", "#6d28d9", "#be185d"];

const st = StyleSheet.create({
  box: { marginTop: 8, marginBottom: 12, padding: 10, borderWidth: 0.6, borderColor: LINE, borderRadius: 6, backgroundColor: "#fafafa" },
  title: { fontSize: 11, fontWeight: 700, color: INK, marginBottom: 2 },
  subtitle: { fontSize: 9, color: INK, marginBottom: 6, lineHeight: 1.35 },
  head: { color: "#ffffff", fontSize: 8.8, fontWeight: 700, paddingVertical: 3, paddingHorizontal: 5 },
  hint: { fontSize: 7.4, color: MUTED, paddingHorizontal: 5, paddingTop: 3 },
  item: { fontSize: 8.4, lineHeight: 1.35, marginBottom: 2.5, color: INK },
  blankLine: { borderBottomWidth: 0.5, borderColor: LINE, height: 13, marginBottom: 2 },
  about: { fontSize: 7.8, color: MUTED, marginTop: 7, lineHeight: 1.4 },
  note: { fontSize: 7.8, color: MUTED, marginTop: 4, lineHeight: 1.35 },
  tr: { flexDirection: "row" },
  cell: { padding: 3.5, borderRightWidth: 0.5, borderBottomWidth: 0.5, borderColor: "#9ca3af" },
  th: { backgroundColor: "#e5e7eb" },
  cellText: { fontSize: 8, lineHeight: 1.3, color: INK }
});

function BoxView({ b, color, blank, flex = 1, last }: { b: FrameBox; color: string; blank: boolean; flex?: number; last: boolean }) {
  return (
    <View style={{ flex, marginRight: last ? 0 : 5, borderWidth: 0.6, borderColor: color, borderRadius: 4 }}>
      <Text style={[st.head, { backgroundColor: color }]}>{b.title}</Text>
      {b.hint ? <Text style={st.hint}>{b.hint}</Text> : null}
      <View style={{ padding: 5 }}>
        {blank
          ? [0, 1, 2].map((k) => <View key={k} style={st.blankLine} />)
          : b.items.map((it, k) => (
              <Text key={k} style={st.item}>
                - {it}
              </Text>
            ))}
      </View>
    </View>
  );
}

function Grid({ spec }: { spec: FrameSpec }) {
  const rows: FrameBox[][] = [];
  for (let i = 0; i < spec.boxes.length; i += 2) rows.push(spec.boxes.slice(i, i + 2));
  return (
    <View>
      {rows.map((row, r) => (
        <View key={r} style={{ flexDirection: "row", marginBottom: 5 }} wrap={false}>
          {row.map((b, c) => (
            <BoxView key={c} b={b} color={PALETTE[(r * 2 + c) % PALETTE.length]} blank={spec.blank} last={c === row.length - 1} />
          ))}
        </View>
      ))}
    </View>
  );
}

function Columns({ spec }: { spec: FrameSpec }) {
  return (
    <View style={{ flexDirection: "row" }} wrap={false}>
      {spec.boxes.map((b, i) => (
        <BoxView key={i} b={b} color={PALETTE[i % PALETTE.length]} blank={spec.blank} last={i === spec.boxes.length - 1} />
      ))}
    </View>
  );
}

function Table({ spec }: { spec: FrameSpec }) {
  const total = spec.widths.reduce((n, w) => n + w, 0) || 1;
  const pct = (i: number) => `${((spec.widths[i] ?? 1) / total) * 100}%`;
  return (
    <View style={{ borderTopWidth: 0.5, borderLeftWidth: 0.5, borderColor: "#9ca3af" }}>
      <View style={st.tr} wrap={false} fixed>
        {spec.head.map((h, i) => (
          <View key={i} style={[st.cell, st.th, { width: pct(i) }]}>
            <Text style={[st.cellText, { fontWeight: 700 }]}>{h}</Text>
          </View>
        ))}
      </View>
      {spec.rows.map((r, ri) => (
        <View key={ri} style={st.tr} wrap={false}>
          {spec.head.map((_, i) => (
            <View key={i} style={[st.cell, { width: pct(i), minHeight: spec.blank ? 18 : undefined }]}>
              <Text style={st.cellText}>{r[i] ?? ""}</Text>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

export function Frame({ spec }: { spec: FrameSpec }) {
  // Tabela pode passar de página (o cabeçalho se repete); grade e colunas ficam inteiras.
  return (
    <View style={st.box} wrap={spec.layout === "table"}>
      <Text style={st.title} minPresenceAhead={60}>
        {spec.title}
      </Text>
      {spec.subtitle ? <Text style={st.subtitle}>{spec.subtitle}</Text> : null}
      {spec.layout === "grid" ? <Grid spec={spec} /> : null}
      {spec.layout === "columns" ? <Columns spec={spec} /> : null}
      {spec.layout === "table" ? <Table spec={spec} /> : null}
      <Text style={st.about}>Como usar: {spec.about}</Text>
      {spec.note ? <Text style={st.note}>{spec.note}</Text> : null}
    </View>
  );
}
