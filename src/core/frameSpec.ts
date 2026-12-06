// Quadros das ferramentas de gestão (fase 9d): SWOT, 5W2H, PDCA, Kanban, OKR e outros.
// Módulo puro (sem React, PDF nem servidor), testado direto em tests/unit/quadros.test.ts.
//
// A IA nunca desenha nem formata uma ferramenta: ela manda só os valores, em uma linha
//   [[QUADRO {"tipo":"swot","forcas":["..."],...}]]
// e o código valida, desenha (PDF e leitor web) e escreve o texto fixo de "o que é e como usar" de cada método.
// Valor inválido: a linha some (o leitor nunca vê JSON). O que a IA não mandou certo entra como modelo em branco
// ("modelo": true), que só o sistema escreve.

export type FrameLayout = "grid" | "columns" | "table";

export type FrameBox = { title: string; hint: string; items: string[] };

export type FrameSpec = {
  type: string;
  title: string;
  /** Linha de contexto que a IA manda em alguns quadros (o problema do PDCA, o efeito do Ishikawa). */
  subtitle: string;
  layout: FrameLayout;
  /** "O que é e como usar": texto fixo do código, nunca da IA. */
  about: string;
  note: string;
  /** Modelo em branco para o cliente preencher (fallback do sistema). */
  blank: boolean;
  /** grid e columns */
  boxes: FrameBox[];
  /** table */
  head: string[];
  rows: string[][];
  /** Peso de cada coluna da tabela (mesmo tamanho de `head`). */
  widths: number[];
};

type Raw = Record<string, unknown>;
type Parsed = Pick<FrameSpec, "layout"> & Partial<Pick<FrameSpec, "subtitle" | "note" | "boxes" | "head" | "rows" | "widths">>;

export type FrameDef = {
  title: string;
  about: string;
  layout: FrameLayout;
  /** Exemplo que vai no prompt: válido no parser, com textos genéricos que a IA não pode copiar. */
  example: Raw;
  /** Exemplo preenchido (provedor de teste e testes): válido e diferente do exemplo do prompt. */
  sample: Raw;
  parse: (raw: Raw) => Parsed | null;
  /** O mesmo quadro vazio, para o cliente preencher. */
  blank: () => Parsed;
};

/* ------------------------------------------------------------------ leitura segura */

export const isObj = (v: unknown): v is Raw => !!v && typeof v === "object" && !Array.isArray(v);
export const str = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : typeof v === "number" && Number.isFinite(v) ? String(v) : "";
export const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
/** Lista de textos curtos: tira vazios e repetidos, corta no tamanho e na quantidade. */
export const lines = (v: unknown, maxItems: number, maxLen = 90) => {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const i of arr(v)) {
    const s = str(i, maxLen);
    const k = s.toLowerCase();
    if (!s || seen.has(k)) continue;
    seen.add(k);
    out.push(s);
    if (out.length >= maxItems) break;
  }
  return out;
};

/** Caixas a partir de chaves fixas do JSON: `need` é quantas caixas precisam ter ao menos um item. */
export function boxesFrom(raw: Raw, defs: { key: string; title: string; hint: string }[], opts: { maxItems: number; maxLen?: number; need: number }): FrameBox[] | null {
  const boxes = defs.map((d) => ({ title: d.title, hint: d.hint, items: lines(raw[d.key], opts.maxItems, opts.maxLen) }));
  return boxes.filter((b) => b.items.length).length >= opts.need ? boxes : null;
}

export const emptyBoxes = (defs: { title: string; hint: string }[]): FrameBox[] => defs.map((d) => ({ title: d.title, hint: d.hint, items: [] }));
export const emptyRows = (cols: number, n = 3): string[][] => Array.from({ length: n }, () => Array.from({ length: cols }, () => ""));

/* ------------------------------------------------------------------ tipos */

const SWOT_BOXES = [
  { key: "forcas", title: "Forças", hint: "o que a empresa faz melhor (interno)" },
  { key: "fraquezas", title: "Fraquezas", hint: "o que atrapalha hoje (interno)" },
  { key: "oportunidades", title: "Oportunidades", hint: "o que o mercado abre (externo)" },
  { key: "ameacas", title: "Ameaças", hint: "o que pode tirar resultado (externo)" }
];

const TOWS_BOXES = [
  { key: "fo", title: "Forças + Oportunidades", hint: "usar o que a empresa tem de melhor para crescer" },
  { key: "fa", title: "Forças + Ameaças", hint: "usar as forças para se defender" },
  { key: "do", title: "Fraquezas + Oportunidades", hint: "corrigir a fraqueza para não perder a oportunidade" },
  { key: "da", title: "Fraquezas + Ameaças", hint: "reduzir a exposição: o que fazer primeiro" }
];

// 5W2H: o que, quando e quem são obrigatórios; o resto, quando faltar, vira "-".
const W5H2_COLS = [
  { key: "o_que", title: "O que", max: 90, w: 1.4 },
  { key: "por_que", title: "Por que", max: 90, w: 1.3 },
  { key: "onde", title: "Onde", max: 40, w: 0.8 },
  { key: "quando", title: "Quando", max: 30, w: 0.8 },
  { key: "quem", title: "Quem", max: 40, w: 0.9 },
  { key: "como", title: "Como", max: 110, w: 1.6 },
  { key: "quanto", title: "Quanto", max: 40, w: 0.8 }
];

