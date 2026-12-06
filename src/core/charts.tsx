import React from "react";
import { Svg, Rect, Line, Circle, G, Text as SvgText, View, Text, StyleSheet } from "@react-pdf/renderer";
import { parseChart, type ChartSpec } from "./chartSpec.js";
export { parseChart };
export type { ChartSpec };

/* ------------------------------------------------------------------ desenho */

const GREEN = "#059669";
const GRAY = "#9ca3af";
const INK = "#111827";
const MUTED = "#6b7280";
const AMBER = "#f59e0b";
const PALETTE = ["#059669", "#dc2626", "#0284c7", "#d97706"];
const PHASES = ["#0369a1", "#6d28d9", "#047857", "#be185d"];

const st = StyleSheet.create({
  box: { marginTop: 8, marginBottom: 12, padding: 10, borderWidth: 0.6, borderColor: "#d1d5db", borderRadius: 6, backgroundColor: "#fafafa" },
  title: { fontSize: 11, fontWeight: 700, color: INK, marginBottom: 2 },
  caption: { fontSize: 8.6, color: MUTED, marginBottom: 6, lineHeight: 1.35 },
  note: { fontSize: 7.8, color: MUTED, marginTop: 6, lineHeight: 1.35 },
  legRow: { flexDirection: "row", paddingVertical: 2.5, borderBottomWidth: 0.4, borderColor: "#e5e7eb" },
  legNum: { width: 16, fontSize: 8.5, color: MUTED },
  legName: { flex: 1, fontSize: 8.8, color: INK },
  legVal: { width: 84, fontSize: 8.5, color: INK, textAlign: "right" },
  legPct: { width: 44, fontSize: 8.5, color: MUTED, textAlign: "right" }
});

const nf = (n: number, dec = 0) => n.toLocaleString("pt-BR", { maximumFractionDigits: dec, minimumFractionDigits: 0 });
function fmt(n: number, unit: string) {
  if (unit === "R$") return `R$ ${nf(n)}`;
  if (unit === "%") return `${nf(n, 1)}%`;
  return unit ? `${nf(n, 1)} ${unit}` : nf(n, 1);
}

function Pareto({ spec }: { spec: Extract<ChartSpec, { kind: "pareto" }> }) {
  const items = [...spec.items].sort((a, b) => b.value - a.value);
  const total = items.reduce((n, i) => n + i.value, 0);
  let acc = 0;
  const rows = items.map((i) => {
    acc += i.value;
    return { ...i, pct: (i.value / total) * 100, cum: (acc / total) * 100 };
  });
  const top = rows.findIndex((r) => r.cum >= 80) + 1 || rows.length; // quantos itens passam de 80% do total
  const W = 471;
  const H = 176;
  const x0 = 34;
  const x1 = W - 34;
  const y0 = 10;
  const y1 = H - 22;
  const plotH = y1 - y0;
  const slot = (x1 - x0) / rows.length;
  const bw = slot * 0.6;
  const cx = (i: number) => x0 + slot * i + slot / 2;
  const cy = (cum: number) => y1 - (cum / 100) * plotH;

  return (
    <>
      <Text style={st.caption}>
        {top === 1 ? "O primeiro item concentra" : `Os ${top} primeiros itens concentram`} {nf(rows[top - 1].cum)}% do total
        {spec.unit ? ` (${spec.unit})` : ""}. É por aí que vale começar.
      </Text>
      <Svg width={W} height={H}>
        {[0, 0.5, 1].map((f) => (
          <G key={f}>
            <Line x1={x0} y1={y1 - f * plotH} x2={x1} y2={y1 - f * plotH} stroke="#e5e7eb" strokeWidth={0.5} />
            <SvgText x={x0 - 4} y={y1 - f * plotH + 3} fill={MUTED} style={{ fontSize: 7 }} textAnchor="end">
              {nf(total * f, total * f < 10 ? 1 : 0)}
            </SvgText>
            <SvgText x={x1 + 4} y={y1 - f * plotH + 3} fill={MUTED} style={{ fontSize: 7 }} textAnchor="start">
              {nf(f * 100)}%
            </SvgText>
          </G>
        ))}
        <Line x1={x0} y1={cy(80)} x2={x1} y2={cy(80)} stroke={AMBER} strokeWidth={0.9} strokeDasharray="4 3" />
        <SvgText x={x1 - 2} y={cy(80) - 3} fill={AMBER} style={{ fontSize: 7 }} textAnchor="end">
          80%
        </SvgText>
        {rows.map((r, i) => (
          <G key={i}>
            <Rect x={cx(i) - bw / 2} y={y1 - (r.value / total) * plotH} width={bw} height={(r.value / total) * plotH} fill={i < top ? GREEN : GRAY} />
            <SvgText x={cx(i)} y={y1 + 12} fill={INK} style={{ fontSize: 8 }} textAnchor="middle">
              {String(i + 1)}
            </SvgText>
          </G>
        ))}
        {rows.slice(1).map((r, i) => (
          <Line key={i} x1={cx(i)} y1={cy(rows[i].cum)} x2={cx(i + 1)} y2={cy(r.cum)} stroke={INK} strokeWidth={1.2} />
        ))}
        {rows.map((r, i) => (
          <Circle key={i} cx={cx(i)} cy={cy(r.cum)} r={2.4} fill={INK} />
        ))}
      </Svg>
      <View style={{ marginTop: 4 }}>
        {rows.map((r, i) => (
          <View key={i} style={st.legRow} wrap={false}>
            <Text style={st.legNum}>{i + 1}</Text>
            <Text style={[st.legName, i < top ? { fontWeight: 700 } : {}]}>{r.name}</Text>
            <Text style={st.legVal}>{fmt(r.value, spec.unit)}</Text>
            <Text style={st.legPct}>{nf(r.pct, 1)}%</Text>
            <Text style={st.legPct}>{nf(r.cum)}% ac.</Text>
          </View>
        ))}
      </View>
    </>
  );
}

