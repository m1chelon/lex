"""Valida a busca, as capas e uma questão por curso em perfis isolados."""
import asyncio
from playwright.async_api import async_playwright, expect
from shoot import setup


async def main():
    async with async_playwright() as engine:
        browser, first, errors = await setup(engine)
        initial = await first.context.storage_state(indexed_db=True)
        await first.locator('.tabbar [data-tour=tab-formacao]').click()
        grid = first.locator('.doctrine-catalog')
        await grid.locator('.course').first.wait_for()
        search = first.get_by_label('Buscar curso ou tema')
        await search.fill('informatica')
        await expect(grid.locator('.course')).to_have_count(1)
        await first.get_by_role('button', name='Limpar busca').click()
        titles = await grid.locator('strong').all_inner_texts()
        assert len(titles) >= 10
        await first.context.close()
        for i, title in enumerate(titles):
            ctx = await browser.new_context(storage_state=initial, service_workers='block',
                                            viewport={'width': 360, 'height': 800}, reduced_motion='reduce')
            page = await ctx.new_page()
            page.on('pageerror', lambda error: errors.append(str(error)))
            await page.goto('http://localhost:4173/')
            await page.locator('.tabbar [data-tour=tab-formacao]').click()
            await page.locator('.doctrine-catalog button.course').nth(i).click()
            await page.locator('.contest-cover-header .catalog-primary').click()
            await page.locator('.question-content .opt').first.wait_for()
            for _ in range(8):
                if await page.locator('.answer-feedback').count():
                    break
                await page.locator('.question-content .opt').first.click()
                await page.wait_for_timeout(350)
            await expect(page.locator('.answer-feedback')).to_be_visible()
            assert not errors, errors
            print('OK', title, flush=True)
            await ctx.close()
        await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
