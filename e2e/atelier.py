"""Sala, catálogo, mapa, leitura, movimento reduzido e exportação no Chromium."""
import asyncio
import re
from playwright.async_api import async_playwright, expect
from shoot import setup


async def main():
    async with async_playwright() as p:
        browser, page, errors = await setup(p)
        page.set_default_timeout(14000)

        async def home():
            await page.locator('.tabbar [data-tour=tab-home]').click()
            await page.locator('.room-link').wait_for()

        await page.locator('.home-next .desk-capi').click()
        await expect(page.locator('.home-next .desk-capi')).to_have_attribute('data-action', 'write')
        await page.locator('.room-link').click()
        await page.get_by_text('Luz à direita', exact=True).click()
        await page.get_by_text('Café', exact=True).click()
        await page.locator('.room-lamp').click()
        await home()
        await page.locator('.room-link').click()
        await expect(page.locator('.room')).to_have_attribute('data-light', 'false')
        await expect(page.locator('.room')).to_have_attribute('data-left', 'false')
        await expect(page.locator('.room .desk-capi')).to_have_attribute('data-action', 'coffee')
        await page.locator('.room-timer').click()
        await page.locator('.pomo-plan').first.click()
        await expect(page.locator('.room')).to_have_attribute('data-focus', 'focus')
        island = page.locator('.pomo-island')
        await island.click()
        await page.get_by_role('button', name='Pausar', exact=True).click()
        await expect(island).to_have_attribute('aria-label', re.compile(r'faltam (49:[0-5][0-9]|50:00)$'))
        await page.keyboard.press('Escape')
        await expect(page.locator('.room-timer')).to_have_text(re.compile(r'Pausado · (49:[0-5][0-9]|50:00)'))
        await island.click()
        await page.get_by_role('button', name='Retomar', exact=True).click()
        await expect(page.locator('.room-timer')).to_contain_text('Foco')
        await page.locator('.room-timer').click()
        await page.get_by_text('Encerrar o Pomodoro atual', exact=True).click()
        print('OK sala, personalização, Pomodoro')
        await home()
        await page.get_by_text('Ver meu progresso', exact=True).click()
        await page.locator('.trail-node').first.wait_for()
        w = await page.locator('.trail-canvas').evaluate('el => el.clientWidth')
        await page.get_by_label('Aumentar zoom').click()
        assert await page.locator('.trail-canvas').evaluate('el => el.clientWidth') > w
        await page.get_by_text('Ir à Capi', exact=True).click()
        await page.locator('.trail-node').first.click()
        await page.locator('dialog[open]').first.wait_for()
        print('OK jornada de artigos')
        await page.goto('http://localhost:4173/', wait_until='networkidle')
        await page.locator('.tabbar [data-tour=tab-direito]').click()
        for view in ('Grade', 'Estante', 'Lista'):
            await page.get_by_text(view, exact=True).first.click()
            await expect(page.locator('.law-library')).to_have_attribute('data-view', view.lower())
        await page.locator('.law-library .course').first.click()
        await page.locator('.branch-heading').first.click()
        await page.locator('[data-route=law] .list-item[aria-expanded=false]').first.click()
        await page.locator('[data-route=law] .turn-page').first.click()
        await page.locator('article.editorial').wait_for()
        print('OK biblioteca e leitura')
        await home()
        await page.get_by_label('Abrir seu perfil').click()
        await page.get_by_label('Efeitos sonoros').check()
        # Simula as duas respostas de permissão, em um navegador de teste sem sensor físico.
        await page.evaluate("""() => {
            window.DeviceOrientationEvent = class extends Event {
                static async requestPermission() { return 'denied' }
                constructor(name, options) { super(name); Object.assign(this, options) }
            };
        }""")
        tilt = page.get_by_label('Reflexos ao inclinar o aparelho')
        await tilt.click()
        await expect(page.get_by_text('O sensor de inclinação está indisponível ou sem permissão.')).to_be_visible()
        await expect(tilt).not_to_be_checked()
        await page.evaluate("() => { DeviceOrientationEvent.requestPermission = async () => 'granted' }")
        await tilt.click()
        await expect(tilt).to_be_checked()
        await home()
        await page.evaluate("window.dispatchEvent(new DeviceOrientationEvent('deviceorientation',{beta:12,gamma:15}))")
        assert await page.evaluate("document.documentElement.style.getPropertyValue('--glide')")
        await page.emulate_media(reduced_motion='reduce')
        await expect(page.locator('.home-next .desk-capi .mode-art')).to_have_css('animation-name', 'none')
        print('OK som, orientação simulada e movimento reduzido')
        await page.locator('.tabbar .fab').click()
        await page.locator('.jg-mode[data-mode="memorizar-guiada"]').click()
        await page.locator('.jg-footer button').click()
        await page.get_by_role('button', name='Já memorizei').click()
        for _ in range(3):
            await page.locator('.memory-choices .chip').first.click()
            await page.wait_for_timeout(400)
            if await page.locator('.answer-feedback').count():
                break
        await page.locator('.answer-feedback').wait_for()
        await page.locator('.exit-link').click()
        async with page.expect_download() as download:
            await page.get_by_text('Compartilhar resultado', exact=True).click()
        path = await (await download.value).path()
        assert path.read_bytes()[:8] == bytes.fromhex('89504e470d0a1a0a')
        print('OK cartão PNG')
        assert not errors, errors
        await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