function Bars({ spec }: { spec: Extract<ChartSpec, { kind: "bars" }> }) {
  const max = Math.max(spec.max ?? 0, spec.target?.value ?? 0, ...spec.items.map((i) => i.value), 0.0001);
  return (
    <View>
      {spec.items.map((i, k) => (
        <View key={k} style={{ flexDirection: "row", alignItems: "center", marginBottom: 6 }} wrap={false}>
          <Text style={{ width: "34%", fontSize: 8.8, color: INK, paddingRight: 6 }}>{i.name}</Text>
          <View style={{ flex: 1, height: 13, backgroundColor: "#e5e7eb", borderRadius: 3, position: "relative" }}>
            <View style={{ width: `${Math.max(1.5, (i.value / max) * 100)}%`, height: 13, backgroundColor: GREEN, borderRadius: 3 }} />
            {spec.target ? (
              <View style={{ position: "absolute", top: -3, left: `${Math.min(100, (spec.target.value / max) * 100)}%`, width: 1.4, height: 19, backgroundColor: AMBER }} />
            ) : null}
          </View>
          <Text style={{ width: 62, fontSize: 8.8, fontWeight: 700, color: INK, textAlign: "right" }}>{fmt(i.value, spec.unit)}</Text>
        </View>
      ))}
      {spec.target?.label ? <Text style={[st.caption, { marginBottom: 0, color: AMBER }]}>Linha laranja: {spec.target.label}</Text> : null}
    </View>
  );
}

