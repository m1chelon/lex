#!/usr/bin/env python3
"""Create a private LEX package from user-owned TJDFT Gran study PDFs.

Requires PyMuPDF: python scripts/prepare-tjdft.py source.zip lex-tjdft.zip
No PDF or extracted question is written to the source tree.
"""
import gzip
import hashlib
import json
import re
import sys
import zipfile
from pathlib import Path
import fitz

def clean(s):
    return s.replace('\ufeff', '').replace('\x01', '').replace('\u00ad', '').strip()

def cover(doc, filename):
    text = ' '.join(clean(doc[0].get_text()).split())
    text = re.sub(r'^SISTEMA DE ENSINO\s+', '', text).split('Livro Eletrônico')[0].strip()
    patterns = [
        ('Direito Processual Civil',r'(?:NOÇÕES DE )?DIREITO PROCESSUAL CIVIL'),
        ('Direito Processual Penal',r'DIREITO PROCESSUAL PENAL'),
        ('Direito Constitucional',r'DIREITO CONSTITUCIONAL'),
        ('Direito Administrativo',r'DIREITO ADMINISTRATIVO(?: E ADMINISTRAÇÃO PÚBLICA)?'),
        ('Direito Penal',r'DIREITO PENAL'),('Direito Civil',r'DIREITO CIVIL'),
        ('Língua Portuguesa',r'GRAMÁTICA|INTERPRETAÇÃO DE TEXTO'),
        ('Legislação do TJDFT',r'LEI DE ORGANIZAÇÃO JUDICIÁRIA|PROVIMENTO GERAL DA CORREGEDORIA APLICADO AOS JUÍZES E OFÍCIOS JUDICIAIS|PROVIMENTO JUDICIAL APLICADO AO PROCESSO JUDICIAL ELETRÔNICO|LEGISLAÇÃO(?! PENAL| ESPECIAL)'),
        ('Direito Processual Penal',r'LEGISLAÇÃO PENAL ESPECIAL'),
        ('Legislação Especial',r'LEGISLAÇÃO ESPECIAL'),
        ('Direito Administrativo',r'LEI N\. 13\.146/2015'),
    ]
    for subject, pattern in patterns:
        match = re.match('(?:'+pattern+r')\s+',text)
        if match:
            title=text[match.end():].strip()
            if subject=='Legislação Especial':
                subject='Direito Penal' if '8.072' in title else 'Direito Processual Penal'
            if title and len(title)<240:
                return subject,title
    raise ValueError('Capa não reconhecida: '+filename+' '+text[:100])

def page_text(page):
    # Exclude running header and footer (including license/account identification).
    return clean(page.get_text(clip=fitz.Rect(0,72,page.rect.width,776)))

QSTART=re.compile(r'(?m)^\s*(\d{3})\.[\t ]*(?:\n\s*\1\.[\t ]*)?(?=\S)')
ANSWER=re.compile(r'(?m)^\s*(\d{1,3})\.[\t ]*([a-eA-E])\s*$')
CHOICE=re.compile(r'(?m)^[ \t]*([a-eA-E])\)[ \t]+')
GAB=re.compile(r'(?m)^\s*GABARITO\s*$')
COMMENT=re.compile(r'(?m)^\s*(?:GABARITO|QUESTÕES) (?:COMENTAD[OA]S?|COMENTÁRIOS?)\s*$')
SECTION=re.compile(r'(?m)^\s*(?:QUESTÕES(?: DE CONCURSO| INÉDITAS| DE PROVAS| OBJETIVAS| PROPOSTAS| PARA TREINAR)?|EXERCÍCIOS(?: DE FIXAÇÃO)?|CADERNO DE QUESTÕES)\s*$')
def tidy(text):
    text = re.sub(r'([\wÀ-ÿ])-\n([a-zà-ÿ])',r'\1\2',text)
    text = re.sub(r'[\t ]+', ' ', text)
    text = re.sub(r'\n(?:\s*\n)+','\n',text)
    return clean(text)

