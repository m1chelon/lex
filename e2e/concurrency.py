"""Duas abas do mesmo perfil. Uma confirmação antiga não pode apagar o treino atual."""
import asyncio
from playwright.async_api import async_playwright, expect
from shoot import setup


async def start(page, mode):
    await page.locator('.tabbar .fab').click()
    if mode == 'casos':
        await expect(page.locator('.jg-footer button')).to_have_text('Continuar estudo')
        await page.locator('.jg-adjust').click()
    await page.locator(f'.jg-mode[data-mode="{mode}"]').click()
    await page.locator('.jg-footer button').click()


async def main():
    async with async_playwright() as engine:
        browser, first, errors = await setup(engine)
        try:
            second = await first.context.new_page()
            second.on('pageerror',lambda error: errors.append(str(error)))
            await second.goto('http://localhost:4173/',wait_until='networkidle')
            for page in (first,second):
                page.set_default_timeout(15000)
                await page.emulate_media(reduced_motion='reduce')
            await first.locator('.room-link').click()
            await first.locator('.room-timer').click()
            await first.locator('.pomo-plan').last.click()
            await second.locator('.pomo-island').click()
            await second.get_by_role('button', name='Pausar', exact=True).click()
            await expect(first.locator('.room-timer')).to_contain_text('Pausado')
            await second.get_by_role('button', name='Encerrar', exact=True).click()
            await expect(first.locator('.pomo-island')).to_have_count(0)
            await expect(first.locator('.room-timer')).to_have_text('Iniciar Pomodoro')
            print('OK início, pausa e encerramento do Pomodoro em abas diferentes')
            await first.locator('.tabbar [data-tour=tab-home]').click()
            await start(first,'memorizar')
            await first.locator('.memory-choices').wait_for()
            await start(second,'casos')
            await second.get_by_role('heading',name='Você tem uma sessão em andamento').wait_for()
            await first.locator('.memory-choices button').first.click()
            await first.locator('.mblank[data-filled], .answer-feedback').first.wait_for()
            await first.locator('.question-toolbar button').first.click()
            await first.locator('.home-next-action').wait_for()
            await second.locator('.screen[data-route=session] .btn-primary').first.click()
            await expect(second.get_by_text('O treino foi atualizado em outra aba.',exact=False)).to_be_visible()
            await first.locator('.home-next-action').click()
            await first.locator('.memory-choices').wait_for()
            assert not errors,errors
            print('OK confirmação antiga bloqueada e treino retomado na primeira aba')
        finally:
            await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
