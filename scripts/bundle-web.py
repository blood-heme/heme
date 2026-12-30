#!/usr/bin/env python3
"""Package the compiled module for opening locally or serving on any static host."""
import base64
import sys
from pathlib import Path

example = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / 'examples' / '01. Display Sprite'
output = example / 'build' / 'web'
module = base64.b64encode((output / 'demo.wasm').read_bytes()).decode('ascii')
png = base64.b64encode((example / 'assets' / 'sprite.png').read_bytes()).decode('ascii')
script = (example / 'hosts' / 'web.js').read_text()
html = (example / 'hosts' / 'index.html').read_text()
html = html.replace(
    '<script type="module" src="web.js"></script>',
    f'<script id="heme-wasm" type="application/wasm">{module}</script>\n'
    f'<script id="heme-png" type="application/octet-stream">{png}</script>\n'
    f'  <script type="module">\n{script}\n</script>',
)
(output / 'index.html').write_text(html)
