"""Test device handoff, controls, feedback and results without using a real account."""
import asyncio
import json
from playwright.async_api import async_playwright, expect
from shoot import setup


async def profile(page):
    await page.get_by_label('Abrir seu perfil').click()
    await page.get_by_text('Continuar em outro aparelho', exact=True).wait_for()


async def check(page):
    await profile(page)
    await page.get_by_label('Efeitos sonoros').check()
    await page.get_by_text('Volume por efeito').click()
    await expect(page.locator('.sound-mixer input')).to_have_count(6)
    await page.locator('.sound-mixer input').first.fill('0')
    await page.get_by_text('Atalhos de teclado').click()
    pause = page.get_by_label('Pausar ou sair')
    await pause.press('p')
    await expect(pause).to_have_value('P')
    await page.get_by_role('button', name='Esquerda', exact=True).click()
    await expect(page.locator('html')).to_have_attribute('data-hand', 'left')
    plan = dict(scope=dict(kind='curso', area='tjsp', topico='4. Direito Constitucional'),
                mode='memorizar-guiada', minutes=15, order='linear')
    await page.evaluate("""p => localStorage.setItem('lex.player.' + localStorage['lex.active-profile'] + '.lex.plan',JSON.stringify(p))""", plan)
    await page.reload(wait_until='networkidle')
    await page.locator('.home-next-action').click()
    for _ in range(15):
        await page.get_by_text('Já memorizei', exact=True).click()
        chips = page.locator('.memory-choices .chip')
        await chips.first.wait_for()
        if await page.locator('.mblank').count() > 1:
            break
        await chips.first.click()
        await page.locator('.answer-feedback').wait_for()
        await page.locator('.answer-dock .btn-primary').click()
    assert await page.locator('.mblank').count() > 1
    await chips.first.click()
    await expect(page.locator('.mblank[data-filled]')).to_have_count(1)
    text = await page.locator('.mblank[data-filled]').inner_text()
    await page.keyboard.press('p')
    await profile(page)
    await page.get_by_text('Continuar em outro aparelho', exact=True).click()
    async with page.expect_download() as saved:
        await page.get_by_text('Baixar treino', exact=True).click()
    path = await (await saved.value).path()
    data = json.loads(path.read_bytes())['session']
    assert data['draft'] and data['pausedAt'] >= data['startedAt']
    return path, text, data


async def main():
    async with async_playwright() as p:
        browser, page, errors = await setup(p)
        page.set_default_timeout(13000)
        initial = await page.context.storage_state(indexed_db=True)
        await page.set_viewport_size(dict(width=1366,height=768))
        path, text, data = await check(page)
        print('OK teclado, volume, mão preferida, exportação de questão parcial')
        context = await browser.new_context(viewport=dict(width=390,height=820), has_touch=True,
            is_mobile=True, storage_state=initial, reduced_motion='reduce', service_workers='block')
        target = await context.new_page()
        target.set_default_timeout(13000)
        target.on('pageerror', lambda e: errors.append(str(e)))
        await target.goto('http://localhost:4173/')
        await profile(target)
        await target.get_by_text('Continuar em outro aparelho', exact=True).tap()
        await target.locator('.transfer-panel input[type=file]').set_input_files(
            dict(name='lex-treino.json', mimeType='application/json', buffer=path.read_bytes()))
        await target.get_by_text('Retomar neste aparelho').tap()
        await expect(target.locator('.mblank[data-filled]')).to_have_text(text)
        await expect(target.get_by_text('Já memorizei')).to_have_count(0)
        left = await target.locator('.question-toolbar .timer').inner_text()
        minutes, seconds = map(int,left.split(':'))
        assert abs(minutes*60+seconds - (900-(data['pausedAt']-data['startedAt'])/1000)) < 5
        print('OK retomada no celular na mesma lacuna e com tempo preservado')
        item = data['items'][data['index']]
        for blank in item['blanks'][1:]:
            wrong = next(t for t in blank['options'] if t != blank['answer'])
            await target.locator('.memory-choices').get_by_role('button', name=wrong,exact=True).tap()
        await expect(target.locator('.blank-compare').first).to_be_visible()
        await expect(target.locator('.blank-compare del').first).to_be_visible()
        await target.set_viewport_size(dict(width=1024,height=768))
        await target.get_by_text('Texto legal ao lado',exact=True).click()
        await expect(target.locator('.study-reference-pane[open]')).to_be_visible()
        await target.locator('.exit-link').tap()
        await expect(target.locator('.progress-report')).to_be_visible()
        assert not errors, errors
        print('OK correção, texto lateral e relatório')
        await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
