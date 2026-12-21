"""Prueba Paseo 3D y Repetición con un recorte de paseo.json. Sin servidor ni cuentas."""

import argparse
import hashlib
import json
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

WEB = Path(__file__).resolve().parents[2] / 'web'


def episode():
    demo = json.loads((WEB / 'paseo.json').read_text())
    landscape = {key: demo[key] for key in ('town', 'homes', 'plots')}
    landscape['seed'] = 1
    frames = []
    for i in range(61, 69):
        actors = []
        for uid in ('R67', 'C14', 'C273'):
            p = demo['people'][uid]
            x, y, *gait = demo['frames'][i][uid]
            actors.append([uid, p['age'], p['sex'], 1, x, y, 'Paseo', '', 65, '', *gait[:1], -1, ''])
        frames.append(dict(tick=i, day=demo['day'], minute=demo['minute'] + i, layout='a',
                           crops=[['corn', .6, False]] * len(demo['plots']), actors=actors,
                           places=[], events=[], counts={}))
    doc = dict(version=1, frames=frames, layouts={'a': landscape}, sites={'plaza': [0, 0]})
    raw = json.dumps(doc, separators=(',', ':'))
    digest = hashlib.sha256(raw.encode()).hexdigest()
    return '{"sha256":"' + digest + '","data":' + raw + '}', digest


def test(browser):
    sample, digest = episode()
    errors = []

    def local(route):
        url = urlsplit(route.request.url)
        if route.request.url.startswith('blob:http://127.0.0.1/'):
            return route.continue_()
        name = url.path.lstrip('/')
        if route.request.method != 'GET' or url.hostname != '127.0.0.1' or '..' in Path(name).parts:
            errors.append(name)
            return route.abort()
        if name == 'replay':
            if url.query:
                return route.fulfill(body=sample, content_type='application/json')
            return route.fulfill(json=dict(first=61, last=68, days=[], marks=[]))
        if name in ('paseo.js', 'replay.js'):
            body = (WEB / name).read_text() + """
window.draws=()=>[renderer.info.render.frame,renderer.info.render.triangles,renderer.info.memory.geometries,
  film?.grid.landscape?.size,film?.grid.landscape?.wanted,film?.grid.landscape?.uniforms.pbrMix.value,previous]"""
            return route.fulfill(body=body, content_type='text/javascript')
        if name in ('sesion', 'metrics'):
            return route.fulfill(status=404)
        return route.fulfill(path=WEB / name)

    def open_page(url):
        page = browser.new_page(service_workers='block')
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda msg: errors.append(msg.text[:240])
                if msg.type == 'error' and ('shader' in msg.text.lower() or 'WebGL' in msg.text) else None)
        page.route('**/*', local)
        page.goto('http://127.0.0.1/' + url)
        page.wait_for_function("window.draws && draws()[1]>0")
        return page

    def still(page):
        # Se permite terminar la carga local tras pausar el reloj. Una vez
        # estable no deben enviarse más dibujos mientras nada se mueva.
        page.wait_for_function('()=>draws()[6]>=0 && (draws()[4]===0 || (draws()[3]===draws()[4] && draws()[5]===1))')
        page.wait_for_timeout(150)
        frames = page.evaluate('draws()[0]')
        page.wait_for_timeout(280)
        assert page.evaluate('draws()[0]') == frames, 'La pausa sigue dibujando'

    page = open_page('paseo.html')
    page.locator('#play').click()
    for i, uid in enumerate(('R67', 'R8', 'C14', 'R14', 'C273', 'C286')):
        before = page.evaluate('draws()[0]')
        page.locator('nav button').nth(i).click()
        page.locator('input').evaluate("""e=>{e.value=Number(e.min)+3.6;e.dispatchEvent(new Event('input'))}""")
        page.wait_for_function('n=>draws()[0]>n && draws()[1]>0', arg=before)
        assert uid in page.locator('#who').text_content()
    still(page)
    page.locator('#repeat').click()
    page.wait_for_function("Number(document.querySelector('input').value)>55.6")
    page.close()

    page = open_page('campo.html?replay=last')
    assert page.locator('#digest').text_content() == digest
    still(page)
    page.locator('#who').select_option('R67')
    assert 'R67' in page.locator('#reason').text_content()
    page.locator('#next').click()
    page.wait_for_function("document.getElementById('rail').value==='1'")
    page.locator('#prev').click()
    page.wait_for_function("document.getElementById('rail').value==='0'")
    page.locator('#rate').select_option('2')
    page.locator('#play').click()
    page.wait_for_function("Number(document.getElementById('rail').value)>=1")
    page.locator('#play').click()
    still(page)
    page.locator('#wide').click()
    assert page.locator('#who').input_value() == ''
    page.locator('#center').click()
    for bad in (True, False):
        text = sample.replace('Paseo', 'Otro') if bad else sample
        page.locator('#open').set_input_files(dict(name='local.json', mimeType='application/json', buffer=text.encode()))
        if bad:
            page.wait_for_function("document.getElementById('error').textContent.includes('huella')")
        else:
            page.wait_for_function("document.getElementById('range').textContent.includes('Archivo local')")
            assert page.locator('#digest').text_content() == digest
            still(page)
    page.close()
    assert not errors, errors
    print('Paseo y repetición · seis escenas, pausa, seguimiento, navegación y huella correctos')


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--webkit', action='store_true')
    args = cli.parse_args()
    with sync_playwright() as pw:
        browser = pw.webkit.launch() if args.webkit else pw.chromium.launch(channel='chromium', args=['--enable-gpu'])
        try:
            test(browser)
        finally:
            browser.close()
