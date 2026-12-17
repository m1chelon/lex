"""Exercita a build de revisão em perfis locais descartáveis, sem tocar no site público."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

out = Path('telas')
out.mkdir(exist_ok=True)


def capture(page, name):
    page.screenshot(path=out / f'{page.viewport_size["width"]}-{name}.png',
                    animations='disabled')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
    for selector in ['.home-next', '.home-header', '.home-guide', '.tabbar', '.jg-settings', '.profile-form']:
        for item in page.locator(selector + ':visible').all():
            assert item.evaluate('e => e.scrollWidth <= e.clientWidth + 2'), (name, selector)


def review(browser, width, height):
    page = browser.new_page(viewport=dict(width=width, height=height), locale='pt-BR',
                            reduced_motion='reduce', has_touch=width < 900)
    errors = []
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    page.goto('http://localhost:4173/', wait_until='networkidle')
    page.get_by_label('Nome ou apelido').fill('Estudante')
    capture(page, 'perfil')
    page.get_by_role('button', name='Criar perfil e jogar').click()
    start = page.locator('.home-next-action')
    expect(start).to_be_enabled(timeout=20000)
    capture(page, 'inicio')
    for tab in ('calendar', 'direito', 'cursos', 'formacao', 'home'):
        page.locator(f'[data-tour="tab-{tab}"]').click()
        expect(page.locator(f'[data-tour="tab-{tab}"]')).to_have_attribute('aria-current', 'page')
        capture(page, tab)
    page.get_by_role('button', name='Ajustar treino', exact=True).click()
    expect(page.locator('.jg-settings')).to_be_visible()
    capture(page, 'treino')
    page.locator('.jg-header button[aria-label="Fechar"]').click()
    start.click()
    expect(page.locator('.question-body')).to_be_visible(timeout=15000)
    capture(page, 'questao')
    assert not errors, errors
    page.close()


with sync_playwright() as runtime:
    browser = runtime.chromium.launch()
    for dims in [(390, 844), (1366, 900), (768, 1024), (320, 640)]:
        review(browser, *dims)
    browser.close()
