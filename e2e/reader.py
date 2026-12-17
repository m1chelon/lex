"""Testa os leitores com um pacote artificial e páginas de tamanhos diferentes."""
import asyncio
import gzip
import io
import json
import zipfile

from playwright.async_api import async_playwright, expect
from reportlab.pdfgen.canvas import Canvas
from shoot import setup


def fixture(exam, broken=False):
    document, package = io.BytesIO(), io.BytesIO()
    pdf = Canvas(document)
    for number, size in enumerate([(440, 760), (760, 440), (440, 760)], 1):
        pdf.setPageSize(size)
        pdf.setFont("Helvetica", 19)
        pdf.drawString(24, size[1] - 65, 'Teste de leitura - pagina ' + str(number))
        pdf.showPage()
    pdf.save()
    key = 'a' * 64
    lesson = dict(id=key, title='Leitura de teste', subject='Direito Civil', pdf='aula.pdf', number=1)
    question = dict(n=1, stem='Escolha a segunda alternativa.', choices=['Primeira', 'Segunda'], answer=1, page=2)
    if broken:
        question['answer'] = 2
    with zipfile.ZipFile(package, 'w') as archive:
        archive.writestr('lex-' + exam + '.json', json.dumps(dict(format=1, lessons=[lesson])))
        archive.writestr('aulas/' + key + '.gz', gzip.compress(json.dumps(dict(text='', questions=[question])).encode()))
        archive.writestr('aula.pdf', document.getvalue())
    return dict(name='teste.zip', mimeType='application/zip', buffer=package.getvalue())


