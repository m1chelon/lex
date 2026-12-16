"""Transições na barra inferior, no menu lateral e nos grupos de opções."""
import asyncio
from playwright.async_api import async_playwright, expect
from shoot import setup

# Cada nova intenção deve entrar no quadro seguinte, mesmo durante uma saída.
BURST = """async tabs => {
    const results = [];
    for (const target of tabs) {
        document.querySelector('[data-tour="tab-' + target + '"]').click();
        await new Promise(requestAnimationFrame);
        const screens = [...document.querySelectorAll('main[data-section]')];
        const live = screens.filter(s => !s.inert && !s.hasAttribute('aria-hidden'));
        const departing = screens.filter(s => !live.includes(s));
        const blocked = departing.every(s => s.inert && s.ariaHidden === 'true' && getComputedStyle(s).pointerEvents === 'none');
        if (live.length !== 1 || live[0].dataset.section !== target || !blocked || screens.length > 2)
            throw new Error('Telas concorrentes ao abrir ' + target);
        results.push([screens.length, document.querySelector('.tab-pill').getAnimations().length]);
    }
    return results;
}"""


async def aligned(page, selector):
    await page.wait_for_function("""selector => {
        const group = document.querySelector(selector);
        const active = group?.querySelector('button:is([aria-current=page],[aria-pressed=true])');
        const pill = group?.querySelector('.selection-pill');
        if (!active || !pill || !pill.offsetWidth || pill.getAnimations().length) return false;
        const a = active.getBoundingClientRect(), p = pill.getBoundingClientRect();
        return ['x','y','width','height'].every(k => Math.abs(a[k] - p[k]) < 1.1);
    }""", arg=selector, timeout=5000)


async def check(page, quiet=False):
    sequence = ['direito', 'calendar', 'cursos', 'formacao', 'calendar', 'home', 'calendar']
    states = await page.evaluate(BURST, sequence)
    if quiet:
        assert all(s == [1, 0] for s in states), states
    else:
        assert any(pill for _, pill in states), states
    await expect(page.locator('main[data-section]')).to_have_count(1)
    await expect(page.locator('.tabbar [aria-current=page]')).to_have_count(1)
    await aligned(page, '.tabbar')
    await page.wait_for_function("""() => getComputedStyle(document.querySelector('main')).opacity === '1'
        && !document.querySelector('main').getAnimations().length""", timeout=5000)
    tabs = page.locator('.cal-tabs')
    start = (await tabs.bounding_box())['y']
    for i in (1, 2, 3, 0):
        await tabs.locator('button').nth(i).click()
        await aligned(page, '.cal-tabs')
        assert abs(start - (await tabs.bounding_box())['y']) < 2
    await page.locator('[data-tour=tab-direito]').click()
    group = page.get_by_role('group', name='Visualização da biblioteca')
    for name in ('Grade', 'Lista', 'Estante'):
        await group.get_by_role('button', name=name, exact=True).click()
        await aligned(page, 'main[data-section=direito] .segmented')


async def main():
    async with async_playwright() as engine:
        browser, page, errors = await setup(engine)
        try:
            await page.emulate_media(reduced_motion='no-preference')
            for w, h in [(320, 568), (390, 844), (844, 390), (768, 1024), (1024, 768), (1440, 900)]:
                await page.set_viewport_size(dict(width=w, height=h))
                await aligned(page, '.tabbar')
                await check(page)
                print('OK', w, h)
            # O catálogo fica montado sob o detalhe, sem perder a busca ao voltar.
            field = page.get_by_label('Buscar na legislação', exact=True)
            await field.fill('Constituição')
            await page.locator('main[data-section=direito] .course').first.click()
            await page.locator('main[data-route=ramo]:not([aria-hidden])').wait_for()
            await page.get_by_role('button', name='Voltar', exact=True).first.click()
            await expect(field).to_be_visible()
            await expect(field).to_have_value('Constituição')
            await aligned(page, '.tabbar')
            await page.emulate_media(reduced_motion='reduce')
            await check(page, quiet=True)
            print('OK retorno ao catálogo e movimento reduzido')
            await page.emulate_media(reduced_motion='no-preference')
            await page.locator('.tab.nav-profile').click()
            await page.get_by_label('Modo de desempenho', exact=False).check()
            await check(page, quiet=True)
            assert not errors, errors
            print('OK modo de desempenho')
        finally:
            await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
