import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFString, StandardFonts, rgb } from "pdf-lib";
import { toDrawable } from "../core/sanitize.js";

export const countPages = async (buffer: Buffer | Uint8Array) => (await PDFDocument.load(buffer)).getPageCount();

/** Junta vários PDFs (em memória) em um só, na ordem recebida. */
export async function mergePdfBuffers(buffers: Array<Buffer | Uint8Array>): Promise<PDFDocument> {
  if (!buffers.length) throw new Error("mergePdfBuffers: nenhum PDF fornecido.");
  const merged = await PDFDocument.create();
  for (const buffer of buffers) {
    const doc = await PDFDocument.load(buffer);
    const pages = await merged.copyPages(doc, doc.getPageIndices());
    pages.forEach((p) => merged.addPage(p));
  }
  return merged;
}

/** Rodapé "texto | n / total" a partir da segunda página (a capa não leva número). */
export async function stampPageNumbers(doc: PDFDocument, label: string) {
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const clean = toDrawable(label).replace(/[^\x20-\xFF]/g, "");
  pages.forEach((page, i) => {
    if (i === 0) return;
    const { width } = page.getSize();
    const text = `${clean ? clean + "  |  " : ""}${i + 1} / ${pages.length}`;
    page.drawText(text, { x: (width - font.widthOfTextAtSize(text, 8)) / 2, y: 26, size: 8, font, color: rgb(0.42, 0.45, 0.5) });
  });
}

/** Marcadores do PDF (painel lateral dos leitores): um por capítulo, apontando para a primeira página dele. */
export function addOutline(doc: PDFDocument, items: { title: string; pageIndex: number }[]) {
  if (!items.length) return;
  const ctx = doc.context;
  const pages = doc.getPages();
  const root = ctx.nextRef();
  const refs = items.map(() => ctx.nextRef());
  items.forEach((it, i) => {
    ctx.assign(
      refs[i],
      ctx.obj({
        Title: PDFHexString.fromText(it.title),
        Parent: root,
        Dest: [pages[Math.min(it.pageIndex, pages.length - 1)].ref, PDFName.of("Fit")],
        ...(i > 0 ? { Prev: refs[i - 1] } : {}),
        ...(i < items.length - 1 ? { Next: refs[i + 1] } : {})
      })
    );
  });
  ctx.assign(root, ctx.obj({ Type: "Outlines", First: refs[0], Last: refs[refs.length - 1], Count: items.length }));
  doc.catalog.set(PDFName.of("Outlines"), root);
  doc.catalog.set(PDFName.of("PageMode"), PDFName.of("UseOutlines"));
}

/** Resumo de um PDF pronto: páginas, título, autor e a página (1 a N) que cada marcador aponta. Serve para testes e conferência. */
export async function inspectPdf(buffer: Buffer | Uint8Array) {
  const doc = await PDFDocument.load(buffer);
  const pages = doc.getPages();
  const bookmarkPages: number[] = [];
  const root = doc.catalog.lookupMaybe(PDFName.of("Outlines"), PDFDict);
  let ref = root?.get(PDFName.of("First"));
  for (let guard = 0; ref && guard < 10000; guard++) {
    const item = doc.context.lookup(ref, PDFDict);
    const dest = item.lookup(PDFName.of("Dest"), PDFArray);
    const target = dest.get(0);
    bookmarkPages.push(pages.findIndex((p) => p.ref === target) + 1);
    ref = item.get(PDFName.of("Next"));
  }
  return { pages: doc.getPageCount(), title: doc.getTitle(), author: doc.getAuthor(), language: doc.catalog.lookupMaybe(PDFName.of("Lang"), PDFString, PDFHexString)?.decodeText(), bookmarkPages };
}
