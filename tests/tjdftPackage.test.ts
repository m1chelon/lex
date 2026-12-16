import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { databases, getLesson, installContent } from '../src/data/tjmsContent';

const packagePath=process.env.LEX_TJDFT_PACKAGE;
it.skipIf(!packagePath)('instala o pacote privado real e lê todas as 151 aulas', async () => {
  const bytes=await readFile(packagePath!);
  const file=new File([new Uint8Array(bytes)],'lex-tjdft.zip',{type:'application/zip'});
  const progress:number[]=[];
  await installContent(file,'tjdft',v=>progress.push(v));
  expect(progress.at(-1)).toBe(100);
  expect(await databases.tjdft.catalog.count()).toBe(151);
  expect(await databases.tjms.catalog.count()).toBe(0);
  const lessons=await databases.tjdft.catalog.toArray();
  let total=0;
  for (const l of lessons) {
    const q=await getLesson(l.id,'tjdft');
    expect(l.number).toBeGreaterThan(0);
    expect(l.number).toBe(q.questions.length);
    expect(await databases.tjdft.pdf.get(l.id)).toBeTruthy();
    total+=q.questions.length;
  }
  expect(total).toBeGreaterThan(7300);
  await expect(installContent(file,'tjsp')).rejects.toThrow('pacote do TJSP');
}, 180000);
