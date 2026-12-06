// Especificação e validação dos gráficos (sem React/PDF, para poder ser testada direto).

// Gráficos do livro. Uma linha no texto do capítulo:
//   [[GRAFICO {"tipo":"pareto","titulo":"...","itens":[{"nome":"...","valor":10}]}]]
// O PDF desenha o gráfico no lugar. Os dados são validados aqui e, se algo estiver errado, o gráfico some
// (o leitor nunca vê o JSON). Tipos: pareto, barras, funil, risco, quadrantes, sipoc e linha_do_tempo.

export type ChartSpec =
  | { kind: "pareto"; title: string; unit: string; estimated: boolean; note: string; items: { name: string; value: number }[] }
  | { kind: "bars"; title: string; unit: string; estimated: boolean; note: string; max?: number; target?: { value: number; label: string }; items: { name: string; value: number }[] }
  | { kind: "funnel"; title: string; note: string; stages: { name: string; value: number }[] }
  | { kind: "risk"; title: string; note: string; items: { name: string; prob: number; impact: number }[] }
  | { kind: "quad"; title: string; note: string; boxes: { title: string; items: string[] }[] }
  | { kind: "sipoc"; title: string; note: string; cols: { suppliers: string[]; inputs: string[]; process: string[]; outputs: string[]; customers: string[] } }
  | { kind: "timeline"; title: string; note: string; phases: { name: string; items: string[] }[] };

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
// Aceita número ou texto como "R$ 1.200,50", "30%" ou "0.5" (a IA nem sempre manda número puro).
const num = (v: unknown) => {
  let n = NaN;
  if (typeof v === "number") n = v;
  else if (typeof v === "string") {
    const t = v.replace(/[^\d.,-]/g, "");
    n = Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : /^-?\d+\.\d{1,2}$/.test(t) ? t : t.replace(/\./g, ""));
  }
  return Number.isFinite(n) ? n : null;
};
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

function namedValues(v: unknown, max: number) {
  return arr(v)
    .map((i) => (isObj(i) ? { name: str(i.nome, 40), value: num(i.valor) } : null))
    .filter((i): i is { name: string; value: number } => !!i && !!i.name && i.value !== null && i.value >= 0)
    .slice(0, max);
}

const lines = (v: unknown, max: number) => arr(v).map((i) => str(i, 70)).filter(Boolean).slice(0, max);

// Converte o JSON que veio do texto em um gráfico válido, ou devolve null.
export function parseChart(raw: unknown): ChartSpec | null {
  if (!isObj(raw)) return null;
  const type = str(raw.tipo, 20).toLowerCase();
  const title = str(raw.titulo, 90);
  const note = str(raw.nota, 160);
  if (!title) return null;

  if (type === "pareto" || type === "barras") {
    const items = namedValues(raw.itens, type === "pareto" ? 8 : 10);
    const unit = str(raw.unidade, 14);
    const estimated = raw.estimado === true;
    if (type === "pareto") {
      if (items.length < 3 || items.reduce((n, i) => n + i.value, 0) <= 0) return null;
      return { kind: "pareto", title, unit, estimated, note, items };
    }
    if (!items.length) return null;
    const max = num(raw.max);
    const t = isObj(raw.meta) ? { value: num(raw.meta.valor), label: str(raw.meta.rotulo, 80) } : null;
    return { kind: "bars", title, unit, estimated, note, max: max && max > 0 ? max : undefined, target: t && t.value !== null ? { value: t.value, label: t.label } : undefined, items };
  }
  if (type === "funil") {
    const stages = arr(raw.etapas)
      .map((i) => (isObj(i) ? { name: str(i.nome, 40), value: num(i.valor) } : null))
      .filter((i): i is { name: string; value: number } => !!i && !!i.name && i.value !== null && i.value >= 0)
      .slice(0, 6);
    return stages.length >= 2 && stages[0].value > 0 ? { kind: "funnel", title, note, stages } : null;
  }
  if (type === "risco") {
    const items = arr(raw.itens)
      .map((i) => {
        if (!isObj(i)) return null;
        const p = num(i.prob ?? i.probabilidade);
        const im = num(i.impacto);
        return { name: str(i.nome, 40), prob: p === null ? 0 : Math.min(5, Math.max(1, Math.round(p))), impact: im === null ? 0 : Math.min(5, Math.max(1, Math.round(im))) };
      })
      .filter((i): i is { name: string; prob: number; impact: number } => !!i && !!i.name && i.prob > 0 && i.impact > 0)
      .slice(0, 8);
    return items.length ? { kind: "risk", title, note, items } : null;
  }
  if (type === "quadrantes") {
    const boxes = arr(raw.caixas)
      .map((b) => (isObj(b) ? { title: str(b.titulo, 30), items: lines(b.itens, 4) } : null))
      .filter((b): b is { title: string; items: string[] } => !!b && !!b.title && b.items.length > 0)
      .slice(0, 4);
    return boxes.length >= 2 ? { kind: "quad", title, note, boxes } : null;
  }
  if (type === "sipoc") {
    const cols = {
      suppliers: lines(raw.fornecedores, 4),
      inputs: lines(raw.entradas, 4),
      process: lines(raw.processo, 7),
      outputs: lines(raw.saidas, 4),
      customers: lines(raw.clientes, 4)
    };
    // O miolo (processo) é obrigatório; sem ele ou com menos de 3 colunas preenchidas, o gráfico some.
    const filled = Object.values(cols).filter((c) => c.length).length;
    return cols.process.length >= 2 && filled >= 3 ? { kind: "sipoc", title, note, cols } : null;
  }
  if (type === "linha_do_tempo") {
    const phases = arr(raw.fases)
      .map((b) => (isObj(b) ? { name: str(b.nome, 24), items: lines(b.itens, 4) } : null))
      .filter((b): b is { name: string; items: string[] } => !!b && !!b.name && b.items.length > 0)
      .slice(0, 4);
    return phases.length >= 2 ? { kind: "timeline", title, note, phases } : null;
  }
  return null;
}
