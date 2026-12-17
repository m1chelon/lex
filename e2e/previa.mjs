// Gera uma cópia local para revisão. Não registra service worker nem inclui pacotes privados.
import { build } from 'vite';
import react from '@vitejs/plugin-react';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';

const root = 'dist-public';
const files = ['manifest.json', 'verification.json', ...(await readdir(root+'/data/laws'))
  .filter(name => name.endsWith('.json')).map(name => 'laws/'+name)];
const data = {};
for (const file of files) {
  data['./data/'+file] = gzipSync(await readFile(root+'/data/'+file)).toString('base64');
}
const movie = await readFile(root+'/primeiro-treino.mp4', 'base64');
const altMovie = await readFile(root+'/primeiro-treino.webm', 'base64');
const poster = await readFile(root+'/primeiro-treino.webp', 'base64');
const result = await build({
  configFile: false, publicDir: false, base: './', plugins: [react()],
  build: { write: false, cssCodeSplit: false, assetsInlineLimit: 32*1024*1024,
    target: 'es2022', modulePreload: false,
    rollupOptions: { input: 'src/main.tsx', output: { inlineDynamicImports: true } } },
});
const js = result.output.find(file => file.isEntry).code;
const css = result.output.find(file => file.fileName.endsWith('.css')).source;
if (!js.includes('./primeiro-treino.mp4')) throw Error('Vídeo ausente');
const program = js.replaceAll('./primeiro-treino.mp4', 'data:video/mp4;base64,' + movie)
  .replaceAll('./primeiro-treino.webm', 'data:video/webm;base64,' + altMovie)
  .replaceAll('./primeiro-treino.webp', 'data:image/webp;base64,' + poster)
  .replace(/<\/script/gi, '<\\/script');
await mkdir('previa', {recursive:true});
await writeFile('previa/LEX.html', `<!doctype html><html lang="pt-BR"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline' blob: data:; img-src data: blob:; font-src data:; media-src data: blob:; worker-src blob: data:; connect-src data: blob:">
<title>LEX · Versão de revisão local</title>
<style>${css}</style></head><body><div id="root"></div>
<script>
{
  const corpus = ${JSON.stringify(data)};
  const request = window.fetch.bind(window);
  window.fetch = async (resource, options) => {
    const value = typeof resource === 'string' && Object.hasOwn(corpus,resource) && corpus[resource];
    if (!value) return request(resource, options);
    const bytes = Uint8Array.from(atob(value), c => c.charCodeAt(0));
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Response(stream, {headers:{'Content-Type':'application/json'}});
  };
}
</script><script type="module">${program}</script></body></html>`);
