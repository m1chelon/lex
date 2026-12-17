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
        page.locator('.home-next-action').click(timeout=15000)
        expect(page.locator('.question-body')).to_be_visible(timeout=15000)
        assert not errors, errors
    finally:
        print('Erros na prévia local:', [e[:200] for e in errors])
        browser.close()
