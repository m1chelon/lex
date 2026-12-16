"""Joga em perfis temporários, confere pontuação, restauração e rascunhos entre abas."""
import asyncio
import json
import sys
import traceback
from playwright.async_api import async_playwright, expect
from shoot import setup

URL = 'http://localhost:4173/'


async def stored(page, key):
    return await page.evaluate("""async key => {
        const id = localStorage['lex.active-profile'];
        const name = id && id !== 'principal' ? 'lex-player-' + id : 'lex';
        const read = req => new Promise((resolve,reject) => {
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
        const db = await read(indexedDB.open(name));
        try {
            if (!key) return await read(db.transaction('reviews').objectStore('reviews').getAll());
            return (await read(db.transaction('kv').objectStore('kv').get(key)))?.value;
        } finally { db.close(); }
    }""", key)


async def start(page, mode):
    await page.locator('.tabbar .fab').click()
    await page.locator('.jg-mode[data-mode="' + mode + '"]').click()
    if mode == 'provar':
        await page.get_by_role('button', name='Digitação', exact=True).click()
    await page.locator('.jg-footer button').click()
    await page.locator('.ex-wrap .question-content').wait_for()


async def answer_round(page, miss):
    # Usa o gabarito da partida local para controlar exatamente as respostas do teste.
    session = await stored(page, 'session')
    count = len(session['items'])
    for i, item in enumerate(session['items']):
        option = next(k for k, choice in enumerate(item['options']) if choice['correct'] == (i not in miss))
        await page.locator('.question-content .opt').nth(option).click()
        await expect(page.locator('.ex-wrap')).to_have_attribute('data-outcome', 'bad' if i in miss else 'ok')
        await page.locator('.answer-dock .btn-primary').click()
        await expect(page.locator('.answer-feedback')).to_have_count(0)
    await page.locator('.summary-dock').wait_for()
    rows = (await stored(page, 'session'))['results']
    assert len(rows) == count and sum(row['correct'] for row in rows) == count - len(miss)
    return count


async def blitz(page):
    await start(page,'relampago')
    assert await answer_round(page, {1, 11}) == 20
    await expect(page.locator('.blitz-score')).to_contain_text('18 de 20')
    assert await stored(page,'blitzBest') == 18
    await page.get_by_role('button',name='Refazer 2 erros agora').click()
    await page.locator('.question-content .opt').first.wait_for()
    assert await answer_round(page,set()) == 2
    await page.get_by_role('button',name='Concluir',exact=True).click()
    await page.reload(wait_until='networkidle')
    assert len(await stored(page,None)) == 22
    assert await stored(page,'blitzBest') == 18
    assert [(s['hits'],s['total']) for s in await stored(page,'scoreHistory')] == [(2,2),(18,20)]


async def backup(page):
    await start(page,'aprender')
    await page.get_by_role('button',name='Entendi',exact=True).click()
    await page.locator('.question-content .opt').first.click()
    await page.locator('.answer-feedback').wait_for()
    await page.get_by_role('button',name='Pausar e voltar',exact=True).click()
    await page.get_by_label('Abrir seu perfil').click()
    async with page.expect_download() as exported:
        await page.get_by_text('Exportar backup do progresso',exact=True).click()
    data = (await (await exported.value).path()).read_bytes()
    records = json.loads(data)
    key = next(row['key'] for row in records['kv'] if row['key'].startswith('calendar.activity.read.'))
    ctx = await page.context.browser.new_context(reduced_motion='reduce', viewport=dict(width=375,height=760))
    try:
        target = await ctx.new_page()
        target.set_default_timeout(18000)
        await target.goto(URL)
        await target.locator('input:visible').first.fill('Teste')
        await target.locator('select:visible').first.select_option(index=1)
        await target.get_by_role('button',name='Criar perfil e jogar').click()
        await target.get_by_label('Abrir seu perfil').click()
        async with target.expect_navigation():
            await target.locator('input[type=file][accept=".json,application/json"]').set_input_files(
                dict(name='backup.json',mimeType='application/json',buffer=data))
        await target.locator('.tabbar [data-tour=tab-calendar]').click()
        await expect(target.locator('.cal-report').first).to_be_visible()
        assert (await stored(target,key))['track'] == 'Lei seca'
        assert len(await stored(target,None)) == 1
        await target.locator('.tabbar [data-tour=tab-home]').click()
        await target.locator('.home-next-action').click()
        await target.locator('.ex-wrap .question-content').wait_for()
        assert len(await stored(target,None)) == 1
    finally:
        await ctx.close()