const EISENHOWER_BOXES = [
  { key: "fazer_agora", title: "Fazer agora", hint: "urgente e importante" },
  { key: "agendar", title: "Agendar", hint: "importante, não urgente: onde a empresa cresce" },
  { key: "delegar", title: "Delegar", hint: "urgente, mas outra pessoa pode fazer" },
  { key: "eliminar", title: "Eliminar", hint: "nem urgente nem importante" }
];

const POMODORO_HEAD = ["Horário", "Bloco", "O que fazer"];
const OKR_HEAD = ["Objetivo", "Resultado-chave", "Hoje", "Meta"];

const FIVE_S = [
  { key: "utilizacao", title: "1. Utilização", hint: "separar o que serve do que não serve" },
  { key: "organizacao", title: "2. Organização", hint: "um lugar para cada coisa" },
  { key: "limpeza", title: "3. Limpeza", hint: "limpar é inspecionar" },
  { key: "padronizacao", title: "4. Padronização", hint: "o jeito certo, escrito e visível" },
  { key: "disciplina", title: "5. Disciplina", hint: "manter sem precisar cobrar" }
];

const PDCA_BOXES = [
  { key: "planejar", title: "P - Planejar", hint: "a causa, a meta e o que fazer" },
  { key: "fazer", title: "D - Fazer", hint: "executar em pequena escala" },
  { key: "checar", title: "C - Checar", hint: "medir e comparar com a meta" },
  { key: "agir", title: "A - Agir", hint: "padronizar ou corrigir e girar de novo" }
];

const BCG_BOXES = [
  { key: "estrela", title: "Estrela", hint: "participação alta, mercado crescendo: investir" },
  { key: "interrogacao", title: "Interrogação", hint: "participação baixa, mercado crescendo: escolher" },
  { key: "vaca", title: "Vaca leiteira", hint: "participação alta, mercado parado: colher o caixa" },
  { key: "abacaxi", title: "Abacaxi", hint: "participação baixa, mercado parado: rever ou sair" }
];
const high = (v: unknown) => /^(alt[oa]|grande|cresc|sobe|subindo|forte)/i.test(str(v, 20));
const low = (v: unknown) => /^(baix[oa]|pequen|parad|cai|caindo|est[aá]vel|fraca?)/i.test(str(v, 20));

const DT_BOXES = [
  { key: "empatia", title: "1. Empatia", hint: "ouvir e observar o cliente" },
  { key: "definicao", title: "2. Definição", hint: "o problema em uma frase" },
  { key: "ideacao", title: "3. Ideação", hint: "muitas ideias, sem julgar" },
  { key: "prototipo", title: "4. Protótipo", hint: "a versão mais barata da ideia" },
  { key: "teste", title: "5. Teste", hint: "com cliente real, medindo" }
];

const ISHIKAWA_BOXES = [
  { key: "metodo", title: "Método", hint: "como o trabalho é feito" },
  { key: "mao_de_obra", title: "Mão de obra", hint: "pessoas, treino, carga" },
  { key: "maquina", title: "Máquina", hint: "equipamentos e sistemas" },
  { key: "material", title: "Material", hint: "insumos e informação" },
  { key: "medida", title: "Medida", hint: "o que se mede e como" },
  { key: "meio_ambiente", title: "Meio ambiente", hint: "mercado, espaço, época" }
];

const ROTINA_HEAD = ["Ritual", "Quando", "Duração", "Quem", "Pauta"];

