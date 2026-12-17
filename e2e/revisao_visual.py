"""Exercita a build de revisão em perfis locais descartáveis, sem tocar no site público."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

out = Path('telas')
out.mkdir(exist_ok=True)
issues = []


def capture(page, name):
    page.screenshot(path=out / f'{page.viewport_size["width"]}-{name}.png',
                    animations='disabled')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
    for selector in ['.home-next', '.home-header', '.home-guide', '.tabbar', '.jg-settings', '.profile-form']:
        for item in page.locator(selector + ':visible').all():
            geometry = item.evaluate("""e => [e.scrollWidth, e.clientWidth, ...[...e.querySelectorAll('button,input,select')].filter(
              b => b.getBoundingClientRect().right > e.getBoundingClientRect().right + 2).map(b=>b.className)]""")
            if geometry[0] > geometry[1] + 2:
                issues.append((page.viewport_size['width'], name, selector, geometry))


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
    page.get_by_role('button', name='Guia rápido').click()
    expect(page.get_by_role('dialog', name='Guia rápido')).to_be_visible()
    expect(page.locator('.lex-guide video')).to_have_attribute('preload', 'none')
    capture(page, 'guia')
    player = page.locator('.lex-guide video')
    player.evaluate("v => v.play()")
    page.wait_for_function("document.querySelector('.lex-guide video').currentTime > 0", timeout=8000)
    player.evaluate("v => v.pause()")
    page.keyboard.press('Escape')
    expect(page.get_by_role('dialog', name='Guia rápido')).not_to_be_visible()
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
    page.get_by_role('button', name='Pausar e voltar').click()
    expect(start).to_have_text('Continuar estudo')
    start.click()
    expect(page.locator('.question-body')).to_be_visible()
    page.get_by_role('button', name='Encerrar e ver resumo').click()
    expect(page.locator('.result-stage')).to_be_visible()
    expect(page.locator('.lex-totals')).to_have_count(0)
    capture(page, 'resumo-sem-respostas')
    assert not errors, errors
    page.close()


with sync_playwright() as runtime:
    browser = runtime.chromium.launch()
    for dims in [(390, 844), (1366, 900), (768, 1024), (320, 640)]:
        try:
            review(browser, *dims)
        except Exception as error:
            issues.append((dims, str(error)[:500]))
    browser.close()
    assert not issues, issues
