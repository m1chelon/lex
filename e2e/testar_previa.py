"""Testa a prévia de arquivo local em Chromium sem servidor e sem conta."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as runtime:
    browser = runtime.chromium.launch()
    page = browser.new_page(reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    try:
        page.goto(Path('previa/LEX.html').resolve().as_uri())
        page.get_by_label('Nome ou apelido').fill('Estudante', timeout=12000)
        page.get_by_role('button', name='Criar perfil e jogar').click()
        page.get_by_role('button', name='Guia rápido').click(timeout=15000)
        page.locator('.lex-guide video').evaluate("v => v.play()")
        page.keyboard.press('Escape')
        page.locator('.home-next-action').click(timeout=15000)
        expect(page.locator('.question-body')).to_be_visible(timeout=15000)
        page.locator(".memory-choices button").first.wait_for()
        for _ in range(page.locator(".mblank").count()):
            page.locator(".memory-choices button").first.click(timeout=7000)
        expect(page.locator('.verdict')).to_be_visible()
        page.get_by_role('button', name='Encerrar e ver resumo').click()
        expect(page.locator('.score-card')).to_be_visible()
        expect(page.locator('.lex-totals')).to_be_visible()
        assert not errors, errors
    finally:
        print('Erros na prévia local:', [e[:200] for e in errors])
        browser.close()
