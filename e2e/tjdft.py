"""Smoke test the private TJDFT package (path supplied by the owner, never committed)."""
import asyncio
import sys, os
from pathlib import Path
from playwright.async_api import async_playwright, expect
from shoot import setup

async def main():
    package=Path(sys.argv[1]).resolve()
    async with async_playwright() as engine:
        browser,page,errors=await setup(engine)
        page.set_default_timeout(25000)
        async def check_layout(stage):
            for w,h in [(360,800),(768,1024),(1280,800)]:
                await page.set_viewport_size({'width':w,'height':h})
                await page.wait_for_timeout(430)
                overflow=await page.evaluate('() => document.documentElement.scrollWidth - innerWidth')
                assert overflow <= 1,(stage,w,overflow)
                if os.environ.get('LEX_SCREENSHOTS'):
                    await page.screenshot(path=os.path.join(os.environ['LEX_SCREENSHOTS'],f'{stage}-{w}.png'))
            await page.set_viewport_size({'width':390,'height':780})
        await page.locator('[data-tour=tab-cursos]').click()
        await page.get_by_label('Buscar concurso ou cargo').fill('TJDFT')
        await expect(page.locator('.course[data-kind="tjdft"]')).to_have_count(1)
        await page.locator('.course[data-kind="tjdft"]').click()
        await expect(page.get_by_text('Edital oficial',exact=False)).to_be_visible()
        await expect(page.locator('#contest-coverage')).to_be_visible()
        await expect(page.get_by_text('normas indisponíveis no aparelho',exact=False)).to_have_count(0)
        for topic in ['Regimento Interno','Provimento Geral da Corregedoria','Lei de Organização Judiciária','Provimento Judicial — PJe']:
            await expect(page.get_by_role('button',name='Treinar '+topic,exact=True)).to_be_enabled()
        await check_layout('edital')
        await page.locator('.tj-path').last.click()
        await page.locator('.tjms-content input[type=file]').set_input_files(str(package))
        await expect(page.locator('.tj-library-head')).to_contain_text('151 aulas',timeout=180000)
        await check_layout('materias')
        await page.locator('.tj-subject',has_text='Direito Constitucional').click()
        titles=page.locator('.tj-open-lesson strong')
        await expect(titles.first).to_contain_text('Princípios Fundamentais')
        await expect(titles.last).to_contain_text('Controle de Constitucionalidade')
        await page.locator('.tj-back').click()
        await page.get_by_label('Buscar aulas').fill('Crimes contra a Administração Pública')
        await expect(titles).to_have_count(7)
        assert [t.split()[-1] for t in await titles.all_inner_texts()]==['I','II','III','IV','V','VI','VII']
        await page.get_by_label('Buscar aulas').fill('')
        await page.locator('.tj-subject',has_text='Legislação do TJDFT').click()
        await page.locator('.tj-open-lesson',has_text='PGO – Parte I').first.click()
        await page.locator('.tj-reader canvas').first.wait_for(timeout=120000)
        await check_layout('leitura')
        await page.get_by_role('button',name='Questões',exact=True).click()
        await page.locator('.tj-session .opt').first.wait_for()
        await check_layout('questao')
        await page.locator('.tj-session .opt').first.click()
        await expect(page.locator('.tj-session .answer-feedback')).to_be_visible()
        await check_layout('resposta')
        await page.get_by_role('button',name='Pausar e voltar à leitura').first.click()
        await page.set_viewport_size({'width':768,'height':1024})
        await page.locator('.tj-reader canvas').first.wait_for()
        await page.set_viewport_size({'width':1280,'height':800})
        await page.locator('.tj-reader canvas').first.wait_for()
        assert not errors,errors
        print('TJDFT: 151 aulas instaladas, PDF renderizado, questão respondida, celular/tablet/desktop OK',flush=True)
        await browser.close()

if __name__=='__main__': asyncio.run(main())
