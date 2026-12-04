import json, os, sys, threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright
from PIL import Image

ROOT = os.path.expanduser('~/workspace/makefun/space-exploration-entry')
CHROME = os.path.expanduser('~/workspace/nodaroo-afk/chrome-linux64/chrome')
shots = json.load(open(os.path.join(ROOT, 'shots.json')))

os.chdir(os.path.join(ROOT, 'game'))
srv = ThreadingHTTPServer(('127.0.0.1', 0), SimpleHTTPRequestHandler)
port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1280, 'height': 800})
    for s in shots:
        url = 'http://127.0.0.1:%d/index.html' % port + s['query']
        page.goto(url)
        page.wait_for_timeout(900)
        png = os.path.join('/tmp', s['name'].replace('.jpg', '.png'))
        page.screenshot(path=png)
        img = Image.open(png).convert('RGB')
        out = os.path.join(ROOT, 'screenshots', s['name'])
        for q in (88, 80, 72, 64, 55):
            img.save(out, 'JPEG', quality=q)
            if os.path.getsize(out) <= 262144:
                break
        print(s['name'], os.path.getsize(out))
    browser.close()