export const FRAMES: Record<string, FrameDef> = {
  swot: {
    title: "Análise SWOT",
    layout: "grid",
    about:
      "A SWOT separa o que depende da empresa (forças e fraquezas) do que vem de fora (oportunidades e ameaças). Use as forças para aproveitar as oportunidades, corrija primeiro a fraqueza que deixa a empresa exposta a uma ameaça e revise o quadro a cada seis meses.",
    example: { tipo: "swot", forcas: ["força curta"], fraquezas: ["fraqueza curta"], oportunidades: ["oportunidade curta"], ameacas: ["ameaça curta"] },
    sample: {
      tipo: "swot",
      forcas: ["Atendimento pelo próprio dono", "Clientes antigos que indicam"],
      fraquezas: ["Sem controle de caixa semanal", "Depende de um vendedor"],
      oportunidades: ["Bairro novo sem concorrente", "Venda para empresas da região"],
      ameacas: ["Rede grande abrindo perto", "Aumento do custo do insumo"]
    },
    parse: (raw) => {
      const boxes = boxesFrom(raw, SWOT_BOXES, { maxItems: 5, maxLen: 70, need: 4 });
      return boxes ? { layout: "grid", boxes } : null;
    },
    blank: () => ({ layout: "grid", boxes: emptyBoxes(SWOT_BOXES) })
  },
  tows: {
    title: "SWOT cruzada: as estratégias",
    layout: "grid",
    about:
      "A SWOT cruzada transforma o diagnóstico em decisão: cada caixa junta um lado interno com um externo e diz o que fazer. As estratégias de Fraquezas + Ameaças vêm primeiro quando a empresa está exposta; as de Forças + Oportunidades, quando ela está segura para crescer. Leve as escolhidas para o plano de ação, com responsável e prazo.",
    example: { tipo: "tows", fo: ["estratégia curta"], fa: ["estratégia curta"], do: ["estratégia curta"], da: ["estratégia curta"] },
    sample: {
      tipo: "tows",
      fo: ["Usar a indicação dos antigos para entrar no bairro novo"],
      fa: ["Fidelizar quem já compra antes da rede grande abrir"],
      do: ["Montar o caixa semanal antes de vender para empresas"],
      da: ["Treinar um segundo vendedor para não depender de um só"]
    },
    parse: (raw) => {
      const boxes = boxesFrom(raw, TOWS_BOXES, { maxItems: 3, maxLen: 110, need: 4 });
      return boxes ? { layout: "grid", boxes } : null;
    },
    blank: () => ({ layout: "grid", boxes: emptyBoxes(TOWS_BOXES) })
  },
  "5w2h": {
    title: "Plano de ação 5W2H",
    layout: "table",
    about:
      "O 5W2H responde, para cada ação, as sete perguntas que evitam a ação vaga: o que, por que, onde, quando, quem, como e quanto custa. Uma ação sem responsável ou sem data não anda: revise o quadro toda semana, marque o que foi feito e repasse o que atrasou com uma data nova.",
    example: {
      tipo: "5w2h",
      acoes: [
        { o_que: "ação curta", por_que: "motivo", onde: "local ou área", quando: "data", quem: "cargo", como: "passos", quanto: "custo ou sem custo" },
        { o_que: "outra ação", por_que: "motivo", onde: "local ou área", quando: "data", quem: "cargo", como: "passos", quanto: "custo ou sem custo" }
      ]
    },
    sample: {
      tipo: "5w2h",
      acoes: [
        { o_que: "Montar o caixa semanal", por_que: "Saber quanto sobra antes de comprar", onde: "Financeiro", quando: "até 15/01/2027", quem: "Sócio administrativo", como: "Planilha com entradas e saídas da semana", quanto: "Sem custo" },
        { o_que: "Padronizar o orçamento", por_que: "Metade dos orçamentos some sem retorno", onde: "Comercial", quando: "até 31/01/2027", quem: "Vendedor", como: "Modelo único e retorno em 48 horas", quanto: "Sem custo" }
      ]
    },
    parse: (raw) => {
      const rows = arr(raw.acoes)
        .map((a) => (isObj(a) ? W5H2_COLS.map((c) => str(a[c.key], c.max)) : null))
        .filter((r): r is string[] => !!r && !!r[0] && !!r[3] && !!r[4])
        .slice(0, 8)
        .map((r) => r.map((x) => x || "-"));
      return rows.length >= 2 ? { layout: "table", head: W5H2_COLS.map((c) => c.title), rows, widths: W5H2_COLS.map((c) => c.w) } : null;
    },
    blank: () => ({ layout: "table", head: W5H2_COLS.map((c) => c.title), rows: emptyRows(W5H2_COLS.length), widths: W5H2_COLS.map((c) => c.w) })
  },
  eisenhower: {
    title: "Matriz de Eisenhower: o tempo do dono",
    layout: "grid",
    about:
      "A matriz separa o que é urgente do que é importante. Faça agora só o que é as duas coisas; reserve horário fixo na agenda para o importante que não é urgente (é ali que a empresa cresce); passe adiante o urgente que outra pessoa pode fazer; e corte o resto. Refaça a lista toda segunda-feira, em 10 minutos.",
    example: { tipo: "eisenhower", fazer_agora: ["tarefa curta"], agendar: ["tarefa curta"], delegar: ["tarefa curta"], eliminar: ["tarefa curta"] },
    sample: {
      tipo: "eisenhower",
      fazer_agora: ["Cobrar os 3 clientes em atraso", "Fechar a compra do mês"],
      agendar: ["Montar o caixa semanal", "Treinar o segundo vendedor"],
      delegar: ["Responder orçamentos simples -> atendente, até 15/01/2027"],
      eliminar: ["Conferir pessoalmente cada entrega"]
    },
    parse: (raw) => {
      const boxes = boxesFrom(raw, EISENHOWER_BOXES, { maxItems: 5, maxLen: 90, need: 3 });
      return boxes ? { layout: "grid", boxes } : null;
    },
    blank: () => ({ layout: "grid", boxes: emptyBoxes(EISENHOWER_BOXES) })
  },
  pomodoro: {
    title: "Dia-modelo em blocos de foco (Pomodoro)",
    layout: "table",
    about:
      "Cada bloco de foco é feito de ciclos de 25 minutos de trabalho numa tarefa só, sem celular nem mensagem, com 5 minutos de pausa; a cada 4 ciclos, uma pausa de 15 a 30 minutos. Proteja primeiro os blocos das prioridades; atendimento e mensagens ficam nos blocos próprios, não no meio do foco. Ajuste os horários à sua rotina e mantenha a ordem.",
    example: {
      tipo: "pomodoro",
      blocos: [
        { horario: "hh:mm-hh:mm", bloco: "Foco", atividade: "tarefa" },
        { horario: "hh:mm-hh:mm", bloco: "Pausa", atividade: "pausa" },
        { horario: "hh:mm-hh:mm", bloco: "Rotina", atividade: "tarefa" },
        { horario: "hh:mm-hh:mm", bloco: "Atendimento", atividade: "tarefa" }
      ]
    },
    sample: {
      tipo: "pomodoro",
      foco: "Destravar o caixa e o comercial antes de abrir a loja",
      blocos: [
        { horario: "07:30-09:20", bloco: "Foco", atividade: "Caixa da semana e cobranças (4 ciclos)" },
        { horario: "09:20-09:40", bloco: "Pausa", atividade: "Café e mensagens urgentes" },
        { horario: "09:40-12:00", bloco: "Atendimento", atividade: "Clientes e equipe" },
        { horario: "14:00-15:50", bloco: "Foco", atividade: "Propostas para empresas (4 ciclos)" },
        { horario: "16:00-18:00", bloco: "Rotina", atividade: "Compras, entregas e conferência" }
      ]
    },
    parse: (raw) => {
      const rows = arr(raw.blocos)
        .map((b) => (isObj(b) ? [str(b.horario, 20), str(b.bloco, 20), str(b.atividade, 100)] : null))
        .filter((r): r is string[] => !!r && r.every(Boolean))
        .slice(0, 12);
      const foco = str(raw.foco, 120);
      return rows.length >= 4 ? { layout: "table", subtitle: foco ? `Foco do dia: ${foco}` : "", head: POMODORO_HEAD, rows, widths: [0.9, 0.8, 2.6] } : null;
    },
    blank: () => ({ layout: "table", head: POMODORO_HEAD, rows: emptyRows(3, 6), widths: [0.9, 0.8, 2.6] })
  },
  pdca: {
    title: "Ciclo PDCA",
    layout: "columns",
    about:
      "O PDCA ataca um problema por vez em quatro passos: planejar (a causa e a meta), fazer em pequena escala, checar o resultado contra a meta na data marcada e agir: se deu certo, vira o novo padrão; se não, corrija e gire o ciclo de novo. O erro mais comum é pular o checar.",
    example: { tipo: "pdca", problema: "problema em uma frase", planejar: ["passo curto"], fazer: ["passo curto"], checar: ["passo curto"], agir: ["passo curto"] },
    sample: {
      tipo: "pdca",
      problema: "Metade dos orçamentos some sem retorno ao cliente",
      planejar: ["Causa: ninguém é dono do retorno", "Meta: 80% com retorno em 48 h até 31/03/2027"],
      fazer: ["Vendedor liga em 48 h por 30 dias", "Anotar o motivo de cada perda"],
      checar: ["Em 15/02/2027: % com retorno e fechamentos"],
      agir: ["Deu certo: vira rotina escrita", "Não deu: rever o roteiro e repetir"]
    },
    parse: (raw) => {
      const boxes = boxesFrom(raw, PDCA_BOXES, { maxItems: 4, maxLen: 90, need: 4 });
      const problema = str(raw.problema, 140);
      return boxes && problema ? { layout: "columns", subtitle: `Problema: ${problema}`, boxes } : null;
    },
    blank: () => ({ layout: "columns", boxes: emptyBoxes(PDCA_BOXES) })
  },
  kanban: {
    title: "Quadro Kanban do fluxo de trabalho",
    layout: "columns",
    about:
      "O Kanban mostra o trabalho andando da esquerda para a direita, uma coluna por etapa. Cada cartão é um pedido ou uma tarefa; ninguém puxa cartão novo enquanto a coluna está no limite (o número de itens em andamento ao mesmo tempo). Monte numa parede ou num quadro digital, olhe todo dia em 10 minutos e ataque a coluna onde os cartões param.",
    example: { tipo: "kanban", colunas: [{ nome: "etapa", itens: ["cartão"] }, { nome: "etapa", itens: ["cartão"] }, { nome: "etapa", itens: ["cartão"] }] },
    sample: {
      tipo: "kanban",
      colunas: [
        { nome: "Pedido recebido", itens: ["Orçamento da loja A", "Pedido do cliente B"] },
        { nome: "Em produção", itens: ["Pedido do cliente C"], limite: 3 },
        { nome: "Conferência", itens: ["Pedido do cliente D"], limite: 2 },
        { nome: "Entregue", itens: ["Pedido do cliente E"] }
      ]
    },
    parse: (raw) => {
      const cols = arr(raw.colunas)
        .map((c) => {
          if (!isObj(c)) return null;
          const lim = typeof c.limite === "number" ? c.limite : Number(str(c.limite, 4));
          return { title: str(c.nome, 30), hint: Number.isInteger(lim) && lim > 0 && lim < 100 ? `limite: ${lim} em andamento` : "", items: lines(c.itens, 4, 70) };
        })
        .filter((c): c is FrameBox => !!c && !!c.title)
        .slice(0, 6);
      return cols.length >= 3 && cols.filter((c) => c.items.length).length >= 2 ? { layout: "columns", boxes: cols } : null;
    },
    blank: () => ({ layout: "columns", boxes: emptyBoxes(["A fazer", "Fazendo", "Conferindo", "Feito"].map((t) => ({ title: t, hint: "" }))) })
  },
  okr: {
    title: "OKR: objetivos e resultados-chave",
    layout: "table",
    about:
      "O OKR liga uma ambição (o objetivo, em palavras) a números que provam que ela aconteceu (os resultados-chave). Cada resultado-chave tem o valor de hoje e a meta do período; acompanhe toda semana e dê uma nota de 0 a 1 no fim. Chegar a 0,7 já é bom: meta que sempre bate em 1 era pequena demais.",
    example: { tipo: "okr", periodo: "período", objetivos: [{ objetivo: "objetivo em palavras", krs: [{ kr: "resultado-chave", hoje: "valor de hoje", meta: "meta" }] }] },
    sample: {
      tipo: "okr",
      periodo: "1º trimestre de 2027",
      objetivos: [
        {
          objetivo: "Vender para empresas da região",
          krs: [
            { kr: "Contratos com empresas", hoje: "0", meta: "4" },
            { kr: "Propostas enviadas por mês", hoje: "2", meta: "12" },
            { kr: "Retorno ao cliente em 48 h", hoje: "a medir", meta: "80%" }
          ]
        }
      ]
    },
    parse: (raw) => {
      const rows: string[][] = [];
      for (const o of arr(raw.objetivos).slice(0, 3)) {
        if (!isObj(o)) continue;
        const obj = str(o.objetivo, 90);
        const krs = arr(o.krs)
          .map((k) => (isObj(k) ? [str(k.kr, 90), str(k.hoje, 30) || "a medir", str(k.meta, 30)] : null))
          .filter((k): k is string[] => !!k && !!k[0] && !!k[2])
          .slice(0, 4);
        if (!obj || !krs.length) continue;
        krs.forEach((k, i) => rows.push([i === 0 ? obj : "", ...k]));
      }
      const periodo = str(raw.periodo, 40);
      return rows.length ? { layout: "table", subtitle: periodo ? `Período: ${periodo}` : "", head: OKR_HEAD, rows, widths: [1.5, 1.6, 0.6, 0.6] } : null;
    },
    blank: () => ({ layout: "table", head: OKR_HEAD, rows: emptyRows(4, 4), widths: [1.5, 1.6, 0.6, 0.6] })
  },
  "5s": {
    title: "Programa 5S",
    layout: "columns",
    about:
      "O 5S organiza o espaço de trabalho em cinco passos, nesta ordem: tirar o que não serve, dar um lugar para cada coisa, limpar olhando o estado do que é limpo, escrever e deixar visível o padrão e manter com uma auditoria curta e regular. Comece por uma área piloto, fotografe o antes e o depois e só então leve para o resto.",
    example: { tipo: "5s", utilizacao: ["ação curta"], organizacao: ["ação curta"], limpeza: ["ação curta"], padronizacao: ["ação curta"], disciplina: ["ação curta"] },
    sample: {
      tipo: "5s",
      area: "Estoque dos fundos",
      utilizacao: ["Separar o que não gira há 6 meses", "Etiqueta vermelha no que vai sair"],
      organizacao: ["Prateleira por família de produto", "Etiqueta com nome e quantidade mínima"],
      limpeza: ["10 minutos no fim do dia", "Anotar avaria encontrada"],
      padronizacao: ["Foto do jeito certo colada na prateleira"],
      disciplina: ["Auditoria de 15 minutos toda sexta", "Nota no mural"],
      notas: { utilizacao: 2, organizacao: 1, limpeza: 3, padronizacao: 1, disciplina: 1 }
    },
    parse: (raw) => {
      const boxes = boxesFrom(raw, FIVE_S, { maxItems: 3, maxLen: 80, need: 5 });
      if (!boxes) return null;
      const notas = isObj(raw.notas) ? raw.notas : {};
      FIVE_S.forEach((d, i) => {
        const n = Number(notas[d.key]);
        if (Number.isInteger(n) && n >= 0 && n <= 5) boxes[i].hint = `${boxes[i].hint} · hoje: ${n}/5`;
      });
      const area = str(raw.area, 80);
      return { layout: "columns", subtitle: area ? `Área piloto: ${area}` : "", boxes };
    },
    blank: () => ({ layout: "columns", boxes: emptyBoxes(FIVE_S) })
  },
  bcg: {
    title: "Matriz BCG: o portfólio",
    layout: "grid",
    about:
      "A Matriz BCG põe cada linha de produto num quadrante, pela força da empresa nela (participação) e pelo ritmo do mercado (crescimento). O caixa das vacas leiteiras financia as estrelas e as poucas interrogações escolhidas; abacaxi que não tem papel estratégico consome tempo e deve ser revisto. Refaça a matriz uma vez por ano.",
    example: { tipo: "bcg", linhas: [{ nome: "linha", participacao: "alta ou baixa", crescimento: "alto ou baixo", acao: "o que fazer" }, { nome: "outra linha", participacao: "alta ou baixa", crescimento: "alto ou baixo", acao: "o que fazer" }] },
    sample: {
      tipo: "bcg",
      linhas: [
        { nome: "Instalação", participacao: "alta", crescimento: "alto", acao: "Contratar o segundo técnico" },
        { nome: "Manutenção", participacao: "alta", crescimento: "baixo", acao: "Contratos anuais para fixar o caixa" },
        { nome: "Projetos solares", participacao: "baixa", crescimento: "alto", acao: "Testar com 3 clientes antes de investir" }
      ]
    },
    parse: (raw) => {
      const boxes = emptyBoxes(BCG_BOXES);
      let n = 0;
      for (const l of arr(raw.linhas).slice(0, 8)) {
        if (!isObj(l)) continue;
        const nome = str(l.nome, 40);
        const part = high(l.participacao) ? "a" : low(l.participacao) ? "b" : "";
        const cresc = high(l.crescimento) ? "a" : low(l.crescimento) ? "b" : "";
        if (!nome || !part || !cresc) continue;
        const i = part === "a" ? (cresc === "a" ? 0 : 2) : cresc === "a" ? 1 : 3;
        const acao = str(l.acao, 80);
        boxes[i].items.push(acao ? `${nome}: ${acao}` : nome);
        n++;
      }
      // Valores de participação e crescimento vêm do autor, não de pesquisa de mercado.
      return n >= 2 ? { layout: "grid", boxes, note: "Posição estimada (peso no faturamento e ritmo de cada linha), sem pesquisa de mercado." } : null;
    },
    blank: () => ({ layout: "grid", boxes: emptyBoxes(BCG_BOXES) })
  },
  design_thinking: {
    title: "Design Thinking: roteiro",
    layout: "columns",
    about:
      "O Design Thinking resolve um problema do cliente começando por ele, não pela solução: ouvir e observar, escrever o problema em uma frase, gerar muitas ideias, montar a versão mais barata da melhor e testar com clientes reais antes de investir. Se o teste não confirmar, volte uma ou duas etapas; isso é o método funcionando, não fracasso.",
    example: { tipo: "design_thinking", desafio: "desafio em uma frase", empatia: ["tarefa curta"], definicao: ["tarefa curta"], ideacao: ["tarefa curta"], prototipo: ["tarefa curta"], teste: ["tarefa curta"] },
    sample: {
      tipo: "design_thinking",
      desafio: "Como fazer o cliente de empresa voltar a pedir sem precisar cobrar?",
      empatia: ["Entrevistar 5 compradores que pararam de pedir", "Acompanhar um pedido do começo ao fim"],
      definicao: ["Escrever o problema: o comprador esquece de repor"],
      ideacao: ["10 ideias em 30 minutos com a equipe", "Escolher 2 pela facilidade de testar"],
      prototipo: ["Lembrete de reposição por WhatsApp, feito à mão"],
      teste: ["Testar com 10 clientes por 4 semanas", "Medir quantos repõem sem cobrança"]
    },
    parse: (raw) => {
      const boxes = boxesFrom(raw, DT_BOXES, { maxItems: 3, maxLen: 90, need: 5 });
      const desafio = str(raw.desafio, 140);
      return boxes && desafio ? { layout: "columns", subtitle: `Desafio: ${desafio}`, boxes } : null;
    },
    blank: () => ({ layout: "columns", boxes: emptyBoxes(DT_BOXES) })
  },
  ishikawa: {
    title: "Diagrama de Ishikawa (causa e efeito)",
    layout: "grid",
    about:
      "O Ishikawa, ou espinha de peixe, lista as causas possíveis de um problema em seis famílias, para a equipe não parar na primeira explicação. Para cada causa, pergunte por quê até chegar a algo que dá para mudar; marque as duas ou três mais prováveis e confirme com dado antes de agir.",
    example: { tipo: "ishikawa", efeito: "o problema", metodo: ["causa curta"], mao_de_obra: ["causa curta"], maquina: ["causa curta"], material: ["causa curta"], medida: ["causa curta"], meio_ambiente: ["causa curta"] },
    sample: {
      tipo: "ishikawa",
      efeito: "Entregas atrasadas",
      metodo: ["Pedido entra sem data combinada"],
      mao_de_obra: ["Um só conferente"],
      maquina: ["Sistema não avisa o atraso"],
      material: ["Falta de embalagem no fim do mês"],
      medida: ["Ninguém mede o prazo cumprido"],
      meio_ambiente: ["Pico de pedidos no fim do mês"]
    },
    parse: (raw) => {
      const boxes = boxesFrom(raw, ISHIKAWA_BOXES, { maxItems: 3, maxLen: 80, need: 4 });
      const efeito = str(raw.efeito, 120);
      return boxes && efeito ? { layout: "grid", subtitle: `Efeito: ${efeito}`, boxes } : null;
    },
    blank: () => ({ layout: "grid", boxes: emptyBoxes(ISHIKAWA_BOXES) })
  },
  raci: {
    title: "Matriz RACI: quem faz o quê",
    layout: "table",
    about:
      "A RACI diz, para cada atividade, quem executa (R), quem responde pelo resultado e decide (A, só uma pessoa), quem é consultado antes (C) e quem é informado depois (I). Atividade sem A é a que fica para trás; pessoa com A em quase tudo é o gargalo da empresa. Revise quando alguém entra ou sai.",
    example: {
      tipo: "raci",
      papeis: ["cargo", "outro cargo"],
      atividades: [
        { atividade: "atividade", r: "cargo", a: "outro cargo", c: [], i: [] },
        { atividade: "outra atividade", r: "outro cargo", a: "cargo", c: [], i: [] }
      ]
    },
    sample: {
      tipo: "raci",
      papeis: ["Dono", "Gerente", "Vendedor", "Financeiro"],
      atividades: [
        { atividade: "Aprovar desconto", r: "Gerente", a: "Dono", c: ["Financeiro"], i: ["Vendedor"] },
        { atividade: "Enviar proposta", r: "Vendedor", a: "Gerente", c: [], i: ["Dono"] },
        { atividade: "Cobrança de atrasados", r: "Financeiro", a: "Gerente", c: ["Vendedor"], i: ["Dono"] }
      ]
    },
    parse: (raw) => {
      const papeis = lines(raw.papeis, 6, 24);
      if (papeis.length < 2) return null;
      const find = (v: unknown) => papeis.find((p) => p.toLowerCase() === str(v, 24).toLowerCase());
      const rows: string[][] = [];
      for (const a of arr(raw.atividades).slice(0, 10)) {
        if (!isObj(a)) continue;
        const name = str(a.atividade, 70);
        const r = find(a.r);
        const acc = find(a.a);
        // Toda atividade tem quem faz e um só responsável pelo resultado, os dois da lista de papéis.
        if (!name || !r || !acc) continue;
        const cell = new Map<string, string[]>();
        const put = (p: string | undefined, letter: string) => {
          if (p && !(cell.get(p) ?? []).includes(letter)) cell.set(p, [...(cell.get(p) ?? []), letter]);
        };
        put(r, "R");
        put(acc, "A");
        for (const c of arr(a.c)) put(find(c), "C");
        for (const i of arr(a.i)) put(find(i), "I");
        rows.push([name, ...papeis.map((p) => (cell.get(p) ?? []).join(", "))]);
      }
      return rows.length >= 2 ? { layout: "table", head: ["Atividade", ...papeis], rows, widths: [2, ...papeis.map(() => 0.7)] } : null;
    },
    blank: () => ({ layout: "table", head: ["Atividade", "Papel 1", "Papel 2", "Papel 3", "Papel 4"], rows: emptyRows(5, 5), widths: [2, 0.7, 0.7, 0.7, 0.7] })
  },
  rotina: {
    title: "Rotina de gestão: os rituais",
    layout: "table",
    about:
      "A rotina de gestão é o calendário fixo de conversas que mantém a empresa andando sem depender da memória do dono: curtas e frequentes para o dia a dia, mais longas e raras para a estratégia. Cada ritual tem dia, hora, duração, quem participa e pauta; o que é decidido vai para o quadro de ações com responsável e prazo.",
    example: {
      tipo: "rotina",
      rituais: [
        { ritual: "ritual", quando: "dia e hora", duracao: "tempo", quem: "participantes", pauta: "pauta curta" },
        { ritual: "outro ritual", quando: "dia e hora", duracao: "tempo", quem: "participantes", pauta: "pauta curta" }
      ]
    },
    sample: {
      tipo: "rotina",
      rituais: [
        { ritual: "Reunião do dia", quando: "Todo dia, 8h", duracao: "15 min", quem: "Equipe da operação", pauta: "Pedidos do dia e o que está travado" },
        { ritual: "Indicadores da semana", quando: "Segunda, 9h", duracao: "45 min", quem: "Dono e gerentes", pauta: "KPIs, ações atrasadas e decisões" },
        { ritual: "Revisão do trimestre", quando: "Última sexta do trimestre", duracao: "3 h", quem: "Sócios", pauta: "OKRs, caixa e prioridades do próximo trimestre" }
      ]
    },
    parse: (raw) => {
      const rows = arr(raw.rituais)
        .map((r) => (isObj(r) ? [str(r.ritual, 40), str(r.quando, 40), str(r.duracao, 20), str(r.quem, 60), str(r.pauta, 110)] : null))
        .filter((r): r is string[] => !!r && !!r[0] && !!r[1] && !!r[4])
        .slice(0, 8)
        .map((r) => r.map((x) => x || "-"));
      return rows.length >= 2 ? { layout: "table", head: ROTINA_HEAD, rows, widths: [1.1, 1, 0.6, 1, 2] } : null;
    },
    blank: () => ({ layout: "table", head: ROTINA_HEAD, rows: emptyRows(5, 4), widths: [1.1, 1, 0.6, 1, 2] })
  }
};

