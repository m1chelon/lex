"""Run on the public preview. Rotate and resize while answering, including offline startup."""
import asyncio
from playwright.async_api import async_playwright, expect
from shoot import setup

SIZES = [(320, 568), (390, 844), (568, 320), (844, 390), (768, 1024),
         (1024, 768), (1280, 600), (1440, 900)]


async def resize(page, width, height, selector):
    await page.set_viewport_size(dict(width=width, height=height))
    await page.wait_for_timeout(100)
    box = await page.locator(selector).evaluate("""el => {
      const r = el.getBoundingClientRect()
      return [r.left, r.right, r.top, r.bottom, r.width, r.height, el.scrollWidth - el.clientWidth]
    }""")
    left, right, top, bottom, w, h, overflow = box
    assert min(left, top) >= -2 and right <= width + 2 and bottom <= height + 2, (width, selector, box)
    assert overflow <= 2, (width, selector, box)
    if selector == '.question-body':
        assert h >= height * .32 and w >= 240, (width, box)
        if width == 568:
            assert h >= 275, box


async def rotation(page):
    await page.locator('.tabbar .fab').tap()
    await page.locator('.jg-mode[data-mode="memorizar-guiada"]').tap()
    for w, h in SIZES:
        await resize(page, w, h, '.jg-scroll')
    await page.locator('.jg-footer button').tap()
    preview = page.get_by_role('button', name='Já memorizei')
    await preview.wait_for()
    await page.keyboard.press('1')
    await expect(preview).to_be_visible()
    await preview.tap()
    await page.locator('.memory-choices .chip').first.wait_for()
    await page.get_by_role('button', name='Opções de leitura').tap()
    await page.keyboard.press('1')
    await expect(page.locator('.mblank[data-filled]')).to_have_count(0)
    await page.keyboard.press('Escape')
    await page.locator('dialog[open]').wait_for(state='hidden')
    await resize(page, 568, 320, '.question-body')
    for i in range(4):
        if await page.locator('.answer-feedback').count():
            break
        if i == 0:
            await page.keyboard.press('1')
        else:
            await page.locator('.memory-choices .chip').first.tap()
        await page.wait_for_timeout(230)
    verdict = page.locator('.answer-feedback .verdict')
    await expect(verdict).to_be_in_viewport()
    pause = page.get_by_role('button', name='Pausar avanço')
    if await pause.count():
        await pause.tap()
    answered = await page.locator('.mblank').all_inner_texts()
    for w, h in SIZES:
        await resize(page, w, h, '.question-body')
        assert await page.locator('.mblank').all_inner_texts() == answered
        await expect(page.locator('.answer-dock .btn-primary')).to_be_in_viewport()
    await page.locator('.answer-dock .btn-primary').tap()
    await expect(verdict).to_have_count(0)


async def desktop(page):
    await page.locator('.tabbar .fab').click()
    await page.locator('.jg-mode[data-mode=simulado]').click()
    await page.locator('.jg-footer button').click()
    await page.locator('.exam-layout .opt').first.wait_for()
    await page.keyboard.press('1')
    await expect(page.locator('.exam-layout .opt').first).to_have_attribute('aria-pressed', 'true')
    await page.keyboard.press('ArrowRight')
    await expect(page.get_by_role('button', name='Questão 2 de')).to_be_visible()
    await page.keyboard.press('ArrowLeft')
    await expect(page.locator('.exam-layout .opt').first).to_have_attribute('aria-pressed', 'true')
    await page.keyboard.press('Escape')
    await page.locator('dialog[open]').wait_for()
    await page.keyboard.press('2')
    await expect(page.locator('.exam-layout .opt').first).to_have_attribute('aria-pressed', 'true')


async def typing(page):
    await page.locator('.tabbar .fab').tap()
    await page.locator('.jg-mode[data-mode=provar]').tap()
    await page.get_by_role('button', name='Digitação', exact=True).tap()
    await page.locator('.jg-footer button').tap()
    answer = page.get_by_role('textbox', name='Resposta')
    await answer.tap()
    # Emulate a keyboard which overlays the page without resizing the layout viewport.
    await page.evaluate("""() => {
      Object.defineProperty(visualViewport, 'height', { configurable: true, value: 340 })
      visualViewport.dispatchEvent(new Event('resize'))
    }""")
    await expect(page.locator('html')).to_have_attribute('data-keyboard', 'open')
    await answer.press_sequentially('abc12')
    await expect(answer).to_have_value('abc12')
    bounds = await answer.bounding_box()
    assert bounds['y'] >= 0 and bounds['y'] + bounds['height'] <= 341, bounds
    await answer.press('Enter')
    await expect(page.locator('.answer-feedback')).to_be_visible()
    await expect(page.locator('html')).not_to_have_attribute('data-keyboard', 'open')


