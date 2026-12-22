"""Packs the app into one file, dist/radio-serfer.html, that opens on a computer without hosting."""
from pathlib import Path
import base64, re
root = Path(__file__).parent
html = (root / 'index.html').read_text('utf-8')
icon = 'data:image/svg+xml;base64,' + base64.b64encode((root / 'icon.svg').read_bytes()).decode()
html = re.sub(r'<link rel="(manifest|apple-touch-icon)".*\n', '', html).replace('href="icon.svg"', f'href="{icon}"')
html = html.replace('<link rel="stylesheet" href="style.css">', '<style>\n' + (root / 'style.css').read_text('utf-8') + '</style>')
html = re.sub(r'<script src="([\w.]+)"></script>', lambda m: '<script>\n' + (root / m[1]).read_text('utf-8') + '</script>', html)
(root / 'dist').mkdir(exist_ok=True)
version = re.search(r'data-version="(\d+)"', html)[1]
(root / 'dist' / f'radio-serfer-v{version}.html').write_text(html, 'utf-8')
(root / 'dist' / 'radio-serfer.html').write_text(html, 'utf-8')
(root / 'version.json').write_text('{"version": %s}\n' % version)
print('version', version)
