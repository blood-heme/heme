#!/usr/bin/env python3
"""Generate the platform entry points around an application's main()."""
from pathlib import Path
import re
import sys

root = Path(__file__).resolve().parent.parent
examples = [Path(sys.argv[1])] if len(sys.argv) > 1 else sorted((root / 'examples').glob('*/package.blood'))
template = (root / 'scripts/templates/host.blood').read_text()
for example in examples:
    folder = example.parent if example.name == 'package.blood' else example
    manifest = (folder / 'package.blood').read_text()
    package = re.search(r'name:\s*"([^"]+)"', manifest).group(1)
    output = folder / 'src/host.blood'
    text = template.replace('__PACKAGE__', package)
    if not output.exists() or output.read_text() != text:
        output.write_text(text)