async def drafts(page):
    await start(page,'provar')
    answer = page.get_by_label('Resposta',exact=True)
    await answer.wait_for()
    other = await page.context.new_page()
    try:
        await other.goto(URL)
        await other.locator('.home-next-action').click()
        pending = other.get_by_label('Resposta',exact=True)
        await pending.wait_for()
        await answer.fill('primeira aba')
        await page.wait_for_timeout(500)
        assert (await stored(page,'session'))['draft'] == ['primeira aba']
        await pending.fill('outra aba')
        await other.get_by_role('button',name='Verificar',exact=True).click()
        await expect(other.get_by_text('O treino foi atualizado em outra aba.',exact=False).first).to_be_visible()
        assert (await stored(page,'session'))['draft'] == ['primeira aba']
        assert not await stored(page,None)
        await answer.fill('resposta final')
        await page.get_by_role('button',name='Verificar',exact=True).click()
        await page.locator('.answer-feedback').wait_for()
        assert len(await stored(page,None)) == 1
    finally:
        await other.close()


async def begin_exam(page):
    await page.locator('.tabbar .fab').click()
    await page.locator('.jg-mode[data-mode="simulado"]').click()
    await page.get_by_role('group', name='Estilo').locator('button').nth(1).click()
    await page.locator('.jg-footer button').click()
    await page.locator('.exam-layout .opt').first.wait_for()
    exam_id = (await stored(page, 'simulados'))[0]
    saved = await stored(page, 'sim:' + exam_id)
    assert len(saved['questoes']) == 10 and saved['tempoMin'] > 0
    return saved


async def exam(page):
    saved = await begin_exam(page)
    for i, question in enumerate(saved['questoes']):
        await page.get_by_role('button', name=f'Questão {i+1} de').wait_for()
        index = 0 if question['ce'] == 'C' else 1
        opt = page.locator('.exam-layout .opt').nth(index if i < 7 else 1 - index)
        if not i:
            await opt.evaluate('(b) => { b.click(); b.click(); }')
        else:
            await opt.click()
        await expect(opt).to_have_attribute('aria-pressed', 'true')
        if i < 9:
            await page.get_by_role('button', name='Próxima', exact=True).click()
    await page.get_by_role('button', name='Finalizar', exact=True).click()
    await page.get_by_role('button', name='Ver resultado').click()
    await page.get_by_role('button', name='Novo simulado').wait_for()
    await expect(page.locator('.card', has_text='nota líquida').locator('.title-l')).to_have_text('4')
    await expect(page.get_by_role('button', name='Refazer 3 erros agora')).to_be_visible()
    rows = await stored(page, None)
    assert len(rows) == 10 and sum(row['correct'] for row in rows) == 7


async def expiry(page):
    saved = await begin_exam(page)
    await page.locator('.exam-layout .opt').first.click()
    await expect(page.locator('.exam-layout .opt.selected')).to_have_count(1)
    await page.get_by_role('button', name='Próxima', exact=True).click()
    await page.get_by_role('button', name='Questão 2 de').wait_for()
    # Avança o relógio e responde antes de o próximo intervalo atualizar a tela.
    await page.locator('.exam-layout .opt').first.evaluate("""b => {
        const now = Date.now;
        Date.now = () => now() + 86400000;
        b.click();
    }""")
    await page.get_by_role('button', name='Novo simulado').wait_for()
    await expect(page.get_by_role('button', name='Resolver 9 questões em branco')).to_be_visible()
    result = await stored(page, 'sim:' + saved['id'])
    assert result['finishedAt'] and result['respostas'] == {saved['questoes'][0]['id']: 'C'}
    assert len(await stored(page, None)) == 1


async def main():
    async with async_playwright() as engine:
        browser, first, errors = await setup(engine)
        initial = await first.context.storage_state(indexed_db=True)
        await first.context.close()
        failed = []
        for case in (blitz, backup, drafts, exam, expiry):
            if sys.argv[1:] and case.__name__ not in sys.argv[1:]:
                continue
            context = await browser.new_context(storage_state=initial, viewport=dict(width=390,height=780),
                                                reduced_motion='reduce',service_workers='block')
            context.on('page',lambda pg: pg.on('pageerror',lambda e: errors.append(str(e))))
            page = await context.new_page()
            page.set_default_timeout(15000)
            try:
                await page.goto(URL)
                await case(page)
                assert not errors, errors
                print('OK',case.__name__,flush=True)
            except Exception as e:
                failed.append(case.__name__)
                print('FALHA',case.__name__,repr(e)[:500],(await page.inner_text('body'))[-300:],flush=True)
                traceback.print_exc()
            finally:
                errors.clear()
                await context.close()
        await browser.close()
        if failed:
            raise RuntimeError(failed)


if __name__ == '__main__':
    asyncio.run(main())
