"""Joga cada modalidade em um perfil sem sessão anterior. Falha se não houver correção."""
import asyncio
import sys
from playwright.async_api import async_playwright, expect
from shoot import setup

MODES = ('aprender', 'memorizar', 'memorizar-guiada', 'casos', 'provar', 'relampago',
         'leiseca', 'cebraspe', 'fgv', 'edital-tjsp', 'edital-tjms')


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
        await page.get_by_role('button', name='Questão 2 de').click()
        await page.get_by_role('button', name='Finalizar simulado').click()
        await page.get_by_role('button', name='Ver resultado').click()
        await page.get_by_role('button', name='Novo simulado').wait_for()
        return
    await page.locator('.question-content').wait_for()
    if name == 'memorizar-guiada':
        await page.get_by_role('button', name='Já memorizei').click()
    if name == 'relampago':
        await expect(page.locator('.blitz-clock')).to_be_visible()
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
