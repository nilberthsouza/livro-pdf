import { FRAMES } from "../core/frameSpec.js";

// Guia que a IA lê antes de escrever: o que o livro-pdf desenha, a sintaxe de cada recurso e as regras de qualidade.
// Os quadros vêm direto do registro (FRAMES), então um quadro novo entra no guia sem escrever mais nada.

export const CHARTS = [
  ['pareto', '{"tipo":"pareto","titulo":"Causas de atraso","unidade":"%","estimado":true,"nota":"fonte ou aviso","itens":[{"nome":"Causa A","valor":40},{"nome":"Causa B","valor":25},{"nome":"Causa C","valor":10}]}', "3 a 8 itens, ordenados do maior para o menor"],
  ['barras', '{"tipo":"barras","titulo":"Vendas por mês","unidade":"R$","meta":{"valor":50,"rotulo":"meta"},"itens":[{"nome":"Jan","valor":30},{"nome":"Fev","valor":45}]}', "1 a 10 itens; meta é opcional"],
  ['funil', '{"tipo":"funil","titulo":"Do contato à venda","etapas":[{"nome":"Contatos","valor":100},{"nome":"Propostas","valor":40},{"nome":"Vendas","valor":10}]}', "2 a 6 etapas, a primeira maior que zero"],
  ['risco', '{"tipo":"risco","titulo":"Riscos","itens":[{"nome":"Queda de fornecedor","prob":3,"impacto":5}]}', "prob e impacto de 1 a 5, até 8 itens"],
  ['quadrantes', '{"tipo":"quadrantes","titulo":"Prioridades","caixas":[{"titulo":"Fazer já","itens":["a","b"]},{"titulo":"Planejar","itens":["c"]}]}', "2 a 4 caixas, até 4 itens cada"],
  ['sipoc', '{"tipo":"sipoc","titulo":"Processo","fornecedores":["x"],"entradas":["y"],"processo":["1","2","3"],"saidas":["z"],"clientes":["w"]}', "o miolo (processo) é obrigatório"],
  ['linha_do_tempo', '{"tipo":"linha_do_tempo","titulo":"Plano","fases":[{"nome":"30 dias","itens":["a"]},{"nome":"60 dias","itens":["b"]}]}', "2 a 4 fases"]
] as const;

export function guiaDeEscrita(): string {
  const frames = Object.entries(FRAMES)
    .map(([t, d]) => `- **${t}** (${d.title}): \`[[QUADRO ${JSON.stringify(d.sample)}]]\``)
    .join("\n");
  const charts = CHARTS.map(([t, ex, note]) => `- **${t}**: \`[[GRAFICO ${ex}]]\`  (${note})`).join("\n");
  return `# Guia para montar um livro com o livro-pdf

## Fluxo de trabalho
1. \`livro_criar\` cria a pasta do livro (livro.json + capitulos/).
2. Planeje o sumário ANTES de escrever: liste os capítulos, a ordem e a parte (area) de cada um.
3. Escreva um capítulo por vez com \`livro_salvar_capitulo\` (arquivo como \`02-mercado.md\`). A resposta já traz os problemas encontrados: corrija na hora.
4. \`livro_configurar\` ajusta título, autor, cores, capa e glossário.
5. \`livro_conferir\` roda a conferência do livro todo. Resolva todos os ERROS; avisos merecem atenção.
6. \`livro_gerar\` produz o PDF. \`livro_previa\` mostra uma página como imagem para você conferir o visual.

## Sintaxe de cada capítulo (Markdown)
- Título do capítulo: a primeira linha \`# Título\` vira o título (ou use o parâmetro titulo). Dentro do capítulo use \`##\`, \`###\` e \`####\`, sem pular nível.
- Parágrafos curtos (3 a 5 linhas). **negrito**, *itálico*, \`código\`, [links](https://exemplo.com).
- Listas com \`-\` ou \`1.\`; sublistas recuadas com 2 espaços.
- Tabelas: \`| A | B |\` com a linha \`|---|---|\` depois do cabeçalho; até 6 colunas.
- Citação: \`> texto\`. Avisos: \`> [!NOTA] texto\`, \`> [!DICA] texto\`, \`> [!ATENCAO] texto\`, \`> [!IMPORTANTE] texto\`.
- Código: cerca de três crases com a linguagem. O conteúdo não é interpretado.
- Fórmula em destaque: \`$$ lucro = receita - custo $$\` (uma linha).
- Imagem: \`![Legenda](arquivo.png)\` sozinha na linha, com o arquivo em imagens/ (só PNG ou JPG).
- Quebra de página: \`<!-- pagebreak -->\`.

## Gráficos (uma linha, JSON válido numa linha só)
${charts}

Se o JSON estiver fora do formato o gráfico NÃO aparece e a conferência acusa erro. Use só números que você sabe de onde vêm; se forem exemplos, marque \`"estimado":true\` e diga na nota.

## Quadros de ferramentas de gestão (uma linha por quadro)
${frames}

O texto "como usar" de cada quadro é escrito pelo sistema: mande só os itens.

## Regras de qualidade
- Um capítulo bom tem de 400 a 1500 palavras e uma ideia central. Menos de 80 palavras dispara aviso.
- Nunca deixe marcadores: \`[Nome]\`, \`TODO\`, \`XXX\`, \`a definir\`. Se faltar dado, escreva a hipótese e diga que é hipótese.
- Não invente depoimento, estatística nem fonte. Dado ilustrativo precisa estar marcado como exemplo.
- A fonte do PDF não tem emojis nem setas Unicode: use texto (-> vira seta ASCII). Caracteres sem fonte saem como "?" e a conferência avisa.
- Não use HTML. Não escreva JSON solto no texto. Não escreva o título do capítulo de novo dentro do texto.
- Termine cada capítulo com uma frase completa.
`;
}