async def read_article(page):
    await page.locator('.tabbar [data-tour=tab-direito]').click()
    await page.locator('.law-library .course').first.click()
    await page.locator('.branch-heading').first.click()
    await page.locator('[data-route=law] .list-item[aria-expanded=false]').first.click()
    await page.locator('[data-route=law] .turn-page').first.click()
    article = page.locator('article.editorial').first
    await article.wait_for()
    return (await article.inner_text()).strip()[:90]


async def offline(page):
    await asyncio.wait_for(page.evaluate('navigator.serviceWorker.ready.then(() => true)'), 25)
    await page.reload(wait_until='networkidle')
    await page.locator('.tabbar .fab').wait_for()
    assert await page.evaluate('!!navigator.serviceWorker.controller')
    before = await read_article(page)
    assert before
    await page.context.set_offline(True)
    await page.reload(wait_until='domcontentloaded')
    assert await read_article(page) == before
    await page.reload(wait_until='domcontentloaded')
    await page.get_by_role('button', name='Abrir seu perfil').click()
    await expect(page.locator('.account-card')).to_contain_text('offline')
    await expect(page.locator('.btn-google')).to_be_disabled()
    await page.context.set_offline(False)
    await expect(page.locator('.btn-google')).to_be_enabled()


async def home_title(page):
    plan = dict(scope=dict(kind='curso', area='tjsp', topico='4. Direito Constitucional'),
                mode='memorizar-guiada', minutes=15)
    await page.evaluate("""p => {
      const profile = localStorage.getItem('lex.active-profile')
      const key = profile && profile !== 'principal' ? 'lex.player.' + profile + '.lex.plan' : 'lex.plan'
      localStorage.setItem(key, JSON.stringify(p))
    }""", plan)
    await page.reload(wait_until='networkidle')
    heading = page.locator('#home-study-title')
    await expect(heading).to_have_text('Direito Constitucional')
    await page.evaluate('document.fonts.ready')
    for width in (320, 360, 390, 568, 740, 760, 768, 844, 900, 1024, 1040, 1280, 1440):
        await page.set_viewport_size(dict(width=width, height=840))
        # Element height alone misses isolated letters. Measure the actual line boxes.
        split = await heading.evaluate(r"""h => {
          const capi = h.closest('.home-next-main').querySelector('.desk-capi')
          const range = document.createRange()
          const original = h.textContent
          const failures = []
          for (const title of [original, 'Direito Administrativo', 'Direito Processual Civil',
                                'Responsabilidade Civil', 'Direito Previdenciário', 'Constitucionalidade']) {
            h.textContent = title
            const edge = capi.getBoundingClientRect().left
            for (const match of title.matchAll(/\S+/g)) {
              range.setStart(h.firstChild, match.index)
              range.setEnd(h.firstChild, match.index + match[0].length)
              if (range.getClientRects().length !== 1 || range.getBoundingClientRect().right > edge)
                failures.push(match[0])
            }
          }
          h.textContent = original
          return failures
        }""")
        assert not split, (width, split)


async def main():
    async with async_playwright() as p:
        browser, first, errors = await setup(p)
        initial = await first.context.storage_state(indexed_db=True)
        first.set_default_timeout(12000)
        for case in [rotation, desktop, typing]:
            touch = case != desktop
            ctx = await browser.new_context(storage_state=initial, reduced_motion='reduce',
                viewport=dict(width=390 if touch else 1366, height=768), is_mobile=touch,
                has_touch=touch, service_workers='block')
            page = await ctx.new_page()
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.set_default_timeout(12000)
            await page.goto('http://localhost:4173/')
            await page.locator('.tabbar .fab').wait_for()
            for w, h in SIZES:
                await resize(page, w, h, '.tabbar')
                await resize(page, w, h, '.screen[data-section=home]')
            if case == typing:
                await page.set_viewport_size(dict(width=390, height=768))
            await case(page)
            assert not errors, errors
            print('OK', case.__name__, flush=True)
            await ctx.close()
        await offline(first)
        print('OK offline', flush=True)
        await home_title(first)
        print('OK títulos de treino', flush=True)
        await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