async def read(page, exam):
    await page.locator('[data-tour=tab-cursos]').click()
    await page.locator(f'.course[data-kind="{exam}"]').click()
    await page.locator('.tj-path').last.click()
    await page.locator('.tjms-content input[type=file]').set_input_files(fixture(exam))
    await page.locator('.tj-subject').first.wait_for()
    await page.locator('.tjms-content input[type=file]').set_input_files(fixture(exam, broken=True))
    await expect(page.locator('.tjms-content [role=status]')).to_contain_text('gabaritos inválidos')
    await page.locator('.tj-subject').first.click()
    await page.locator('.tj-open-lesson').first.click()
    desk = page.locator('.tj-reader')
    button = lambda label: desk.get_by_role('button', name=label, exact=True)
    await desk.locator('canvas[aria-label="Página 1"]').wait_for()
    await expect(desk.locator('.tj-folio strong')).to_have_text('1')
    if exam == 'tjsp':
        await page.set_viewport_size(dict(width=1912, height=935))
        await button('Ajustes de leitura').click()
        await page.locator('.tj-papers [data-tone=escuro]').click()
        await page.keyboard.press('Escape')
        window = desk.locator('.pdf-window')
        await expect(window).to_have_attribute('data-theme', 'escuro')
        for zoom in [125, 150, 200]:
            await button('Aumentar zoom').click()
            await expect(button('Ajustar à largura')).to_have_text(f'{zoom}%')
            width, overflow = await window.evaluate('e => [e.clientWidth, e.scrollWidth - e.clientWidth]')
            assert width >= 8 * zoom and overflow <= 1, (zoom, width, overflow)
        await page.wait_for_function("""() => {
          const c=document.querySelector('.pdf-sheet canvas');
          if (!c || c.style.visibility !== 'visible') return false;
          const pixels=c.getContext('2d').getImageData(0,0,c.width,Math.floor(c.height/6)).data;
          let black=false, white=false;
          for(let i=0;i<pixels.length;i+=4) {
            if(pixels[i]!==pixels[i+1] || pixels[i]!==pixels[i+2]) return false;
            if(pixels[i]===0) black=true;
            if(pixels[i]===255) white=true;
          }
          return black && white;
        }""")
        await button('Ajustar à largura').click()
        await expect(button('Ajustar à largura')).to_have_text('100%')
    await button('Próxima página').click()
    await desk.locator('canvas[aria-label="Página 2"]').wait_for()
    await expect(desk.locator('.tj-folio strong')).to_have_text('2')
    await page.set_viewport_size(dict(width=568, height=320))
    await expect(desk.locator('.tj-folio strong')).to_have_text('2')
    await expect(desk.locator('.pdf-window')).to_be_in_viewport()
    await page.set_viewport_size(dict(width=768, height=1024))
    await button('Caderno').click()
    companion = desk.locator('.pdf-companion')
    # A mesma aula faz parte dos dois pacotes. Cada edital deve ter seu caderno.
    await expect(companion.locator('textarea')).to_have_value('')
    await expect(companion.locator('.page-link')).to_have_count(0)
    note = 'Anotação ' + exam
    await companion.locator('textarea').fill(note)
    await button('Páginas').click()
    await expect(companion.locator('.pdf-thumbs button')).to_have_count(3)
    await button('Miniatura da página 1').click()
    await button('Buscar').click()
    await companion.get_by_label('Pesquisar no PDF').fill('pagina   2')
    await companion.get_by_label('Pesquisar no PDF').press('Enter')
    await companion.locator('.page-link').first.click()
    await expect(desk.locator('.tj-folio strong')).to_have_text('2')
    await button('Anotações').click()
    await expect(companion.locator('textarea')).to_have_value(note)
    await button('Praticar').click()
    await companion.get_by_text('B · Segunda').click()
    await expect(companion.get_by_role('status')).to_have_text('Correto')
    await button('Fechar caderno').click()
    await button('Ajustes de leitura').click()
    sheet = page.locator('.tj-reader-sheet')
    await sheet.get_by_text('Sépia').click()
    await sheet.get_by_text('150%', exact=True).click()
    await page.keyboard.press('Escape')
    await expect(desk.locator('.pdf-window')).to_have_attribute('data-theme', 'sepia')
    await button('Leitura sem distrações').click()
    await expect(desk.locator('.reader-tools')).to_be_hidden()
    await button('Mostrar controles').click()
    await expect(desk.locator('.tj-folio strong')).to_have_text('2')
    await button('Marca-texto').click()
    await desk.get_by_label('Categoria do destaque').select_option(label='Prazo')
    text = desk.locator('.lex-text-layer span').first
    await text.wait_for()
    await text.evaluate('(e) => window.getSelection().selectAllChildren(e)')
    await button('Salvar seleção').click()
    await desk.locator('.pdf-ink i[data-category=Prazo]').first.wait_for()
    await button('Leitura').click()
    await button('Voltar à trilha').click()
    await page.locator('.tj-open-lesson').first.click()
    await expect(desk.locator('.tj-folio strong')).to_have_text('2')
    await button('Caderno').click()
    await expect(companion.locator('textarea')).to_have_value(note)
    await expect(companion.locator('.page-link')).to_have_count(1)
    await button('Fechar caderno').click()
    if exam == 'tjms':
        await button('Apagar').click()
        await desk.locator('.pdf-ink button').first.click()
        await expect(desk.locator('.pdf-ink button')).to_have_count(0)
    await button('Leitura').click()
    await button('Próxima página').click()
    await expect(desk.locator('.tj-folio strong')).to_have_text('3')
    await page.set_viewport_size(dict(width=1024, height=760))
    await button('Aumentar zoom').click()
    await button('Ajustar à largura').click()
    await expect(desk.locator('.tj-folio strong')).to_have_text('3')
    await button('Voltar à trilha').click()
    await page.locator('.tj-open-lesson').first.click()
    await expect(desk.locator('.tj-folio strong')).to_have_text('3')
    await button('Questões').click()
    await page.locator('.tj-session .opt').first.wait_for()
    if exam == 'tjsp':
        await page.keyboard.press('1')
    else:
        await page.locator('.tj-session .opt').first.click()
    await expect(page.locator('.tj-session .answer-feedback')).to_be_visible()
    await page.get_by_role('button', name='Ver resumo', exact=True).click()
    await page.get_by_role('button', name='Revisar erros (1)').click()
    await page.locator('.tj-session .opt').nth(1).click()
    # A barra de comandos do leitor aparece antes de o PDF terminar de abrir.
    for _ in range(3):
        await page.locator('.tj-session .exit-link').click()
        await button('Continuar revisão').click()
    await expect(page.locator('.tj-session .answer-feedback')).to_contain_text('Segunda')
    await expect(page.locator('.tj-session .auto-countdown')).to_contain_text('Avanço pausado')
    await page.get_by_role('button', name='Ver resumo', exact=True).click()
    await expect(page.locator('.tj-result')).to_contain_text('Meta atingida')


async def main():
    async with async_playwright() as engine:
        browser, page, errors = await setup(engine)
        page.set_default_timeout(20000)
        for exam in ['tjsp', 'tjms', 'tjdft']:
            await page.set_viewport_size(dict(width=375, height=780))
            try:
                await read(page, exam)
                assert not errors, errors
                print('OK', exam, flush=True)
            except Exception:
                print(errors, (await page.inner_text('body'))[-500:])
                await page.screenshot(path='reader-failure.png')
                raise
            await page.reload()
        await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
