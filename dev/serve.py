#!/usr/bin/env python3
"""Local dev server: python3 dev/serve.py [port]

Serves public/ and makes the /api functions work without Node: a small script
(dev/shim.js) is added to the page, which runs the real api/*.js files in the browser.
Their outside requests go through /__proxy here, because browsers block them (CORS).
Only listens on this computer.
"""
import http.server, os, subprocess, sys, urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 4173
SRC = ('/api/', '/lib/', '/public/js/', '/dev/shim.js')


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=os.path.join(ROOT, 'public'), **k)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def reply(self, status, ctype, body):
        self.send_response(status)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        url = urllib.parse.urlparse(self.path)
        if url.path in ('/', '/index.html'):
            with open(os.path.join(ROOT, 'public/index.html'), encoding='utf-8') as f:
                html = f.read()
            html = html.replace('<script type="module"', '<script type="module" src="/__src/dev/shim.js"></script>\n  <script type="module"', 1)
            return self.reply(200, 'text/html; charset=utf-8', html.encode())
        if url.path.startswith('/__src/'):
            rel = os.path.normpath(urllib.parse.unquote(url.path[len('/__src'):]))
            if not rel.startswith(SRC) or not rel.endswith('.js') or not os.path.isfile(ROOT + rel):
                return self.send_error(404)
            with open(ROOT + rel, 'rb') as f:
                return self.reply(200, 'text/javascript; charset=utf-8', f.read())
        if url.path == '/__proxy':
            # The custom header keeps other websites from using this as a proxy.
            target = urllib.parse.parse_qs(url.query).get('u', [''])[0]
            if self.headers.get('X-Dev-Proxy') != '1' or not target.startswith('https://'):
                return self.send_error(403)
            out = subprocess.run(['curl', '-sL', '--proto', '=https', '-m', '15', '-A', 'MorningBoard/1.0 (+dashboard widget)',
                                  '-w', '\n%{http_code}', '--', target], capture_output=True).stdout
            body, _, code = out.rpartition(b'\n')
            code = int(code or 0)
            return self.reply(code if code >= 200 else 502, 'text/plain; charset=utf-8', body)
        return super().do_GET()


print(f'Morning Board on http://localhost:{PORT}')
http.server.ThreadingHTTPServer(('127.0.0.1', PORT), Handler).serve_forever()
