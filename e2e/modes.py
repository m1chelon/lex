"""Joga cada modalidade em um perfil sem sessão anterior. Falha se não houver correção."""
import asyncio
import sys
from playwright.async_api import async_playwright, expect
from shoot import setup

MODES = ('aprender', 'memorizar', 'memorizar-guiada', 'casos', 'provar', 'relampago',
         'leiseca', 'cebraspe', 'fgv', 'edital-tjsp', 'edital-tjms')


async def visibility(page, hidden):
    # Simula o evento do navegador em uma aba de teste isolada.
    await page.evaluate("""hidden => {
        if (hidden) Object.defineProperty(document, 'hidden', {configurable:true, value:true});
        else delete document.hidden;
        document.dispatchEvent(new Event('visibilitychange'));
    }""", hidden)


async def review_times(page, mode):
    return await page.evaluate("""async mode => {
        const profile = localStorage['lex.active-profile']
        const name = profile && profile !== 'principal' ? 'lex-player-' + profile : 'lex'
        const read = req => new Promise((resolve, reject) => {
            req.onsuccess = () => resolve(req.result)
            req.onerror = () => reject(req.error)
        })
        const db = await read(indexedDB.open(name))
        try {
            const rows = await read(db.transaction('reviews').objectStore('reviews').getAll())
            return rows.filter(row => row.mode === mode).map(row => row.ms)
        } finally { db.close() }
    }""", mode)

async def exercise(page, name):
    await page.locator('.tabbar .fab').click()
    await expect(page.locator('.jg-mode')).to_have_count(7)
    exam = name not in MODES[:6]
    mode = 'simulado' if exam else name
    await page.locator(f'.jg-mode[data-mode="{mode}"]').click()
    if name == 'provar':
        await page.get_by_role('button', name='Digitação', exact=True).click()
    if exam:
        if name.startswith('edital'):
            await page.locator('.jg-area', has_text=name[-4:].upper()).click()
            await page.get_by_role('button', name='Blocos do edital').click()
        else:
            await page.get_by_role('group', name='Estilo').locator('button').nth(MODES.index(name) - 6).click()
    await page.locator('.jg-footer button').click()
    if exam:
        await page.locator('.exam-layout .opt').first.click()
        await expect(page.locator('.exam-layout .opt.selected')).to_have_count(1)
        await page.get_by_role('button', name='Próxima', exact=True).click()
        await page.get_by_role('button', name='Anterior', exact=True).click()
        await expect(page.locator('.exam-layout .opt.selected')).to_have_count(1)
        await page.locator('.exam-layout .opt.selected').click()
        await expect(page.locator('.exam-layout .opt.selected')).to_have_count(0)
        await page.locator('.exam-layout .opt').nth(1).click()
        await expect(page.locator('.exam-layout .opt').nth(1)).to_have_attribute('aria-pressed', 'true')
        await page.get_by_role('button', name='Próxima', exact=True).click()
        await page.get_by_role('button', name='Questão 2 de').click()
        await page.get_by_role('button', name='Finalizar simulado').click()
        await page.get_by_role('button', name='Ver resultado').click()
        await page.get_by_role('button', name='Novo simulado').wait_for()
        durations = await review_times(page, 'simulado')
        assert len(durations) == 1 and 0 < durations[0] < 30000, durations
        if name.startswith('edital'):
            await page.locator('.edital-note button').first.click()
        else:
            await page.get_by_role('button', name='Resolver', exact=False).first.click()
        retry = page.locator('.ex-wrap .question-content')
        await retry.locator('.opt').first.click()
        await expect(retry.locator('.answer-feedback')).to_be_visible()
        return
    await page.locator('.question-content').wait_for()
    if name == 'provar':
        await visibility(page, True)
        await page.evaluate('''() => { const real = Date.now; Date.now = () => real() + 60000 }''')
        await visibility(page, False)
    if name == 'memorizar-guiada':
        timer = page.locator('.memory-clock-face')
        await timer.wait_for()
        await visibility(page, True)
        before = await timer.get_attribute('aria-label')
        await page.wait_for_timeout(1300)
        assert await timer.get_attribute('aria-label') == before
        await visibility(page, False)
        await expect(timer).not_to_have_attribute('aria-label', before)
        await page.get_by_role('button', name='Já memorizei').click()
    if name == 'relampago':
        clock = page.locator('.blitz-clock b')
        await clock.wait_for()
        await expect(clock).not_to_have_text('10')
        old_clock = await clock.element_handle()
        before = int(await clock.inner_text())
        await page.locator('.question-toolbar button').first.click()
        await page.locator('.home-next-action').click()
        # A animação de saída pode coexistir por alguns quadros com o novo relógio.
        await old_clock.wait_for_element_state('hidden', timeout=5000)
        await clock.wait_for()
        assert 0 < int(await clock.inner_text()) <= before
    for _ in range(10):
        action = page.locator('.answer-feedback, .memory-choices .chip, .question-content .opt:enabled, '
                              '.question-content form input, .question-content form textarea, '
                              '.answer-dock .btn-primary').first
        await action.wait_for()
        if await page.locator('.answer-feedback').count():
            break
        if await action.evaluate("el => el.matches('input, textarea')"):
            await action.fill('teste')
            await page.get_by_role('button', name='Verificar').click()
        else:
            await action.click()
        await page.wait_for_timeout(250)
    await expect(page.locator('.answer-feedback')).to_be_visible()
    if name == 'provar':
        times = await review_times(page, 'provar')
        assert len(times) == 1 and 0 <= times[0] < 30000, times
    await page.locator('.answer-dock .btn-primary').click()
    await expect(page.locator('.answer-feedback')).to_have_count(0)


async def main():
    async with async_playwright() as engine:
        browser, first, errors = await setup(engine)
        initial = await first.context.storage_state(indexed_db=True)
        await first.context.close()
        failures = []
        for name in sys.argv[1:] or MODES:
            context = await browser.new_context(storage_state=initial, viewport={'width': 390, 'height': 780},
                                                reduced_motion='reduce', service_workers='block')
            page = await context.new_page()
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.set_default_timeout(25000)
            try:
                await page.goto('http://localhost:4173/')
                await exercise(page, name)
                assert not errors, errors
                print('OK', name, flush=True)
            except Exception as error:
                failures.append(name)
                print('FALHA', name, str(error)[:450], (await page.inner_text('body'))[-500:], flush=True)
            finally:
                errors.clear()
                await context.close()
        await browser.close()
        if failures:
            raise RuntimeError(failures)


if __name__ == '__main__':
    asyncio.run(main())
