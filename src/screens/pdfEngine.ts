// O leitor, a camada de texto e a busca de comentários precisam do mesmo PDF.js.
// O pacote de compatibilidade inclui Uint8Array.toHex também dentro do worker.
import { GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';
import worker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

GlobalWorkerOptions.workerSrc = worker;
export { getDocument, TextLayer, type PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
