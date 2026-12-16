// The public app may contain a reader, but installed course material stays on the device.
import { readdir, open } from 'node:fs/promises';
import { join } from 'node:path';

async function checkDirectory(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      await checkDirectory(path);
      continue;
    }
    const file = await open(path);
    const header = Buffer.alloc(5);
    try {
      await file.read(header, 0, header.length, 0);
    } finally {
      await file.close();
    }
    if (/\.(pdf|zip)$/i.test(path) || /(?:^|\/)lex-(?:tjms|tjsp|tjdft)\.json$/i.test(path) ||
        /(?:^|\/)aulas\/[a-f\d]{64}\.gz$/i.test(path) ||
        header.toString('ascii') === '%PDF-' || header.readUInt32LE() === 0x04034b50) {
      throw Error('Material privado encontrado na versão pública: ' + path);
    }
  }
}
await checkDirectory(process.argv[2] ?? 'dist-public');