function Funnel({ spec }: { spec: Extract<ChartSpec, { kind: "funnel" }> }) {
  const max = spec.stages[0].value;
  const colors = ["#065f46", "#059669", "#34d399", "#a7f3d0", "#d1fae5", "#ecfdf5"];
  return (
    <View>
      {spec.stages.map((s, i) => {
        const next = spec.stages[i + 1];
        const w = Math.min(100, Math.max(26, (s.value / max) * 100));
        return (
          <View key={i} wrap={false}>
            <View style={{ alignSelf: "center", width: `${w}%`, backgroundColor: colors[i], paddingVertical: 5, borderRadius: 3 }}>
              <Text style={{ fontSize: 9, fontWeight: 700, textAlign: "center", color: i < 3 ? "#ffffff" : "#064e3b" }}>
                {s.name}: {nf(s.value, 1)}
              </Text>
            </View>
            {next ? (
              <Text style={{ fontSize: 7.8, color: MUTED, textAlign: "center", marginVertical: 2.5 }}>
                {s.value > 0 ? nf((next.value / s.value) * 100, next.value / s.value < 0.1 ? 1 : 0) : "0"}% seguem para a próxima etapa
              </Text>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

function Risk({ spec }: { spec: Extract<ChartSpec, { kind: "risk" }> }) {
  const cell = 32;
  const ox = 22;
  const oy = 4;
  const size = ox + cell * 5 + 4;
  const h = oy + cell * 5 + 22;
  const color = (p: number, i: number) => {
    const s = p * i;
    return s >= 15 ? "#fca5a5" : s >= 8 ? "#fdba74" : s >= 4 ? "#fde68a" : "#bbf7d0";
  };
  // pontos na mesma célula ficam lado a lado
  const seen = new Map<string, number>();
  const dots = spec.items.map((it, n) => {
    const key = `${it.prob}-${it.impact}`;
    const k = seen.get(key) ?? 0;
    seen.set(key, k + 1);
    const cxp = ox + (it.prob - 1) * cell + cell / 2 + (k % 2 ? 8 : k ? -8 : 0);
    const cyp = oy + (5 - it.impact) * cell + cell / 2 + (k > 1 ? 8 : 0);
    return { n: n + 1, x: cxp, y: cyp };
  });
  return (
    <View style={{ flexDirection: "row" }}>
      <Svg width={size} height={h}>
        {Array.from({ length: 25 }).map((_, k) => {
          const p = (k % 5) + 1;
          const i = 5 - Math.floor(k / 5);
          return <Rect key={k} x={ox + (p - 1) * cell} y={oy + (5 - i) * cell} width={cell - 1} height={cell - 1} fill={color(p, i)} />;
        })}
        {[1, 2, 3, 4, 5].map((v) => (
          <G key={v}>
            <SvgText x={ox + (v - 1) * cell + cell / 2} y={oy + 5 * cell + 10} fill={MUTED} style={{ fontSize: 7.5 }} textAnchor="middle">
              {String(v)}
            </SvgText>
            <SvgText x={ox - 5} y={oy + (5 - v) * cell + cell / 2 + 3} fill={MUTED} style={{ fontSize: 7.5 }} textAnchor="end">
              {String(v)}
            </SvgText>
          </G>
        ))}
        <SvgText x={ox + (5 * cell) / 2} y={oy + 5 * cell + 20} fill={INK} style={{ fontSize: 7.5 }} textAnchor="middle">
          Probabilidade
        </SvgText>
        {dots.map((d) => (
          <G key={d.n}>
            <Circle cx={d.x} cy={d.y} r={7} fill={INK} />
            <SvgText x={d.x} y={d.y + 2.6} fill="#ffffff" style={{ fontSize: 7.5 }} textAnchor="middle">
              {String(d.n)}
            </SvgText>
          </G>
        ))}
      </Svg>
      <View style={{ flex: 1, paddingLeft: 12 }}>
        <Text style={{ fontSize: 7.8, color: MUTED, marginBottom: 4 }}>Eixo vertical: impacto (1 a 5). Quanto mais para cima e para a direita, mais urgente.</Text>
        {spec.items.map((it, i) => (
          <View key={i} style={st.legRow} wrap={false}>
            <Text style={st.legNum}>{i + 1}</Text>
            <Text style={st.legName}>{it.name}</Text>
            <Text style={st.legVal}>P{it.prob} x I{it.impact}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function Quad({ spec }: { spec: Extract<ChartSpec, { kind: "quad" }> }) {
  const rows = [spec.boxes.slice(0, 2), spec.boxes.slice(2, 4)].filter((r) => r.length);
  return (
    <View>
      {rows.map((row, r) => (
        <View key={r} style={{ flexDirection: "row", marginBottom: 6 }} wrap={false}>
          {row.map((b, c) => {
            const col = PALETTE[r * 2 + c];
            return (
              <View key={c} style={{ flex: 1, marginRight: c === 0 && row.length > 1 ? 6 : 0, borderWidth: 0.6, borderColor: col, borderRadius: 4 }}>
                <Text style={{ backgroundColor: col, color: "#ffffff", fontSize: 9, fontWeight: 700, paddingVertical: 3, paddingHorizontal: 6 }}>{b.title}</Text>
                <View style={{ padding: 6 }}>
                  {b.items.map((it, k) => (
                    <Text key={k} style={{ fontSize: 8.6, lineHeight: 1.35, marginBottom: 2.5, color: INK }}>
                      - {it}
                    </Text>
                  ))}
                </View>
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

function Sipoc({ spec }: { spec: Extract<ChartSpec, { kind: "sipoc" }> }) {
  const cols = [
    { head: "S", name: "Fornecedores", items: spec.cols.suppliers, color: "#0369a1" },
    { head: "I", name: "Entradas", items: spec.cols.inputs, color: "#6d28d9" },
    { head: "P", name: "Processo", items: spec.cols.process, color: "#047857" },
    { head: "O", name: "Saídas", items: spec.cols.outputs, color: "#d97706" },
    { head: "C", name: "Clientes", items: spec.cols.customers, color: "#be185d" }
  ];
  return (
    <View style={{ flexDirection: "row" }} wrap={false}>
      {cols.map((c, i) => (
        <View key={c.head} style={{ flex: c.head === "P" ? 1.35 : 1, marginRight: i < cols.length - 1 ? 4 : 0, borderWidth: 0.6, borderColor: c.color, borderRadius: 4 }}>
          <Text style={{ backgroundColor: c.color, color: "#ffffff", fontSize: 8.4, fontWeight: 700, paddingVertical: 3, paddingHorizontal: 4 }}>
            {c.head} - {c.name}
          </Text>
          <View style={{ padding: 4 }}>
            {c.items.map((it, k) => (
              <Text key={k} style={{ fontSize: 7.8, lineHeight: 1.3, marginBottom: 3, color: INK }}>
                {c.head === "P" ? `${k + 1}. ` : "- "}
                {it}
              </Text>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

function Timeline({ spec }: { spec: Extract<ChartSpec, { kind: "timeline" }> }) {
  return (
    <View style={{ flexDirection: "row" }} wrap={false}>
      {spec.phases.map((p, i) => (
        <View key={i} style={{ flex: 1, marginRight: i < spec.phases.length - 1 ? 6 : 0, borderWidth: 0.6, borderColor: PHASES[i], borderRadius: 4 }}>
          <Text style={{ backgroundColor: PHASES[i], color: "#ffffff", fontSize: 9.5, fontWeight: 700, paddingVertical: 3.5, paddingHorizontal: 6 }}>{p.name}</Text>
          <View style={{ padding: 6 }}>
            {p.items.map((it, k) => (
              <Text key={k} style={{ fontSize: 8.6, lineHeight: 1.35, marginBottom: 3, color: INK }}>
                {k + 1}. {it}
              </Text>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

export function Chart({ spec }: { spec: ChartSpec }) {
  const estimated = "estimated" in spec && spec.estimated;
  const note = [spec.note, estimated ? "Valores estimados." : ""].filter(Boolean).join(" ");
  return (
    <View style={st.box} wrap={false}>
      <Text style={st.title}>{spec.title}</Text>
      {spec.kind === "pareto" ? <Pareto spec={spec} /> : null}
      {spec.kind === "bars" ? <Bars spec={spec} /> : null}
      {spec.kind === "funnel" ? <Funnel spec={spec} /> : null}
      {spec.kind === "risk" ? <Risk spec={spec} /> : null}
      {spec.kind === "quad" ? <Quad spec={spec} /> : null}
      {spec.kind === "sipoc" ? <Sipoc spec={spec} /> : null}
      {spec.kind === "timeline" ? <Timeline spec={spec} /> : null}
      {note ? <Text style={st.note}>{note}</Text> : null}
    </View>
  );
}