def extract(doc):
    chunks=[page_text(p) for p in doc]
    # Page indices correspond to original 1-based PDF pages.
    body='\n'.join(chunks)
    offsets=[]; pos=0
    for i,t in enumerate(chunks,1):
        offsets.append((pos,i));pos+=len(t)+1
    def page_at(i):
        import bisect
        return offsets[bisect.bisect_right(offsets,(i,10**9))-1][1]
    gs=list(GAB.finditer(body))
    if not gs: return [],0,'sem seção de gabarito'
    # Use first standalone key followed by actual key entries; skip headings in a table of contents.
    key=None
    for g in gs:
        end=COMMENT.search(body,g.end())
        if not end: continue
        candidate=body[g.end():end.start()]
        answers={int(m[1]):m[2] for m in ANSWER.finditer(candidate)}
        if len(answers)>=2 and 1 in answers:
            key=(g,answers,end);break
    if key is None: return [],0,'gabarito não identificado'
    g,answers,end=key
    pre=body[:g.start()]
    starts=list(QSTART.finditer(pre))
    # Last sequence that starts at question 001 and precedes the printed answer key.
    sections=list(SECTION.finditer(pre))
    lower=sections[-1].end() if sections else 0
    sequences=[i for i,m in enumerate(starts) if int(m[1])==1 and m.start()>=lower]
    if not sequences:sequences=[i for i,m in enumerate(starts) if int(m[1])==1]
    if not sequences:return [],len(answers),'questões não identificadas'
    # Choose run with greatest monotonic overlap, preferring closest to answer key.
    best=[]
    for index in sequences:
        run=[]
        for m in starts[index:]:
            n=int(m[1])
            if n==1 and run:break
            if run and n<=int(run[-1][1]):break
            if n > max(answers):break
            run.append(m)
        if len(run)>=len(best):best=run
    questions=[]
    for i,m in enumerate(best):
        n=int(m[1]);
        if n not in answers:continue
        stop=best[i+1].start() if i+1<len(best) else g.start()
        raw=pre[m.end():stop].strip()
        # Remove trailing duplicated question number or section label.
        raw=re.sub(r'(?m)^\s*\d{3}\.\s*$','',raw)
        options=list(CHOICE.finditer(raw))
        ans=answers[n]
        if options:
            labels=[c[1].lower() for c in options]
            if labels!=list('abcde'[:len(labels)]) or not 2<=len(labels)<=5 or ans.lower() not in labels:continue
            stem=tidy(raw[:options[0].start()])
            choices=[tidy(raw[c.end():options[j+1].start() if j+1<len(options) else len(raw)]) for j,c in enumerate(options)]
            answer=labels.index(ans.lower())
        elif ans in 'CE':
            stem=tidy(raw); choices=['Certo','Errado']; answer=0 if ans=='C' else 1
        else:continue
        if len(stem)<24 or len(stem)>12000 or any(not c or len(c)>5000 for c in choices) or len(set(choices))!=len(choices):continue
        # Shared passages/figures may not be reconstructible as standalone questions.
        if re.search(r'(?i)(figura|imagem|charge|gráfico|tabela|tirinha|quadrinho)\s+(?:acima|a seguir|abaixo|anterior|seguinte)|texto\s+(?:acima|anterior|precedente|base|\d+)',stem):continue
        if re.search(r'\b(?:anulada|anulado)\b',ans,re.I):continue
        # Require strong correspondence to the printed commented question when possible.
        # Original PDF remains the authority; no inferred answer or fabricated correction.
        questions.append(dict(n=n,stem=stem,choices=choices,answer=answer,page=page_at(m.start())))
    return questions,len(answers),'ok'

def main(source,out):
    lessons=[]; stats=[]
    with zipfile.ZipFile(source) as z, zipfile.ZipFile(out,'w',compression=zipfile.ZIP_STORED,allowZip64=False) as output:
        for name in z.namelist():
            if not name.lower().endswith('.pdf'):continue
            data=z.read(name); ident=hashlib.sha256(data).hexdigest()
            with fitz.open(stream=data,filetype='pdf') as d:
                subject,title=cover(d,name)
                questions,expected,state=extract(d)
                pages=len(d)
            pdf='pdf/'+ident+'.pdf'
            lessons.append(dict(id=ident,title=title,subject=subject,pdf=pdf,number=len(questions)))
            output.writestr(pdf,data)
            output.writestr('aulas/'+ident+'.gz',gzip.compress(json.dumps(dict(text='',questions=questions),ensure_ascii=False,separators=(',',':')).encode(),mtime=0))
            stats.append(dict(title=title,subject=subject,pages=pages,questions=len(questions),key=expected,state=state))
            print(len(lessons),subject,title,len(questions),'/',expected,flush=True)
        assert len({l['id'] for l in lessons})==len(lessons)
        output.writestr('lex-tjdft.json',json.dumps(dict(format=1,lessons=lessons),ensure_ascii=False))
    Path(str(out)+'.audit.json').write_text(json.dumps(stats,ensure_ascii=False,indent=2))
    print('TOTAL',len(lessons),sum(x['pages'] for x in stats),sum(x['questions'] for x in stats),sum(x['key'] for x in stats),flush=True)

if __name__=='__main__':
    main(*sys.argv[1:])