export const FRAME_TYPES = () => Object.keys(FRAMES);

/* ------------------------------------------------------------------ leitura da linha */

/** Linha de quadro no texto (inteira, até o fim da linha). */
export const FRAME_LINE = /^[ \t]*\[\[QUADRO.*$/gim;
const LINE_BODY = /^\s*\[\[\s*QUADRO\s*(\{.*\})\s*\]\]\s*$/i;

/** Monta a linha que vai no texto (o sistema usa para o modelo em branco e o provedor de teste). */
export const frameLine = (json: Raw) => `[[QUADRO ${JSON.stringify(json)}]]`;

/** Converte o JSON da linha em um quadro desenhável, ou null. `modelo: true` só vale como modelo em branco. */
export function parseFrame(raw: unknown): FrameSpec | null {
  if (!isObj(raw)) return null;
  const type = str(raw.tipo, 30).toLowerCase();
  const def = FRAMES[type];
  if (!def) return null;
  const blank = raw.modelo === true;
  let p: Parsed | null;
  try {
    p = blank ? def.blank() : def.parse(raw);
  } catch {
    p = null;
  }
  if (!p) return null;
  return {
    type,
    title: def.title,
    subtitle: blank ? "" : (p.subtitle ?? ""),
    layout: p.layout,
    about: def.about,
    note: blank ? "Modelo para você preencher com a equipe: o quadro desta empresa não pôde ser montado com segurança." : (p.note ?? ""),
    blank,
    boxes: p.boxes ?? [],
    head: p.head ?? [],
    rows: p.rows ?? [],
    widths: p.widths ?? (p.head ?? []).map(() => 1)
  };
}

/** Lê uma linha `[[QUADRO {...}]]`; devolve o JSON cru e o quadro (null se inválido). */
export function readFrameLine(line: string): { json: Raw | null; spec: FrameSpec | null } {
  const m = line.trim().match(LINE_BODY);
  if (!m) return { json: null, spec: null };
  let json: unknown;
  try {
    json = JSON.parse(m[1]);
  } catch {
    // Aspas curvas no lugar das retas (alguns modelos trocam): uma segunda leitura com as retas.
    try {
      json = JSON.parse(m[1].replace(/[“”]/g, '"').replace(/[‘’]/g, "'"));
    } catch {
      return { json: null, spec: null };
    }
  }
  return { json: isObj(json) ? json : null, spec: parseFrame(json) };
}

/* ------------------------------------------------------------------ pedido e conferência */

const norm = (v: unknown): string => JSON.stringify(v, (_k, x) => (typeof x === "string" ? x.trim().toLowerCase() : x));

/** Quadros pedidos num prompt: um por linha de exemplo `[[QUADRO {...}]]`. */
export function framesRequested(prompt: string): { type: string; example: Raw }[] {
  const out: { type: string; example: Raw }[] = [];
  for (const m of prompt.matchAll(FRAME_LINE)) {
    const { json, spec } = readFrameLine(m[0]);
    if (json && spec && !out.some((o) => o.type === spec.type)) out.push({ type: spec.type, example: json });
  }
  return out;
}

export type FrameCheck = { type: string; state: "ok" | "faltou" | "invalido" | "copiado" | "modelo" };

/**
 * Confere, para cada quadro pedido, se o texto trouxe um válido. "copiado": a IA repetiu o exemplo do prompt;
 * "modelo": a IA mandou o modelo em branco (só o sistema pode).
 */
export function checkFrames(text: string, requested: { type: string; example: Raw }[]): FrameCheck[] {
  const found = [...text.matchAll(FRAME_LINE)].map((m) => readFrameLine(m[0]));
  return requested.map((r) => {
    const mine = found.filter((f) => (f.spec?.type ?? str(f.json?.tipo, 30).toLowerCase()) === r.type);
    if (mine.some((f) => f.spec && !f.spec.blank && norm(f.json) !== norm(r.example))) return { type: r.type, state: "ok" };
    if (mine.some((f) => f.spec?.blank)) return { type: r.type, state: "modelo" };
    if (mine.some((f) => f.spec)) return { type: r.type, state: "copiado" };
    // Linha com "QUADRO" e o tipo certo mas JSON quebrado ou fora do esquema.
    const typed = [...text.matchAll(FRAME_LINE)].some((m) => m[0].includes(`"${r.type}"`));
    return { type: r.type, state: mine.length || typed ? "invalido" : "faltou" };
  });
}

/** Linhas de quadro inválidas, pedidas ou não (o PDF as descarta). */
export function brokenFrameLines(text: string): number {
  return [...text.matchAll(FRAME_LINE)].filter((m) => !readFrameLine(m[0]).spec).length;
}

/**
 * Depois da última tentativa: o quadro pedido que não veio certo entra como modelo em branco no fim do texto,
 * e as linhas inválidas somem.
 */
export function withFrameFallback(text: string, requested: { type: string; example: Raw }[]): string {
  if (!requested.length && !/\[\[QUADRO/i.test(text)) return text;
  const checks = checkFrames(text, requested);
  let out = text
    .replace(FRAME_LINE, (line) => {
      const { json, spec } = readFrameLine(line);
      if (!spec) return "";
      // Exemplo copiado ou modelo mandado pela IA: sai e o sistema põe o modelo dele.
      const r = requested.find((x) => x.type === spec.type);
      if (spec.blank || (r && norm(json) === norm(r.example))) return "";
      return line;
    })
    .replace(/\n{3,}/g, "\n\n");
  const missing = checks.filter((c) => c.state !== "ok").map((c) => frameLine({ tipo: c.type, modelo: true }));
  if (missing.length) out = `${out.trimEnd()}\n\n${missing.join("\n\n")}\n`;
  return out;
}

/** Contagem do que ficou no texto final, por tipo: true = quadro da IA, false = modelo em branco. Para o dashboard. */
export function frameTally(text: string): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const m of text.matchAll(FRAME_LINE)) {
    const { spec } = readFrameLine(m[0]);
    if (spec) out[spec.type] = out[spec.type] || !spec.blank;
  }
  return out;
}

/**
 * Instrução de um quadro para o prompt. `ask` diz o que vai em cada campo; `where`, onde a linha entra no texto.
 * O exemplo é o do registro, para o contrato (tests/unit/quadros.test.ts) garantir que ele passa no parser.
 */
export function frameRequest(type: string, ask: string, where: string, example?: Raw): string {
  const def = FRAMES[type];
  if (!def) throw new Error(`frameSpec: quadro desconhecido: ${type}`);
  return `Quadro "${def.title}" (obrigatório). ${ask}
Formato: UMA linha sozinha, começando com [[QUADRO e terminando com ]], com o JSON em uma única linha (aspas retas, sem quebras de linha, sem bloco de código e sem texto na mesma linha). Não explique o formato nem mencione "JSON" ou "marcador" no texto: o sistema desenha o quadro e explica o método ao leitor. Use os dados reais desta empresa, tirados das respostas e da sua análise; nunca copie os textos do exemplo. Logo depois da linha, escreva de 2 a 4 frases sobre o que o quadro mostra para este negócio. Coloque a linha ${where}:
${frameLine(example ?? def.example)}`;
}
