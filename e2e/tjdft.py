"""Smoke test the private TJDFT package (path supplied by the owner, never committed)."""
import asyncio
import sys
from pathlib import Path
from playwright.async_api import async_playwright, expect
from shoot import setup

async def main():
    package=Path(sys.argv[1]).resolve()
    async with async_playwright() as engine:
        browser,page,errors=await setup(engine)
        page.set_default_timeout(120000)
        await page.locator('[data-tour=tab-cursos]').click()
        await page.get_by_label('Buscar concurso ou cargo').fill('TJDFT')
        await expect(page.locator('.course[data-kind="tjdft"]')).to_have_count(1)
        await page.locator('.course[data-kind="tjdft"]').click()
        await expect(page.get_by_text('Edital oficial',exact=False)).to_be_visible()
        await page.locator('.tj-path').last.click()
        await page.locator('.tjms-content input[type=file]').set_input_files(str(package))
        await expect(page.locator('.tj-library-head')).to_contain_text('151 aulas',timeout=180000)
        await page.locator('.tj-subject',has_text='Legislação do TJDFT').click()
        await page.locator('.tj-open-lesson').first.click()
        await page.locator('.tj-reader canvas').first.wait_for(timeout=120000)
        await page.get_by_role('button',name='Questões',exact=True).click()
        await page.locator('.tj-session .opt').first.click()
        await expect(page.locator('.tj-session .answer-feedback')).to_be_visible()
        await page.get_by_role('button',name='Pausar e voltar à leitura').first.click()
        await page.set_viewport_size({'width':768,'height':1024})
        await page.locator('.tj-reader canvas').first.wait_for()
        await page.set_viewport_size({'width':1280,'height':800})
        await page.locator('.tj-reader canvas').first.wait_for()
        assert not errors,errors
        print('TJDFT: 151 aulas instaladas, PDF renderizado, questão respondida, celular/tablet/desktop OK',flush=True)
        await browser.close()

if __name__=='__main__': asyncio.run(main())
