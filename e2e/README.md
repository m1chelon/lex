# Varredura ponta a ponta

Abre o app no navegador e passa por todas as abas, matérias, cursos, editais e modos de jogo,
força conflitos de sessão, termina sessões e confere se "Continuar" segue para o artigo seguinte.
Registra erros de console, exceções e telas quebradas ("Algo deu errado") ou vazias.

```
npm run build && npx vite preview --port 4173 &
pip install playwright && playwright install chromium
python3 e2e/e2e.py            # tudo
python3 e2e/e2e.py modos      # só uma parte: abas, leis, modos, progressao, cursos, concursos
```

## Validação por modalidade

Para validar a distribuição pública, use Node com `npm ci`, `npm run build:public` e
`npx vite preview --host 127.0.0.1 --port 4173 --outDir dist-public`. Em outro terminal,
instale as dependências de teste com `pip install "playwright>=1.51" reportlab` e
`playwright install chromium`. Se já houver um Chromium local, use a variável
`CHROMIUM_PATH` com o caminho do executável.

- `python e2e/navigation.py` alterna as abas em quadros consecutivos e verifica o foco, a posição do indicador, a rotação da tela, as opções do Calendário e o retorno ao catálogo. Repete as trocas com movimento reduzido e com o modo de desempenho.
- `python e2e/continuity.py` confere uma rodada completa com revanche, restauração em perfil limpo, rascunhos em duas abas, nota líquida com toque duplo e entrega automática no fim do tempo. Aceita os filtros `blitz`, `backup`, `drafts`, `exam` e `expiry`.
- `python e2e/modes.py` abre uma cópia limpa do perfil por modalidade. Confere a primeira correção e o avanço nos seis treinos. Nos simulados, marca uma resposta, avança e entrega antecipadamente nos três estilos e nos dois editais.
- `python e2e/catalog.py` testa a pesquisa sem acentos e responde à primeira questão de cada curso até a correção.
- `python e2e/reader.py` cria em memória um ZIP de três páginas para cada concurso. Testa orientação, zoom, página salva, foco, seleção, remoção de destaque e passagem para questões. O PDF tem texto nativo e não depende de OCR. A instalação inválida deve conservar o pacote anterior. Uma revisão pausada deve reabrir na correção, sem avanço automático.

Os testes usam perfis temporários do navegador. O roteiro `e2e.py modos` continua útil para os conflitos entre sessões, em complemento ao teste isolado de cada modalidade.

- `python e2e/experience.py` troca atalhos, volume e mão preferida, pausa uma questão com lacuna preenchida e transfere o arquivo para um contexto móvel isolado. Confere o relógio, as respostas, o texto legal lateral e o relatório. A conta Google é simulada apenas nos testes unitários.
- O roteiro `reader.py` também testa os dois cadernos com notas, busca de texto, miniaturas e prática.
- `python e2e/atelier.py` exercita a sala de estudos, o relógio pausado, a jornada, a biblioteca, as preferências e a exportação em PNG.
- `python e2e/platforms.py` mede as telas durante rotação e digitação e valida abertura offline.
- `python e2e/concurrency.py` confere o Pomodoro entre abas, abre duas abas no mesmo perfil e verifica se uma confirmação desatualizada pode substituir um treino que acabou de receber uma resposta.
