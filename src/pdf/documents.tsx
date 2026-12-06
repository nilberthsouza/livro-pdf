import React from "react";
import { Document, Page, Text, View, Image, StyleSheet, Font } from "@react-pdf/renderer";
import { Blocks } from "./render.js";
import { darken, type Layout } from "./page.js";
import { toDrawable } from "../core/sanitize.js";
import type { Block } from "../core/blocks.js";
import type { ImageData } from "./image.js";
import type { Theme } from "../core/book.js";

// O renderer hifeniza com a regra do inglês ("estratég-icas"). A palavra nunca é partida: a linha só quebra entre palavras.
Font.registerHyphenationCallback((word) => [word]);

const T = toDrawable;

export function CoverDoc(props: { layout: Layout; theme: Theme; title: string; subtitle?: string; author?: string; kicker?: string; date?: string; version?: string; image?: ImageData | null }) {
  const { layout: L, theme } = props;
  return (
    <Document title={T(props.title)} author={props.author ? T(props.author) : undefined}>
      <Page size={[L.width, L.height]} style={{ padding: L.margin + 2, justifyContent: "center", backgroundColor: theme.coverBg, color: theme.coverFg }}>
        <View style={{ flexDirection: "row", height: 10, marginBottom: 40 }}>
          {theme.bands.slice(0, 6).map((c) => (
            <View key={c} style={{ flex: 1, backgroundColor: c }} />
          ))}
        </View>
        {props.image ? <Image src={{ data: props.image.data, format: props.image.format }} style={{ width: "100%", height: L.height * 0.28, objectFit: "cover", marginBottom: 28, borderRadius: 4 }} /> : null}
        {props.kicker ? <Text style={{ fontSize: 11, letterSpacing: 3, color: theme.bands[0], marginBottom: 18 }}>{T(props.kicker).toUpperCase()}</Text> : null}
        <Text style={{ fontSize: L.size === "A5" ? 28 : 34, fontWeight: 700, marginBottom: 10 }}>{T(props.title)}</Text>
        {props.subtitle ? <Text style={{ fontSize: 17, opacity: 0.85, marginBottom: 36 }}>{T(props.subtitle)}</Text> : null}
        {props.author ? <Text style={{ fontSize: 12, opacity: 0.8, marginBottom: 4 }}>{T(props.author)}</Text> : null}
        {props.date ? <Text style={{ fontSize: 12, opacity: 0.8, marginBottom: 4 }}>{T(props.date)}</Text> : null}
        {props.version ? <Text style={{ fontSize: 10, opacity: 0.7 }}>Versão {T(props.version)}</Text> : null}
      </Page>
    </Document>
  );
}

export type TocEntry = { label: string; title: string; area: string; page?: number };

export function TocDoc(props: { layout: Layout; colors: Map<string, string>; entries: TocEntry[]; disclaimer?: string }) {
  const { layout: L } = props;
  const groups: { area: string; items: TocEntry[] }[] = [];
  for (const e of props.entries) {
    let g = groups[groups.length - 1];
    if (!g || g.area !== e.area) groups.push((g = { area: e.area, items: [] }));
    g.items.push(e);
  }
  const st = StyleSheet.create({
    page: { padding: L.margin, fontSize: L.fontSize, color: "#111827" },
    title: { fontSize: 24, fontWeight: 700, marginBottom: 18 },
    area: { fontSize: 9.5, fontWeight: 700, letterSpacing: 1.5, marginTop: 14, marginBottom: 6 },
    row: { flexDirection: "row", marginBottom: 4 },
    num: { width: 30, fontWeight: 700, fontSize: 10 },
    name: { flex: 1, fontSize: 10.5 },
    pageNo: { width: 28, textAlign: "right", fontSize: 10.5, color: "#4b5563" }
  });
  return (
    <Document>
      <Page size={[L.width, L.height]} style={st.page}>
        <Text style={st.title}>Sumário</Text>
        {groups.map((g, gi) => {
          const color = props.colors.get(g.area) ?? "#1B7A68";
          return (
            <View key={gi}>
              <Text style={[st.area, { color: darken(color), borderBottomWidth: 1, borderBottomColor: color, paddingBottom: 3 }]}>{T(g.area).toUpperCase()}</Text>
              {g.items.map((it, i) => (
                <View key={i} style={st.row}>
                  <Text style={[st.num, { color: darken(color) }]}>{T(it.label)}</Text>
                  <Text style={st.name}>{T(it.title)}</Text>
                  {it.page ? <Text style={st.pageNo}>{it.page}</Text> : null}
                </View>
              ))}
            </View>
          );
        })}
        {props.disclaimer ? <Text style={{ fontSize: 8.5, color: "#6b7280", marginTop: 18, lineHeight: 1.4 }}>{T(props.disclaimer)}</Text> : null}
      </Page>
    </Document>
  );
}

export function ChapterDoc(props: { layout: Layout; color: string; kicker: string; title: string; blocks: Block[] }) {
  const { layout: L } = props;
  const ink = darken(props.color);
  return (
    <Document>
      <Page size={[L.width, L.height]} style={{ padding: L.margin, paddingBottom: L.margin + 6, fontSize: L.fontSize, color: "#111827" }}>
        <View style={{ height: 6, backgroundColor: props.color, marginHorizontal: -L.margin, marginTop: -L.margin, marginBottom: 40 }} />
        <Text style={{ fontSize: 9.5, letterSpacing: 2, color: ink, marginBottom: 8 }}>{T(props.kicker).toUpperCase()}</Text>
        <Text style={{ fontSize: L.size === "A5" ? 19 : 22, fontWeight: 700, marginBottom: 12 }}>{T(props.title)}</Text>
        <Blocks blocks={props.blocks} accent={props.color} layout={L} />
      </Page>
    </Document>
  );
}

export function GlossaryDoc(props: { layout: Layout; color: string; terms: { term: string; meaning: string }[] }) {
  const { layout: L } = props;
  return (
    <Document>
      <Page size={[L.width, L.height]} style={{ padding: L.margin, fontSize: L.fontSize, color: "#111827" }}>
        <View style={{ height: 6, backgroundColor: props.color, marginHorizontal: -L.margin, marginTop: -L.margin, marginBottom: 40 }} />
        <Text style={{ fontSize: 9.5, letterSpacing: 2, color: darken(props.color), marginBottom: 8 }}>ANEXO</Text>
        <Text style={{ fontSize: 22, fontWeight: 700, marginBottom: 16 }}>Glossário</Text>
        {props.terms.map((t) => (
          <View key={t.term} wrap={false} style={{ marginBottom: 9, paddingLeft: 10, borderLeftWidth: 2, borderLeftColor: props.color }}>
            <Text style={{ fontSize: 10.5, fontWeight: 700, marginBottom: 2 }}>{T(t.term)}</Text>
            <Text style={{ fontSize: 10, lineHeight: 1.45, color: "#374151" }}>{T(t.meaning)}</Text>
          </View>
        ))}
      </Page>
    </Document>
  );
}
