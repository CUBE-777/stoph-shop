"""CSP check (verification aid, not part of the shop). Needs: python3 + playwright + Chromium, and a build made with
   VITE_SUPABASE_URL=https://csp-test.supabase.co VITE_SUPABASE_ANON_KEY=test npm run build
Serves dist/ with the Content-Security-Policy taken from netlify.toml (the real one), mocks every Supabase / font request
in the browser, opens the main pages and fails if the browser reports ANY CSP violation. Run: python3 tests/csp-check.py"""
import http.server, json, os, re, socketserver, sys, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, 'dist')
toml = open(os.path.join(ROOT, 'netlify.toml'), encoding='utf-8').read()
m = re.search(r'^\s*Content-Security-Policy\s*=\s*"(.*)"\s*$', toml, re.M)
if not m:
    sys.exit('FAIL: no enforced Content-Security-Policy header in netlify.toml')
CSP = m.group(1)

class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=DIST, **k)
    def translate_path(self, path):
        p = super().translate_path(path)
        return p if os.path.exists(p) and os.path.isfile(p) else os.path.join(DIST, 'index.html')
    def end_headers(self):
        self.send_header('Content-Security-Policy', CSP)
        super().end_headers()
    def log_message(self, *a): pass

srv = socketserver.TCPServer(('127.0.0.1', 0), H); port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()

PNG = bytes.fromhex('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000001e221bc330000000049454e44ae426082')
PRODUCT = {'id': '11111111-1111-1111-1111-111111111111', 'slug': 'demo', 'name_ar': 'منتج', 'name_fr': 'Produit', 'description_ar': '', 'description_fr': '',
           'price': 100, 'sale_price': None, 'is_published': True, 'is_featured': True, 'is_available': True, 'category_id': None,
           'created_at': '2026-01-01T00:00:00Z', 'product_images': [{'path': '1111/a.webp', 'sort_order': 0, 'alt': 'x'}], 'product_variants': []}

def mock(route):
    u = route.request.url
    if 'fonts.googleapis.com' in u: return route.fulfill(status=200, content_type='text/css', body='')
    if 'fonts.gstatic.com' in u: return route.fulfill(status=200, content_type='font/woff2', body=b'')
    if '/storage/v1/object/public/' in u: return route.fulfill(status=200, content_type='image/png', body=PNG)
    if '/rest/v1/products' in u: return route.fulfill(status=200, content_type='application/json', body=json.dumps([PRODUCT]))
    if '/rest/v1/rpc/' in u: return route.fulfill(status=200, content_type='application/json', body='{}')
    if '/rest/v1/' in u: return route.fulfill(status=200, content_type='application/json', body='[]')
    if '/auth/v1/' in u: return route.fulfill(status=200, content_type='application/json', body='{}')
    return route.fulfill(status=404, body='')

PAGES = ['/', '/products', '/products/demo', '/cart', '/checkout', '/track', '/delivery', '/contact', '/favorites', '/admin']
bad = []
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context()
    ctx.route(re.compile(r'https://(csp-test\.supabase\.co|fonts\.googleapis\.com|fonts\.gstatic\.com)/.*'), mock)
    pg = ctx.new_page()
    pg.add_init_script("window.__csp=[];document.addEventListener('securitypolicyviolation',e=>window.__csp.push(e.violatedDirective+' '+e.blockedURI));")
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    for path in PAGES:
        pg.goto(f'http://127.0.0.1:{port}{path}', wait_until='networkidle')
        pg.wait_for_timeout(400)
        v = pg.evaluate('window.__csp')
        shown = pg.evaluate("document.getElementById('root').children.length")
        print(f'{path:18} rendered={bool(shown)} violations={v}')
        if v or not shown: bad.append((path, v, shown))
    # admin form previews use blob: URLs (URL.createObjectURL): they must be allowed
    r = pg.evaluate("""() => new Promise((res) => { const u = URL.createObjectURL(new Blob([Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), c => c.charCodeAt(0))], { type: 'image/png' }));
      const i = new Image(); i.onload = () => res('loaded'); i.onerror = () => res('blocked'); i.src = u; document.body.appendChild(i); })""")
    print('blob: image preview ->', r)
    if r != 'loaded': bad.append(('blob-preview', r, None))
    # negative control: a foreign image host and an inline script MUST be blocked (proves the policy is really enforced)
    neg = pg.evaluate("""() => new Promise((res) => { const i = new Image(); i.onload = () => res('loaded'); i.onerror = () => res('blocked'); i.src = 'https://evil.example/x.png'; document.body.appendChild(i); })""")
    inl = pg.evaluate("() => { window.__x = 0; const s = document.createElement('script'); s.textContent = 'window.__x = 1'; document.body.appendChild(s); return window.__x; }")
    print('control: foreign image ->', neg, '| inline script ran ->', bool(inl))
    if neg != 'blocked' or inl: bad.append(('control', neg, inl))
    print('page errors:', errs[:3])
    b.close()
print('CSP:', CSP[:90], '...')
print('RESULT:', 'FAIL' if bad else 'PASS', bad if bad else '')
sys.exit(1 if bad else 0)
