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

# Download page on the site: a same-origin link with `download` saves the file instead of opening it.
down = root / 'download'
down.mkdir(exist_ok=True)
for old in down.glob('radio-serfer-v*.html'):
    old.unlink()
(down / f'radio-serfer-v{version}.html').write_text(html, 'utf-8')
(down / 'index.html').write_text(f'''<!DOCTYPE html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Скачать Радиосёрфер</title>
<style>body{{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;text-align:center;padding:24px;background:#1636c9;color:#fff;font:18px/1.5 system-ui,sans-serif}}h1{{font-size:36px;margin:0 0 8px}}p{{max-width:32em;margin:8px 0}}.b{{display:inline-block;margin:20px 0;padding:18px 32px;border-radius:40px;background:#ffd60a;color:#0c1238;font-weight:700;text-decoration:none}}a{{color:#fff}}</style></head>
<body><h1>Радиосёрфер для Windows</h1><p>Последняя версия: {version}</p>
<a class="b" href="radio-serfer-v{version}.html" download="radio-serfer-v{version}.html">Скачать версию {version}</a>
<p>Файл появится в папке «Загрузки». Откройте его двойным щелчком.</p><p>На телефоне скачивать не нужно: <a href="../">откройте сайт</a>.</p><p lang="en">Radio Surfer for Windows, in English too: press the yellow button, open the file from Downloads and press EN at the top.</p></body></html>
''', 'utf-8')
