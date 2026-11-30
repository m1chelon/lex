import { createWorker, OEM } from 'tesseract.js';
import workerPath from 'tesseract.js/dist/worker.min.js?url';
import corePath from 'tesseract.js-core/tesseract-core-lstm.wasm.js?url';
import model from '@tesseract.js-data/por/4.0.0_best_int/por.traineddata.gz?url';
import type { PDFPageProxy } from 'pdfjs-dist';

export async function recognizePage(page:PDFPageProxy, signal:AbortSignal) {
  const natural=page.getViewport({scale:1});
  const viewport=page.getViewport({scale:2100/Math.max(natural.width,natural.height)});
  const canvas=document.createElement('canvas');
  canvas.width=Math.ceil(viewport.width); canvas.height=Math.ceil(viewport.height);
  const render=page.render({canvas,viewport});
  const cancel=()=>render.cancel();
  signal.addEventListener('abort',cancel,{once:true});
  try {
    await render.promise;
    signal.throwIfAborted();
    const langPath=new URL('.',new URL(model,document.baseURI)).href;
    const worker=await createWorker('por',OEM.LSTM_ONLY,{workerPath,corePath,langPath});
    const stop=()=>{void worker.terminate()};
    try {
      signal.throwIfAborted(); signal.addEventListener('abort',stop,{once:true});
      const result=await worker.recognize(canvas);
      return result.data.words.filter(w=>w.text.trim()).map(({text,bbox:b})=>({
        text,x:b.x0/canvas.width,y:b.y0/canvas.height,w:(b.x1-b.x0)/canvas.width,h:(b.y1-b.y0)/canvas.height
      }));
    } finally {signal.removeEventListener('abort',stop); if(!signal.aborted)await worker.terminate();else stop()}
  } finally {signal.removeEventListener('abort',cancel);canvas.width=canvas.height=0}
}
