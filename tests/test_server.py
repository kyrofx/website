"""Serve the generated pages at their public routes: python3 tests/test_server.py [port]."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sys
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1] / 'public' / 'portfolio'
PAGES = ['/projects', '/about', '/contact', '/ca/projects', '/ca/about', '/ca/contact']


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def translate_path(self, path):
        route = urlsplit(path).path
        if route in ['/', '/ca']:
            path = route.rstrip('/') + '/index.html'
        elif route in PAGES:
            path = route + '.html'
        return super().translate_path(path)


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 4173
    ThreadingHTTPServer(('127.0.0.1', port), partial(Handler, directory=str(ROOT))).serve_forever()
