"""Comparação local: mesmos perfis, tamanhos e cenários em Chromium."""
import asyncio, json, os, statistics, sys
from playwright.async_api import async_playwright

TABS = ['direito', 'calendar', 'cursos', 'formacao', 'home'] * 2
VIEWPORTS = [(390,844), (768,1024), (1440,900)]
async def run(browser, url, w, h):
    context = await browser.new_context(viewport={'width': w, 'height': h}, service_workers='block')
    await context.add_init_script("""localStorage.setItem('lex.settings', JSON.stringify({name:'Benchmark',area:'geral',weather:{on:false},wellbeing:false})); window.longTasks=[]; new PerformanceObserver(l => longTasks.push(...l.getEntries().map(e=>e.duration))).observe({type:'longtask',buffered:true});""")
    page = await context.new_page()
    errors=[]
    page.on('pageerror', lambda e: errors.append(str(e)))
    cdp = await context.new_cdp_session(page)
    await cdp.send('Performance.enable')
    await page.goto(url, wait_until='domcontentloaded')
    await page.locator('.tabbar').wait_for(timeout=30000)
    startup = await page.evaluate('''() => ({ms:performance.now(),js:performance.getEntriesByType('resource').filter(r=>r.name.endsWith('.js')).reduce((n,r)=>n+r.encodedBodySize,0)})''')
    await page.wait_for_timeout(1800)
    timing = []
    for tab in TABS:
        elapsed = await page.evaluate('''async tab => {const start=performance.now(); document.querySelector('[data-tour="tab-'+tab+'"]').click(); await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame); return performance.now()-start;}''', tab)
        timing.append(elapsed)
        await page.locator('main[data-section='+tab+']:not([aria-hidden])').wait_for()
        await page.wait_for_timeout(300)
    fps = await page.evaluate('''() => new Promise(resolve=>{let before=performance.now(),start=before,frames=[];function frame(t){frames.push(t-before);before=t;if(t-start<1000)requestAnimationFrame(frame);else resolve({count:frames.length,p95:frames.sort((a,b)=>a-b)[Math.floor(frames.length*.95)]})}requestAnimationFrame(frame)})''')
    metrics = {m['name']:m['value'] for m in (await cdp.send('Performance.getMetrics'))['metrics']}
    ls=await page.evaluate('longTasks')
    await context.close()
    return {'viewport':f'{w}x{h}', 'startup_ms':round(startup['ms']), 'startup_js_bytes':startup['js'], 'nav_median_ms':round(statistics.median(timing),1), 'nav_max_ms':round(max(timing),1), 'idle_frames_1s':fps['count'], 'idle_frame_p95_ms':round(fps['p95'],1), 'heap_mb':round(metrics.get('JSHeapUsedSize',0)/1048576,2), 'task_ms':round(metrics.get('TaskDuration',0)*1000), 'long_tasks':len(ls), 'errors':errors}
async def main():
    async with async_playwright() as p:
        browser=await p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'), args=['--no-sandbox'])
        for w,h in VIEWPORTS:
            for trial in range(3):
                print(json.dumps(await run(browser,sys.argv[1],w,h)),flush=True)
        await browser.close()
if __name__=='__main__':
    asyncio.run(main())
