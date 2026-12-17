import { expect, it } from 'vitest';
import { orderLessons } from '../src/learn/lessonOrder';

function sort(subject:string,...titles:string[]) {
  const lessons = titles.map((title,i)=>({title,subject,id:String(i),number:titles.length-i,pdf:'a.pdf'}));
  const sorted = orderLessons(lessons);
  expect(lessons.map(l=>l.title)).toEqual(titles);
  return sorted.map(l=>l.title);
}
it('ordena as partes por número e mantém lacunas sem inventar aulas',()=>{
  expect(sort('Direito Processual Civil','Execução – Parte X','Execução - Parte IV','Execução – Parte II'))
    .toEqual(['Execução – Parte II','Execução - Parte IV','Execução – Parte X']);
});
it('separa processo penal, penal e legislação especial',()=>{
  expect(sort('Direito Processual Penal','Juizados Especiais','Sentença','Inquérito Policial','Prisão em Flagrante'))
    .toEqual(['Inquérito Policial','Prisão em Flagrante','Sentença','Juizados Especiais']);
  expect(sort('Direito Penal','Crimes contra a Administração Pública','Crimes contra a Pessoa','Teoria do Crime – Introdução'))
    .toEqual(['Teoria do Crime – Introdução','Crimes contra a Pessoa','Crimes contra a Administração Pública']);
});
it('considera números explícitos sem confundir lei e número de questões com posição',()=>{
  expect(sort('Outra matéria','Aula 10 - A','Lei n. 1/2020','Aula 02 - B','Aula 01 - C'))
    .toEqual(['Aula 01 - C','Aula 02 - B','Aula 10 - A','Lei n. 1/2020']);
});
it('prioriza o código em vez da sequência comercial e intercala artigos explícitos',()=>{
  expect(sort('CP','Aula 01 - Peculato','Aula 20 - Furto','Art. 121 – Homicídio','Art. 107'))
    .toEqual(['Art. 107','Art. 121 – Homicídio','Aula 20 - Furto','Aula 01 - Peculato']);
  expect(sort('CPC','Recursos','Aula 1 - Execução','Art. 1.015','Art. 294','Comunicação dos Atos Processuais','Distribuição'))
    .toEqual(['Comunicação dos Atos Processuais','Distribuição','Art. 294','Aula 1 - Execução','Recursos','Art. 1.015']);
  expect(sort('CPP','Aula 01 - Prova','Aula 03 - Inquérito','Aula 02 - Ação Penal'))
    .toEqual(['Aula 03 - Inquérito','Aula 02 - Ação Penal','Aula 01 - Prova']);
});
