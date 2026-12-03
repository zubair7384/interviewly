"""Static accessibility checks for the mockup pages (no browser needed).

Run: python3 docs/milestone-3/prototype/tools/check_a11y.py
Checks: page language and title, one h1, no skipped heading levels, a <main> landmark,
form fields with labels, buttons and links with a name, switches with state and label,
SVGs either hidden from screen readers or labelled, and duplicate ids.
It cannot judge reading order, focus order or meaning; those need a manual screen-reader pass.
"""
import glob
import os
import sys
from html.parser import HTMLParser

VOID = {'input', 'img', 'br', 'hr', 'meta', 'link', 'source', 'use', 'path', 'rect', 'circle', 'line', 'polyline'}


class Audit(HTMLParser):
    def __init__(self):
        super().__init__()
        self.stack, self.issues = [], []
        self.lang = self.title = False
        self.h1 = 0
        self.last_h = 0
        self.main = False
        self.ids = {}
        self.open_btn = None  # [attrs, text]
        self.open_a = None
        self.in_label = 0
        self.in_svg_hidden = 0

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'html' and a.get('lang'):
            self.lang = True
        if tag == 'title':
            self.title = True
        if tag == 'main':
            self.main = True
        if 'id' in a:
            self.ids[a['id']] = self.ids.get(a['id'], 0) + 1
        if tag in ('h1', 'h2', 'h3', 'h4', 'h5', 'h6'):
            lvl = int(tag[1])
            if lvl == 1:
                self.h1 += 1
            if self.last_h and lvl > self.last_h + 1:
                self.issues.append(f'heading jumps from h{self.last_h} to h{lvl}')
            self.last_h = lvl
        if tag == 'label':
            self.in_label += 1
        if tag in ('input', 'textarea', 'select') and a.get('type') != 'hidden':
            if not (self.in_label or a.get('aria-label') or a.get('aria-labelledby') or a.get('id')):
                self.issues.append(f'<{tag}> without a label')
        if tag == 'button':
            self.open_btn = [a, '']
        if tag == 'a':
            self.open_a = [a, '']
        if a.get('role') == 'switch':
            if 'aria-checked' not in a or not (a.get('aria-label') or a.get('aria-labelledby')):
                self.issues.append('switch without aria-checked or label')
        if tag == 'svg':
            hidden = a.get('aria-hidden') == 'true' or (a.get('role') == 'img' and a.get('aria-label'))
            inside_hidden = self.in_svg_hidden > 0
            if not hidden and not inside_hidden and a.get('style', '').find('position:absolute') == -1:
                self.issues.append('svg neither aria-hidden nor labelled')
            if a.get('aria-hidden') == 'true':
                self.in_svg_hidden += 1
            self.stack.append(('svg', a.get('aria-hidden') == 'true'))
            return
        if tag not in VOID:
            self.stack.append((tag, False))

    def handle_endtag(self, tag):
        if tag == 'label':
            self.in_label -= 1
        if tag == 'button' and self.open_btn:
            a, text = self.open_btn
            if not text.strip() and not a.get('aria-label'):
                self.issues.append('button without a name')
            self.open_btn = None
        if tag == 'a' and self.open_a:
            a, text = self.open_a
            if not text.strip() and not a.get('aria-label'):
                self.issues.append(f'link without text (href={a.get("href")})')
            self.open_a = None
        if tag == 'svg':
            while self.stack:
                t, hid = self.stack.pop()
                if t == 'svg':
                    if hid:
                        self.in_svg_hidden -= 1
                    break
            return
        if tag not in VOID:
            while self.stack:
                if self.stack.pop()[0] == tag:
                    break

    def handle_data(self, data):
        if self.open_btn:
            self.open_btn[1] += data
        if self.open_a:
            self.open_a[1] += data


def audit(path):
    p = Audit()
    p.feed(open(path, encoding='utf-8').read())
    issues = list(p.issues)
    if not p.lang:
        issues.append('missing lang on <html>')
    if not p.title:
        issues.append('missing <title>')
    if p.h1 != 1:
        issues.append(f'{p.h1} h1 elements (expected 1)')
    if not p.main:
        issues.append('no <main> landmark')
    issues += [f'duplicate id "{k}"' for k, v in p.ids.items() if v > 1]
    return issues


if __name__ == '__main__':
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    total = 0
    for f in sorted(glob.glob(os.path.join(here, '*.html'))):
        name = os.path.basename(f)
        if name == 'round-1.html':
            continue
        issues = audit(f)
        total += len(issues)
        print(f"{'OK  ' if not issues else 'FIX '} {name}" + ''.join(f'\n       - {i}' for i in sorted(set(issues))))
    print(f'\n{total} issue(s).')
    sys.exit(1 if total else 0)
