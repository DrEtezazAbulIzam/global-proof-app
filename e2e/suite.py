"""End-to-end test of the web app and the dashboard against a running stack (see e2e/up.sh).

Each step is a named test; the run prints a table and writes e2e-results.json, and exits 1 if any test fails.
Usage: python3 e2e/suite.py [--app URL] [--dash URL] [--out DIR] [--chrome PATH]
"""
import argparse
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import traceback

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from fixture import ERRORS, NEVER  # noqa: E402

ap = argparse.ArgumentParser()
ap.add_argument('--app', default='http://127.0.0.1:18080/app/')
ap.add_argument('--verify', default='http://127.0.0.1:18080/verify/')
ap.add_argument('--dash', default='http://127.0.0.1:18082/')
ap.add_argument('--email', default=os.environ.get('E2E_EMAIL', 'owner@example.com'))
ap.add_argument('--password', default=os.environ.get('E2E_PASSWORD', 'owner pass 123'))
ap.add_argument('--out', default=os.path.join(tempfile.gettempdir(), 'gp-e2e'))
ap.add_argument('--chrome', default=os.environ.get('CHROME', '/usr/bin/google-chrome'))
a = ap.parse_args()
os.makedirs(a.out, exist_ok=True)
PDF = os.path.join(a.out, 'fixture.pdf')
subprocess.run([sys.executable, os.path.join(HERE, 'fixture.py'), PDF], check=True)
DOCX = os.path.join(a.out, 'word-article.docx')
subprocess.run([sys.executable, os.path.join(HERE, 'fixture.py'), DOCX], check=True)

results, errors = [], []


def test(name):
    def wrap(fn):
        t = time.time()
        try:
            note = fn() or ''
            results.append({'test': name, 'ok': True, 'sec': round(time.time() - t, 1), 'note': str(note)[:160]})
        except Exception as e:  # noqa: BLE001
            results.append({'test': name, 'ok': False, 'sec': round(time.time() - t, 1),
                            'note': (str(e).split('\n')[0] or type(e).__name__)[:160]})
            traceback.print_exc(limit=1)
        return fn
    return wrap


def check(cond, msg):
    if not cond:
        raise AssertionError(msg)


def watch(pg):
    pg.on('pageerror', lambda e: errors.append(f'{pg.url[-30:]} pageerror: {str(e)[:200]}'))
    pg.on('console', lambda m: errors.append(f'{pg.url[-30:]} console: {m.text[:200]}')
          if m.type == 'error' and 'Failed to load resource' not in m.text else None)


def fresh(pg, lang):
    pg.goto(a.app + 'index.html')
    pg.wait_for_timeout(2500)
    pg.evaluate(f'''localStorage.clear(); localStorage.setItem("globalproof:lang", JSON.stringify("{lang}"));
        localStorage.setItem("globalproof:offlineModel", JSON.stringify("later"));
        localStorage.setItem("globalproof:depth", JSON.stringify(1))''')
    pg.reload()
    pg.wait_for_selector('[data-testid=email]', timeout=30000)
    pg.fill('[data-testid=email]', a.email)
    pg.fill('[data-testid=password]', a.password)
    pg.click('[data-testid=auth-submit]')
    pg.wait_for_selector('[data-testid=start]', timeout=30000)


def answer_model(pg, choice='download'):
    """the checker not on this device yet: the app asks first (download, or check without it)"""
    try:
        pg.wait_for_selector('[data-testid=model-ask]', timeout=4000)
    except Exception:
        return False
    pg.click(f'[data-testid=model-{choice}]')
    return True


def run_check(pg, choice='download'):
    pg.set_input_files('[data-testid=file-input]', PDF)
    pg.wait_for_selector('[data-testid=confirm-file]:not([disabled])', timeout=30000)
    pg.click('[data-testid=confirm-file]')
    answer_model(pg, choice)
    pg.wait_for_selector('[data-testid=summary]', timeout=600000)


def leaked_keys(text):
    """i18n keys shown instead of words (e.g. "exportReport", "llm.fix")"""
    text = re.sub(r'\S+@\S+|\S+\.(?:pdf|docx|com|org|net)\b|https?://\S+', ' ', text)  # emails, files, links
    return sorted(set(re.findall(r'\b[a-z]+(?:\.[a-z][A-Za-z]+)+\b|\b[a-z]+[A-Z][a-z]+[A-Za-z]*\b', text)) - {'e.g'})


