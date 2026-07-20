"""One-shot Unicode cleaner for all currency-detection Python files."""
import os, sys
sys.stdout.reconfigure(encoding='utf-8')

REPLACEMENTS = [
    ('\u2014', '--'),   # em dash
    ('\u2013', '-'),    # en dash
    ('\u2026', '...'),  # ellipsis
    ('\u2248', '~='),   # approximately
    ('\u2192', '->'),   # right arrow
    ('\u00d7', 'x'),    # multiplication
    ('\u2265', '>='),   # >=
    ('\u2264', '<='),   # <=
    ('\u00b1', '+/-'),  # plus-minus
    ('\u00b0', 'deg'),  # degree
    ('\u20b9', 'Rs'),   # rupee
    ('\u2260', '!='),   # not equal
    ('\u221a', 'sqrt'), # sqrt
]

TARGET_DIR = os.path.dirname(__file__)
targets = [
    os.path.join(TARGET_DIR, 'currency-detection', 'train_model.py'),
    os.path.join(TARGET_DIR, 'currency-detection', 'data_prep.py'),
    os.path.join(TARGET_DIR, 'currency-detection', 'test_model.py'),
]

for fpath in targets:
    if not os.path.exists(fpath):
        print(f'SKIP (not found): {fpath}')
        continue
    txt = open(fpath, encoding='utf-8').read()
    for bad, good in REPLACEMENTS:
        txt = txt.replace(bad, good)
    # Catch-all: replace any remaining non-ASCII with '?'
    txt_ascii = ''.join(c if ord(c) <= 127 else '?' for c in txt)
    remaining = sum(1 for c in txt if ord(c) > 127)
    open(fpath, 'w', encoding='utf-8').write(txt_ascii)
    print(f'Cleaned {os.path.basename(fpath)}: {remaining} chars replaced')

print('All done.')