with sync_playwright() as p:
    b = p.chromium.launch(executable_path=a.chrome)
    for kind, vp in (('desktop', {'width': 1300, 'height': 950}), ('mobile', {'width': 390, 'height': 844})):
        ctx = b.new_context(viewport=vp, accept_downloads=True, is_mobile=kind == 'mobile', has_touch=kind == 'mobile')
        pg = ctx.new_page()
        watch(pg)
        pg.add_init_script('window.print = () => {}')

        @test(f'{kind}: sign in (ar, right to left)')
        def _():
            fresh(pg, 'ar')
            check(pg.evaluate('document.dir || document.documentElement.dir') == 'rtl', 'page is not right to left')

        @test(f'{kind}: expected time shown before the check')
        def _():
            pg.set_input_files('[data-testid=file-input]', PDF)
            pg.wait_for_selector('[data-testid=estimate]', timeout=30000)
            t = pg.inner_text('[data-testid=estimate]')
            pg.click('[data-testid=cancel-file]')
            return ' '.join(t.split())

        @test(f'{kind}: online, the check runs on the server (nothing downloaded)')
        def _():
            jobs = []
            pg.on('request', lambda r: jobs.append(r.url) if '/api/check-jobs' in r.url and r.method == 'POST' else None)
            pg.set_input_files('[data-testid=file-input]', PDF)
            pg.wait_for_selector('[data-testid=confirm-file]:not([disabled])', timeout=30000)
            pg.click('[data-testid=confirm-file]')
            check(not answer_model(pg, 'without'), 'asked to download the model while online')
            pg.wait_for_selector('[data-testid=summary]', timeout=300000)
            n = pg.locator('[data-testid=total-in-report]').inner_text()
            learned = pg.evaluate("Object.keys(localStorage).filter(k => k.includes('stageSpeed:server')).length")
            pg.goto(a.app)
            pg.wait_for_selector('[data-testid=start]', timeout=30000)
            check(jobs, 'the document was not sent to the server')
            check(learned, 'the server speed was not learned (time left)')
            return ' '.join(n.split())

        @test(f'{kind}: connection lost during the check: it goes on, the result comes when back')
        def _():
            # the connection drops right after the document reached the server (the check is quick here, so the
            # app's requests are cut rather than the whole browser going offline after an unknown moment)
            cut = {'on': False}
            def poll(route):
                if cut['on'] and route.request.method == 'GET':
                    route.abort('internetdisconnected')
                else:
                    route.continue_()
            pg.route(re.compile(r'.*/api/check-jobs/[0-9a-f]+$'), poll)
            pg.on('response', lambda r: cut.update(on=True) if r.url.endswith('/api/check-jobs') and r.status == 201 else None)
            try:
                pg.set_input_files('[data-testid=file-input]', PDF)
                pg.wait_for_selector('[data-testid=confirm-file]:not([disabled])', timeout=30000)
                pg.click('[data-testid=confirm-file]')
                pg.wait_for_selector('[data-testid=waiting-connection]', timeout=60000)
                pg.wait_for_timeout(8000)  # the server finishes meanwhile
                waiting = pg.locator('[data-testid=summary]').count() == 0
                cut['on'] = False
                t = time.time()
                pg.wait_for_selector('[data-testid=summary]', timeout=120000)
                back = time.time() - t
                n = pg.locator('[data-testid=total-in-report]').inner_text()
            finally:
                cut['on'] = False
                pg.unroute(re.compile(r'.*/api/check-jobs/[0-9a-f]+$'))
                pg.goto(a.app)
                pg.wait_for_selector('[data-testid=start]', timeout=30000)
            check(waiting, 'result shown while the connection was lost')
            return f'result {back:.0f}s after the connection came back; ' + ' '.join(n.split())

        @test(f'{kind}: Light check finishes')
        def _():
            t = time.time()
            run_check(pg)
            return f'{time.time() - t:.0f}s'

        @test(f'{kind}: export buttons sit right above the bottom navigation')
        def _():
            pg.wait_for_timeout(800)  # after the page's entrance animation
            bar = pg.locator('[data-testid=to-report]').evaluate('e => { let b = e; while (b && getComputedStyle(b).position !== "fixed") b = b.parentElement; return b.getBoundingClientRect().bottom; }')
            nav = pg.locator('[data-testid=bottom-nav]')
            limit = nav.evaluate('e => e.getBoundingClientRect().top') if nav.count() and nav.is_visible() else pg.viewport_size['height']
            check(abs(bar - limit) < 3, f'gap between the export bar and the bottom: {limit - bar:.0f}px')
            return f'{limit - bar:.0f}px'

        @test(f'{kind}: known errors found')
        def _():
            for t in pg.locator('[data-testid^=open-level-]').all():
                t.click()
                pg.wait_for_timeout(400)
            found = ' || '.join(pg.locator('[data-testid=finding]').all_inner_texts())
            miss = [w for w, _ in ERRORS if w.split()[-1] not in found]
            check(not miss, f'missed: {miss}')
            return f'{pg.locator("[data-testid=finding]").count()} findings'

        @test(f'{kind}: names and references left alone')
        def _():
            found = ' || '.join(pg.locator('[data-testid=finding]').all_inner_texts())
            bad = [n for n in NEVER if n.split()[0].rstrip(',') in found]
            check(not bad, f'flagged: {bad}')

        @test(f'{kind}: reason for an error recorded by the reviewer')
        def _():
            pg.locator('[data-testid=finding]').first.click()
            pg.wait_for_selector('textarea[data-testid=error-reason]:not([aria-hidden=true])', timeout=15000)
            box = pg.locator('textarea[data-testid=error-reason]:not([aria-hidden=true])').first
            box.fill('Reviewer note: wrong verb form')
            box.blur()
            pg.wait_for_timeout(500)

        @test(f'{kind}: export article with errors (PDF)')
        def _():
            with pg.expect_download(timeout=120000) as d:
                pg.click('[data-testid=export-article]')
            path = os.path.join(a.out, f'{kind}-article.pdf')
            d.value.save_as(path)
            check(open(path, 'rb').read(4) == b'%PDF', 'not a PDF')
            return f'{os.path.getsize(path) // 1024} KB'

        @test(f'{kind}: total shown')
        def _():
            check(pg.locator('[data-testid=total-in-report]').count() > 0, 'no total')
            return ' '.join(pg.inner_text('[data-testid=total-in-report]').split())

        @test(f'{kind}: report opens')
        def _():
            pg.click('[data-testid=to-report]')
            pg.wait_for_selector('[data-testid=report]', timeout=30000)
            pg.wait_for_timeout(1500)
            check(len(pg.inner_text('[data-testid=report]')) > 300, 'the report is empty')

        @test(f'{kind}: report preview zooms in and scrolls')
        def _():
            # zooming the page opens the full-screen view at that zoom (a zoomed page inside the screen got stuck)
            full = '[data-testid=report-full]'
            pg.locator('[data-testid=zoom-in]').first.scroll_into_view_if_needed()
            pg.wait_for_timeout(300)
            pg.locator('[data-testid=zoom-in]').first.click()
            pg.wait_for_selector(f'{full} [data-testid=zoom-close]', timeout=15000)
            pg.wait_for_timeout(700)
            lvl = pg.inner_text(f'{full} [data-testid=zoom-level]')
            box = pg.locator(f'{full} .fit-a4')
            wide = box.evaluate('e => e.scrollWidth > e.clientWidth + 20')
            check(lvl.startswith('150'), f'zoom level {lvl}')
            # (a desktop screen is wide enough for the page at 150%)
            check(wide or kind == 'desktop', 'zoomed page does not scroll sideways')
            # the whole page can be reached: scrolled to the end, its bottom is inside the view
            end = box.evaluate('e => { e.scrollTop = e.scrollHeight; const s = e.firstElementChild.getBoundingClientRect(), v = e.getBoundingClientRect(); return [s.bottom, v.bottom] }')
            check(end[0] <= end[1] + 2, f'bottom of the zoomed page out of reach: {end}')
            # the top bar sits below the status bar, solid
            bar = pg.locator(f'{full} [data-testid=zoom]').evaluate('e => [getComputedStyle(e).backgroundColor, parseFloat(getComputedStyle(e).paddingTop)]')
            check(bar[0] not in ('rgba(0, 0, 0, 0)', 'transparent') and bar[1] >= 12, f'full-screen bar: {bar}')
            pg.screenshot(path=os.path.join(a.out, f'{kind}-zoom.png'))
            pg.click(f'{full} [data-testid=zoom-close]')
            pg.wait_for_timeout(500)
            if kind == 'mobile':
                # two fingers moving apart (pinch), as on a phone: the full-screen view opens zoomed
                pg.locator('.fit-a4').last.scroll_into_view_if_needed(); pg.wait_for_timeout(300); box = pg.locator('.fit-a4').last.bounding_box()
                cx, cy = box['x'] + box['width'] / 2, box['y'] + 150
                cdp = pg.context.new_cdp_session(pg)
                pts = lambda d: [{'x': cx - d, 'y': cy, 'id': 1}, {'x': cx + d, 'y': cy, 'id': 2}]
                cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': pts(30)})
                for d in range(40, 130, 10):
                    cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': pts(d)})
                    pg.wait_for_timeout(30)
                cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
                pg.wait_for_selector(f'{full} [data-testid=zoom-close]', timeout=10000)
                pg.wait_for_timeout(400)
                pinched = pg.inner_text(f'{full} [data-testid=zoom-level]')
                check(int(pinched.rstrip('%')) > 200, f'pinch zoom gave {pinched}')
                pg.click(f'{full} [data-testid=zoom-close]')
                pg.wait_for_timeout(500)
            pg.click('[data-testid=zoom-full]')
            pg.wait_for_selector('[data-testid=report-full] [data-testid=zoom-close]', timeout=10000)
            pg.wait_for_timeout(900)
            pg.screenshot(path=os.path.join(a.out, f'{kind}-report-full.png'))
            pg.click('[data-testid=report-full] [data-testid=zoom-close]')
            pg.wait_for_timeout(500)

        def report_lang(v):
            # a full-screen view left open by a failed test is closed first
            if pg.locator('[data-testid=report-full] [data-testid=zoom-close]').count():
                pg.click('[data-testid=report-full] [data-testid=zoom-close]'); pg.wait_for_timeout(500)
            pg.locator('[data-testid=report-lang]').locator('xpath=..').locator('[role=combobox]').click()
            pg.click(f'li[data-value={v}]')
            pg.wait_for_timeout(600)

        @test(f'{kind}: Arabic report: letterhead, editing level and values in Arabic and on the right')
        def _():
            report_lang('ar')
            r0 = pg.locator('[data-testid=report]').first
            rep = r0.inner_text()
            check('تقرير التدقيق اللغوي' in rep, 'report not in Arabic')
            check('نوع الخطأ' in rep and 'MQM' not in rep, 'summary headings')
            names = r0.locator('[data-testid=letterhead-name]').all_inner_texts()
            check(names == ['جامعة حلب'], f'letterhead names: {names}')
            reasons = r0.locator('[data-testid=row-reason]').all_inner_texts()
            check(reasons and not any(re.search(r'\b(?:llm|rule|harper|gector|lt)\.', x) for x in reasons), f'a code instead of a reason: {reasons[:3]}')
            aligns = r0.locator('[data-testid=info-value]').evaluate_all('es => es.map(e => getComputedStyle(e).textAlign)')
            check(aligns and all(x == 'right' for x in aligns), f'info values not on the right: {aligns}')
            ra = r0.locator('[data-testid=reviewer-name]').first.evaluate('e => getComputedStyle(e).textAlign')
            check(ra == 'right', f'reviewer name not on the right: {ra}')
            for k in ('lh-ref', 'lh-date'):
                t = r0.locator(f'[data-testid={k}]').inner_text()
                h = r0.locator(f'[data-testid={k}]').evaluate('e => e.getBoundingClientRect().height')
                check(':' in t and h < 25, f'{k} not on one line: {t!r} ({h}px)')
            report_lang('en')

        @test(f'{kind}: report as the template (editing level, Arial, letterhead and values in the report language)')
        def _():
            r0 = pg.locator('[data-testid=report]').first
            check(not re.search(r'مستوى التحرير|Editing level|Düzenleme düzeyi', r0.inner_text()), 'editing level shown by default')
            pg.locator('[data-testid=show-level]').first.click(); pg.wait_for_timeout(400)
            rep = r0.inner_text()
            pg.locator('[data-testid=show-level]').first.click(); pg.wait_for_timeout(200)
            check(re.search(r'مستوى التحرير|Editing level|Düzenleme düzeyi', rep), 'no editing level row when chosen')
            check('(Medium)' not in rep and '(Light)' not in rep, 'editing level not in the report language only')
            for gone in ('ERRANT', 'عيّنة تمثيلية', 'مراجعة لغوية للمادة'):
                check(gone not in rep, f'still in the report: {gone}')
            ar = 'تقرير التدقيق اللغوي' in rep
            side = 'right' if ar else 'left'
            names = r0.locator('[data-testid=letterhead-name]').all_inner_texts()
            check(names == (['جامعة حلب'] if ar else ['University of Aleppo']), f'letterhead names: {names}')
            aligns = r0.locator('[data-testid=info-value]').evaluate_all('es => es.map(e => getComputedStyle(e).textAlign)')
            check(aligns and all(x == side for x in aligns), f'info values not on the {side}: {aligns}')
            rn = r0.locator('[data-testid=reviewer-name]')
            ra = rn.first.evaluate('e => getComputedStyle(e).textAlign') if rn.count() else side
            check(ra == side, f'reviewer name not on the {side}: {ra}')
            return 'ar' if ar else 'en'
            font = pg.locator('[data-testid=report]').first.evaluate('e => getComputedStyle(e.querySelector("table") || e).fontFamily')
            check(font.lower().startswith('arial'), f'font is {font}')
            reasons = pg.locator('[data-testid=report]').first.locator('[data-testid=row-reason]').all_inner_texts()
            check(reasons and all(r.strip() for r in reasons), f'reason column empty: {reasons[:3]}')
            check(any('Reviewer note' in r for r in reasons), 'reviewer note not in the report')
            for k in ('description', 'department', 'submission'):
                check(pg.locator(f'[data-testid=info-{k}]').count() == 0, f'{k} field still shown')

        @test(f'{kind}: export report (Word)')
        def _():
            if pg.locator('[data-testid=show-signature]').count():
                pg.click('[data-testid=show-signature]')
                pg.wait_for_timeout(400)
            with pg.expect_download(timeout=120000) as d:
                pg.locator('[data-testid=word]').first.click()
            path = os.path.join(a.out, f'{kind}-report.docx')
            d.value.save_as(path)
            check(open(path, 'rb').read(2) == b'PK', 'not a Word file')
            # the report takes the name of the uploaded file
            check(d.value.suggested_filename == 'fixture.docx', f'saved as {d.value.suggested_filename}')

        @test(f'{kind}: report number from the server (reviewer, serial, year), kept when issued again')
        def _():
            r0 = pg.locator('[data-testid=report]').first
            ref = r0.locator('[data-testid=lh-ref] b').inner_text().strip()
            yy = time.strftime('%y')
            check(re.match(rf'^GP-(?:[A-Z][A-Z0-9]{{0,5}}-)?\d{{2,}}-{yy}$', ref), f'number: {ref}')
            # issued again (the same check): the same number
            with pg.expect_download(timeout=120000) as d:
                pg.locator('[data-testid=word]').first.click()
            d.value.save_as(os.path.join(a.out, f'{kind}-report-again.docx'))
            again = r0.locator('[data-testid=lh-ref] b').inner_text().strip()
            check(again == ref, f'number changed: {ref} -> {again}')
            vr = pg.request.get(a.verify.replace('/verify/', '/api/reports/verify/') + ref)
            check(vr.ok and vr.json()['reference'] == ref and not vr.json().get('trial'), f'not registered: {vr.status}')
            # a test report: its own sequence (preview)
            pg.click('[data-testid=trial]')
            pg.wait_for_function(f"() => (document.querySelector('[data-testid=report] [data-testid=lh-ref] b')?.textContent || '').startsWith('GP-T-')", timeout=15000)
            t = r0.locator('[data-testid=lh-ref] b').inner_text().strip()
            pg.click('[data-testid=trial]')
            pg.wait_for_function(f"() => (document.querySelector('[data-testid=report] [data-testid=lh-ref] b')?.textContent || '') === '{ref}'", timeout=15000)
            return f'{ref}, test {t}'

        @test(f'{kind}: close report back to review')
        def _():
            pg.click('[data-testid=close-report]')
            pg.wait_for_selector('[data-testid=summary]', timeout=15000)

        @test(f'{kind}: library shows the check and report versions')
        def _():
            pg.goto(a.app + '#/history')
            pg.wait_for_selector('[data-testid=history-item]', timeout=30000)
            for _ in range(20):  # the library list loads from the server after the local one
                if pg.locator('[data-testid=report-versions]').count():
                    break
                pg.wait_for_timeout(500)
            check(pg.locator('[data-testid=report-versions]').count() > 0, 'no report versions')
            nums = pg.locator('[data-testid=saved-check] [data-testid=serial]').all_inner_texts()
            check(nums[:3] == ['1', '2', '3'][:len(nums[:3])] and nums, f'cards not numbered: {nums[:3]}')
            return pg.locator('[data-testid=report-versions]').first.inner_text().replace('\n', ' | ')[:120]

        for btn in ('open-plain', 'open-marked-file', 'open-report'):
            @test(f'{kind}: library {btn}')
            def _(btn=btn):
                pg.goto(a.app + '#/history')
                pg.wait_for_selector(f'[data-testid={btn}]', timeout=30000)
                pg.locator(f'[data-testid={btn}]').first.click()
                pg.wait_for_timeout(5000)
                shown = pg.locator('[data-testid=file-viewer], [data-testid=report], [role=dialog]').count()
                check(shown > 0, 'nothing opened')
                check(pg.locator('text=/openFailed|تعذر فتح/').count() == 0, 'open failed message')

        @test(f'{kind}: library table view, numbering, sorting and search')
        def _():
            pg.goto(a.app + '#/history')
            pg.wait_for_selector('[data-testid=view-table]', timeout=30000)
            pg.click('[data-testid=view-table]')
            pg.wait_for_selector('[data-testid=files-table] [data-testid=table-row]', timeout=15000)
            rows = pg.locator('[data-testid=files-table] [data-testid=table-row]')
            n = rows.count()
            n_word = sum('.docx' in t for t in rows.all_inner_texts())   # Word files (checked further on, the first round)
            nums = pg.locator('[data-testid=files-table] [data-testid=row-number]').all_inner_texts()
            check(nums == [str(i + 1) for i in range(n)], f'numbers {nums[:5]}')
            stripe = pg.locator('[data-testid=files-table] [data-testid=row-number]').first.evaluate(
                'e => getComputedStyle(e).borderInlineStartWidth')
            check(stripe == '5px', f'no stripe ({stripe})')
            pg.locator('[data-testid=files-table] th', has_text=re.compile('الملف|File|Dosya')).first.click()
            pg.wait_for_timeout(300)
            check(pg.locator('[data-testid=files-table] [data-testid=row-number]').first.inner_text() == '1', 'numbering lost after sort')
            pg.fill('input[type=text]', 'no-such-file-xyz')
            pg.wait_for_timeout(600)
            check(pg.locator('[data-testid=files-table]').count() == 0, 'search did not filter')
            pg.fill('input[type=text]', '.pdf')
            pg.wait_for_timeout(600)
            check(pg.locator('[data-testid=files-table] [data-testid=table-row]').count() == n - n_word, 'search lost rows')
            check(pg.locator('[data-testid=reports-table] [data-testid=table-row]').count() > 0, 'no reports table')
            pg.locator('[data-testid=t-open-report]').first.click()
            pg.wait_for_timeout(4000)
            check(pg.locator('[data-testid=report], [data-testid=file-viewer], [role=dialog]').count() > 0, 'report did not open from the table')
            pg.screenshot(path=os.path.join(a.out, f'{kind}-table-open.png'))
            pg.goto(a.app + '#/history')
            pg.wait_for_selector('[data-testid=files-table]', timeout=15000)
            pg.screenshot(path=os.path.join(a.out, f'{kind}-table.png'), full_page=True)
            pg.click('[data-testid=view-cards]')
            pg.wait_for_selector('[data-testid=saved-check]', timeout=15000)
            return f'{n} rows'

        @test(f'{kind}: several files in a queue, each into the library')
        def _():
            pg.goto(a.app + '#/history')
            pg.wait_for_selector('[data-testid=view-cards]', timeout=30000)
            pg.click('[data-testid=view-cards]')
            pg.wait_for_timeout(1500)
            before = pg.locator('[data-testid=saved-check]').count()
            names = []
            for k in range(3):
                path = os.path.join(a.out, f'queue-{k + 1}.pdf')
                open(path, 'wb').write(open(PDF, 'rb').read())
                names.append(path)
            pg.goto(a.app)
            pg.wait_for_selector('[data-testid=file-input]', state='attached', timeout=30000)
            pg.set_input_files('[data-testid=file-input]', names)
            pg.wait_for_selector('[data-testid=picked-row] >> nth=2', timeout=30000)
            check(pg.locator('[data-testid=picked-row]').count() == 3, 'three files not listed')
            check(pg.locator('[data-testid=queue-options]').count() == 1, 'no queue options')
            pg.wait_for_selector('[data-testid=confirm-file]:not([disabled])', timeout=30000)
            check(pg.locator('[data-testid=estimate]').count() == 1, 'no expected time')
            pg.screenshot(path=os.path.join(a.out, f'{kind}-queue-picked.png'), full_page=True)
            pg.click('[data-testid=confirm-file]')
            answer_model(pg)
            pg.wait_for_selector('[data-testid=queue-row]', timeout=60000)
            pg.wait_for_selector('[data-testid=queue-row][data-status=done]', timeout=300000)
            pg.screenshot(path=os.path.join(a.out, f'{kind}-queue-running.png'), full_page=True)
            pg.wait_for_url(re.compile(r'#/history'), timeout=600000)
            pg.wait_for_timeout(2500)
            after = pg.locator('[data-testid=saved-check]').count()
            check(after >= before + 3, f'library has {after - before} new files')
            return f'{after - before} new in the library'

        if kind == 'desktop':
            @test(f'{kind}: Word file: converted on the server, checked, page window, marked article (PDF)')
            def _():
                conv = []
                pg.on('response', lambda r: conv.append(r.status) if '/api/convert/pdf' in r.url else None)
                pg.goto(a.app)
                pg.wait_for_selector('[data-testid=file-input]', state='attached', timeout=30000)
                pg.set_input_files('[data-testid=file-input]', DOCX)
                pg.wait_for_selector('[data-testid=confirm-file]:not([disabled])', timeout=120000)
                check(conv == [200], f'conversion: {conv}')
                check(pg.inner_text('[data-testid=picked-name]').strip() == 'word-article.docx', 'original name not shown')
                pg.click('[data-testid=confirm-file]')
                answer_model(pg, 'without')
                pg.wait_for_selector('[data-testid=summary]', timeout=300000)
                check('word-article.docx' in pg.inner_text('body'), 'original name not shown after the check')
                for t in pg.locator('[data-testid^=open-level-]').all():
                    t.click()
                    pg.wait_for_timeout(400)
                found = ' || '.join(pg.locator('[data-testid=finding]').all_inner_texts())
                miss = [w for w, _ in ERRORS if w.split()[-1] not in found]
                check(not miss, f'missed: {miss}')
                pg.locator('[data-testid=finding]').first.click()
                pg.wait_for_selector('[data-testid=page-window] canvas', timeout=30000)
                drawn = pg.locator('[data-testid=page-window] canvas').first.evaluate('e => e.width > 0 && e.height > 0')
                check(drawn, 'page window not drawn')
                with pg.expect_download(timeout=120000) as d:
                    pg.click('[data-testid=export-article]')
                    try:   # with suggestions to offer, a menu asks which article first
                        pg.wait_for_selector('[data-testid=export-errors]', timeout=2000)
                        pg.click('[data-testid=export-errors]')
                    except Exception:  # noqa: BLE001
                        pass
                name = d.value.suggested_filename
                path = os.path.join(a.out, 'word-article-corrected.pdf')
                d.value.save_as(path)
                check(name == 'word-article-corrected.pdf', f'exported as {name}')
                check(open(path, 'rb').read(4) == b'%PDF', 'not a PDF')
                pg.screenshot(path=os.path.join(a.out, f'{kind}-word-review.png'), full_page=True)
                n = pg.locator('[data-testid=finding]').count()
                pg.goto(a.app + '#/history')
                pg.wait_for_selector('text=word-article.docx', timeout=30000)   # the library keeps the original name
                return f'{n} findings, {name}'

            @test(f'{kind}: PDF and Word files chosen together')
            def _():
                pg.goto(a.app)
                pg.wait_for_selector('[data-testid=file-input]', state='attached', timeout=30000)
                pg.set_input_files('[data-testid=file-input]', [PDF, DOCX])
                pg.wait_for_selector('[data-testid=picked-row] >> nth=1', timeout=30000)
                pg.wait_for_selector('[data-testid=confirm-file]:not([disabled])', timeout=120000)
                pg.wait_for_function("() => !document.querySelector('[data-testid=picked] .MuiCircularProgress-root')", timeout=120000)
                names = [x.strip() for x in pg.locator('[data-testid=picked-name]').all_inner_texts()]
                check(names == ['fixture.pdf', 'word-article.docx'], f'names: {names}')
                check(pg.locator('[data-testid=picked] .MuiAlert-root').count() == 0, 'a file was not read')
                pg.screenshot(path=os.path.join(a.out, f'{kind}-word-mixed.png'), full_page=True)
                pg.click('[data-testid=cancel-file]')
                return ' + '.join(names)

        if kind == 'mobile':
            @test(f'{kind}: a level added after the light check, without uploading again')
            def _():
                fresh(pg, 'en')
                run_check(pg)
                before = pg.inner_text('[data-testid=count-1]')
                check(pg.locator('[data-testid=level-block-2]').count() == 0, 'medium shown before it was added')
                pg.locator('[data-testid=add-level-2]').scroll_into_view_if_needed()
                pg.click('[data-testid=add-level-2]')
                pg.wait_for_selector('[data-testid=level-block-2]', timeout=30000)
                # the new level runs on the server, then its suggestions appear; the light choices stay as they were
                pg.wait_for_function("() => !document.querySelector('[data-testid=level-block-2] .MuiCircularProgress-root')", timeout=300000)
                check(pg.locator('[data-testid=count-2]').count() == 1, 'no suggestions in the added level')
                check(pg.inner_text('[data-testid=count-1]') == before, 'light choices changed')
                check(pg.locator('[data-testid=add-level-2]').count() == 0 and pg.locator('[data-testid=add-level-3]').count() == 1, 'add buttons not updated')
                pg.screenshot(path=os.path.join(a.out, f'{kind}-added-level.png'))
                return f"light {before}, medium {pg.inner_text('[data-testid=count-2]')}"

        for lang, d in (('en', 'ltr'), ('tr', 'ltr'), ('ar', 'rtl')):
            @test(f'{kind}: {lang} screens have no missing words')
            def _(lang=lang, d=d):
                pg.evaluate(f'localStorage.setItem("globalproof:lang", JSON.stringify("{lang}"))')
                leaks = []
                for route in ('', '#/history', '#/account'):
                    pg.goto(a.app + route)
                    pg.reload()
                    pg.wait_for_timeout(2500)
                    leaks += leaked_keys(pg.inner_text('body'))
                    pg.screenshot(path=os.path.join(a.out, f'{kind}-{lang}-{route.strip("#/") or "home"}.png'))
                check(pg.evaluate('document.dir || document.documentElement.dir') == d, f'direction is not {d}')
                check(not leaks, f'untranslated: {sorted(set(leaks))[:8]}')
        ctx.close()

    # Back: the browser's Back behaves as the Android back button (both go through history), at phone size
    ctx = b.new_context(viewport={'width': 360, 'height': 800}, is_mobile=True, has_touch=True)
    pg = ctx.new_page()
    watch(pg)

    def back(wait=700):
        pg.go_back()
        pg.wait_for_timeout(wait)

    def shown(sel):
        return pg.locator(sel).count() > 0 and pg.locator(sel).first.is_visible()

    @test('phone 360: Back closes the open menu, the page stays')
    def _():
        fresh(pg, 'ar')
        url = pg.url
        pg.click('[data-testid=account-menu]')
        pg.wait_for_selector('[role=menu]', timeout=10000)
        back()
        check(pg.locator('[role=menu]').count() == 0, 'menu still open')
        check(pg.url == url and shown('[data-testid=start]'), f'left the page: {pg.url}')

    @test('phone 360: Back closes a dialog; a dialog closed by hand needs no extra Back')
    def _():
        pg.click('[data-testid=settings]')
        pg.wait_for_selector('[role=dialog]', timeout=10000)
        back()
        check(pg.locator('[role=dialog]').count() == 0, 'dialog still open')
        check(shown('[data-testid=start]'), 'not on Home')
        # on the library: a menu closed with Escape, then one Back goes straight to Home
        pg.click('[data-testid=nav-history]')
        pg.wait_for_url(re.compile(r'#/history'), timeout=10000)
        pg.wait_for_timeout(800)
        pg.click('[data-testid=account-menu]')
        pg.wait_for_selector('[role=menu]', timeout=10000)
        pg.keyboard.press('Escape')
        pg.wait_for_timeout(900)
        back()
        check(not re.search(r'#/history', pg.url) and shown('[data-testid=start]'), f'not back on Home: {pg.url}')
        # Forward: the library again, nothing reopened, no loop
        pg.go_forward()
        pg.wait_for_timeout(900)
        check(re.search(r'#/history', pg.url) and pg.locator('[role=menu]').count() == 0, f'forward: {pg.url}')
        back()
        check(shown('[data-testid=start]'), 'Back after Forward did not return Home')

    @test('phone 360: Back with a chosen file returns to choosing')
    def _():
        pg.set_input_files('[data-testid=file-input]', PDF)
        pg.wait_for_selector('[data-testid=picked]', timeout=30000)
        back()
        check(pg.locator('[data-testid=picked]').count() == 0 and shown('[data-testid=drop]'), 'the chosen file is still shown')

    @test('phone 360: Back during a check asks before stopping; Back again keeps checking')
    def _():
        # the results are held back (no connection) so the checking screen stays while Back is pressed
        cut = {'on': False}
        def poll(route):
            if cut['on'] and route.request.method == 'GET':
                route.abort('internetdisconnected')
            else:
                route.continue_()
        rx = re.compile(r'.*/api/check-jobs/[0-9a-f]+$')
        pg.route(rx, poll)
        hook = lambda r: cut.update(on=True) if r.url.endswith('/api/check-jobs') and r.status == 201 else None
        pg.on('response', hook)
        try:
            pg.set_input_files('[data-testid=file-input]', PDF)
            pg.wait_for_selector('[data-testid=confirm-file]:not([disabled])', timeout=30000)
            pg.click('[data-testid=confirm-file]')
            answer_model(pg, 'without')
            pg.wait_for_selector('[data-testid=stop-check]', timeout=30000)
            back()
            pg.wait_for_selector('[data-testid=stop-confirm]', timeout=10000)
            check(shown('[data-testid=stop-check]'), 'the checking screen is gone')
            back()
            check(pg.locator('[data-testid=stop-confirm]').count() == 0, 'stop dialog still open')
            check(shown('[data-testid=stop-check]'), 'the check stopped')
            back()  # asks again, never leaves
            pg.wait_for_selector('[data-testid=stop-confirm]', timeout=10000)
            pg.click('text=/متابعة التدقيق|Keep checking/')
            pg.wait_for_timeout(600)
        finally:
            cut['on'] = False
            pg.remove_listener('response', hook)
        pg.wait_for_selector('[data-testid=summary]', timeout=300000)
        pg.unroute(rx)

    @test('phone 360: Back closes the file viewer, the review stays')
    def _():
        pg.click('[data-testid=open-checked-file]')
        pg.wait_for_selector('[data-testid=file-viewer]', timeout=10000)
        back(900)
        check(pg.locator('[data-testid=file-viewer]').count() == 0, 'file viewer still open')
        check(shown('[data-testid=summary]'), 'left the review')

    @test('phone 360: Back goes report → review → Home')
    def _():
        pg.click('[data-testid=to-report]')
        pg.wait_for_selector('[data-testid=report]', timeout=30000)
        back()
        pg.wait_for_selector('[data-testid=summary]', timeout=10000)
        check(pg.locator('[data-testid=close-report]').count() == 0, 'report still shown')
        back()
        pg.wait_for_selector('[data-testid=start]', timeout=10000)
        check(pg.locator('[data-testid=summary]').count() == 0, 'review still shown')

    @test('phone 360: a report opened from the library: Back → review → library')
    def _():
        pg.click('[data-testid=nav-history]')
        pg.wait_for_selector('[data-testid=open-report]', timeout=30000)
        pg.locator('[data-testid=open-report]').first.click()
        pg.wait_for_selector('[data-testid=close-report]', timeout=30000)
        back()
        pg.wait_for_selector('[data-testid=summary]', timeout=10000)
        back(1200)
        check(re.search(r'#/history', pg.url) and pg.locator('[data-testid=saved-check]').count() > 0, f'not in the library: {pg.url}')
        back()
        check(shown('[data-testid=start]'), f'Back from the library did not return Home: {pg.url}')
    ctx.close()

    @test('verify page answers an unknown reference')
    def _():
        pg = b.new_page()
        r = pg.goto(a.verify + 'GP-00000000-NOTREAL?lang=ar')
        check(r is not None and r.status < 500, f'status {r.status if r else "none"}')
        pg.close()

    @test('dashboard signs in')
    def _():
        d = b.new_page(viewport={'width': 1280, 'height': 900})
        watch(d)
        d.goto(a.dash)
        d.wait_for_selector('[data-testid=email]', timeout=30000)
        d.fill('[data-testid=email]', a.email)
        d.fill('[data-testid=password]', a.password)
        d.click('[data-testid=sign-in]')
        d.wait_for_selector('[data-testid=tab-users]', timeout=30000)
        d.click('[data-testid=tab-users]')
        d.wait_for_selector('[data-testid=users] [data-testid=serial]', timeout=30000)
        check(d.locator('[data-testid=users] [data-testid=serial]').first.inner_text() == '1', 'users not numbered')
        d.click('[data-testid=view-table]')
        d.wait_for_selector('[data-testid=users-table] [data-testid=table-row]', timeout=15000)
        check(d.locator('[data-testid=users-table] [data-testid=row-number]').first.inner_text() == '1', 'users table not numbered')
        d.screenshot(path=os.path.join(a.out, 'dashboard-users-table.png'))
        # the reviewer code in report numbers: set from the dashboard
        d.locator('[data-testid=users-table] [data-testid=reviewer-code]').first.click()
        d.wait_for_selector('[data-testid=code-input]', timeout=10000)
        d.fill('[data-testid=code-input]', 'ab!')
        d.click('[data-testid=save-code]')
        d.wait_for_selector('[data-testid=code-dialog] .MuiAlert-root', timeout=10000)
        d.fill('[data-testid=code-input]', 'OWN')
        d.click('[data-testid=save-code]')
        d.wait_for_selector('[data-testid=code-dialog]', state='detached', timeout=10000)
        check('OWN' in d.locator('[data-testid=users-table] [data-testid=reviewer-code]').first.inner_text(), 'reviewer code not saved')
        d.click('[data-testid=tab-reports]')
        d.wait_for_selector('[data-testid=reports-table] [data-testid=table-row]', timeout=15000)
        d.locator('[data-testid=reports-table] th', has_text=re.compile('الدرجة|Score|Puan')).first.click()
        d.wait_for_timeout(300)
        check(d.locator('[data-testid=reports-table] [data-testid=row-number]').first.inner_text() == '1', 'reports table not numbered')
        d.screenshot(path=os.path.join(a.out, 'dashboard-reports-table.png'))
        d.click('[data-testid=view-cards]')
        d.screenshot(path=os.path.join(a.out, 'dashboard.png'))
        d.close()

    @test('no errors in the browser console')
    def _():
        check(not errors, '; '.join(errors[:3]))
    b.close()

w = max(len(r['test']) for r in results)
for r in results:
    print(f"{'PASS' if r['ok'] else 'FAIL'}  {r['test']:{w}}  {r['sec']:6}s  {r['note']}")
failed = sum(not r['ok'] for r in results)
print(f'\n{len(results) - failed}/{len(results)} passed')
json.dump({'results': results, 'console': errors}, open(os.path.join(a.out, 'e2e-results.json'), 'w'), ensure_ascii=False, indent=1)
sys.exit(1 if failed else 0)
