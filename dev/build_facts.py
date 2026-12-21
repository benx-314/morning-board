#!/usr/bin/env python3
"""Builds lib/factbank.js, the facts behind the "Fact of the day" widget.

    python3 dev/build_facts.py [cache-folder]

Reads Wikipedia's "Did you know" archive (text under CC BY-SA 4.0; every fact links to its
article), keeps short, striking, morning-friendly lines and writes them as a JS module.
Only needed to refresh the list, e.g. once a year. Goes slowly on purpose: Wikipedia limits
how fast it may be read.
"""
import json, os, re, subprocess, sys, time, urllib.parse
from datetime import date

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, '.factcache')
MONTHS = 'January February March April May June July August September October November December'.split()
KEEP = 14000

GRIM = re.compile(r"\b(rap(?:e|es|ed|ing|ist)|murder\w*|kill\w*|massacre\w*|suicid\w*|genocid\w*|holocaust|nazis?|tortur\w*|execut(?:ed|ion|ions)|behead\w*|sex\w*|porn\w*|incest\w*|molest\w*|pedophil\w*|paedophil\w*|lynch\w*|assassinat\w*|corpse\w*|terroris\w*|slave\w*|stillb\w*|hanged|concentration camp|abus\w*|prostitut\w*|brothel\w*|nud\w*|naked|penis\w*|vagina\w*|erotic\w*|abortion\w*|died|deaths?|dead|bomb\w*|fuck\w*|shit\w*|genital\w*|hitler|kidnap\w*|stabb\w*|shooting|crash\w*)\b", re.I)
# Lines that were only true the week they ran.
STALE = re.compile(r"\b((?:this|last|next|past|earlier this) (?:week|month|year|season|summer|winter|spring|fall|autumn)|yesterday|tomorrow|tonight|recently|upcoming|will be|will become|is set to|as of|currently)\b", re.I)
STRIKING = re.compile(r"\b(first|only|largest|smallest|oldest|longest|tallest|deepest|fastest|rarest|heaviest|biggest|never|despite|instead|because|once|million|billion|discovered|invented|survived|accidentally|without|than|although|even though|so that|named after|originally)\b", re.I)
DRY = re.compile(r"\b(elected|politician|politics|minister|parliament\w*|season|draft\w*|roster|leagues?|footballers?|baseman|quarterback|linebacker|teams?|nominated|legislat\w*|senat\w*|congress\w*|county|counties|bishops?|municipal\w*|colonel|battalions?|playoffs?|constituency|charted|peaked|soundtrack|seats?|mayor|governor|episcopal|diocese|divisions?|regiments?|coach\w*|NFL|NBA|MLB|NHL|WWE|single|gubernatorial|president|presidential|party|yards?|innings?|tournament)\b", re.I)


def ask(titles):
    q = urllib.parse.urlencode(dict(action='query', format='json', formatversion=2, prop='revisions', rvprop='content', rvslots='main', maxlag=5, titles='|'.join(titles)))
    for wait in (0, 30, 60, 120, 240):
        time.sleep(wait)
        raw = subprocess.run(['curl', '-s', '--compressed', '-m', '60', '-A', 'MorningBoard/1.0 (yearly archive read)', f'https://en.wikipedia.org/w/api.php?{q}'], capture_output=True).stdout
        try:
            data = json.loads(raw)
            if 'query' in data:
                return data['query']['pages']
        except ValueError:
            pass
        print('  told to slow down, waiting', flush=True)
    sys.exit('Wikipedia is not answering. Run this again later; finished months are kept.')


def plain(s):
    s = re.sub(r"<!--.*?-->|<ref.*?(?:</ref>|/>)", '', s)
    s = re.sub(r"''\s*\([^)]*\)\s*''|\([^)]*\b(?:pictured|shown|illustrated|depicted|featured)\b[^)]*\)", '', s, flags=re.I)
    s = re.sub(r"\{\{\s*(?:`s|'s)\s*\}\}", '’s', s)
    s = re.sub(r"\{\{\s*(?:'|`|-')\s*\}\}", '’', s)
    s = re.sub(r"\{\{\s*(?:nbsp|space|thinsp|snd|spaced ndash)\s*\}\}", ' ', s, flags=re.I)
    s = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r'\1', s)
    s = re.sub(r"'{2,}|<[^>]+>", '', s)
    for a, b in (('&nbsp;', ' '), ('&ndash;', '–'), ('&mdash;', '—'), ('&amp;', '&')):
        s = s.replace(a, b)
    s = re.sub(r'\s+', ' ', s)
    return re.sub(r' ([,.;?’])', r'\1', s).strip()


def facts(wikitext):
    for line in re.findall(r'^\*.*$', wikitext, re.M):
        body = re.search(r'\bthat\b\s*(.+)$', line)
        target = re.search(r"'''[^\[]*?\[\[:?([^\]|#]+)", line)
        if not body or not target:
            continue
        text = re.sub(r'^[\s,;:–—-]+', '', re.sub(r'\?.*$', '', plain(body.group(1)))).strip()
        # Unknown templates would leave gaps in the sentence, so those lines are skipped.
        if re.search(r'[{}\[\]|<>&]|\( ?\)', text) or not 45 <= len(text) <= 230 or STALE.search(text) or GRIM.search(text) or GRIM.search(target.group(1)):
            continue
        yield text, target.group(1).strip().replace('_', ' ')


os.makedirs(CACHE, exist_ok=True)
pages = [f'{y}/{m}' for y in range(2009, date.today().year) for m in MONTHS]
path = lambda p: os.path.join(CACHE, p.replace('/', '-') + '.txt')
todo = [p for p in pages if not os.path.exists(path(p))]
for i in range(0, len(todo), 6):
    for page in ask([f'Wikipedia:Did you know archive/{p}' for p in todo[i:i + 6]]):
        text = '' if 'missing' in page else page['revisions'][0]['slots']['main']['content']
        with open(path(page['title'].split('archive/')[1]), 'w', encoding='utf-8') as f:
            f.write(text)
    print(f'{min(i + 6, len(todo))}/{len(todo)} months', flush=True)
    time.sleep(5)

seen, bank = set(), []
for p in pages:
    with open(path(p), encoding='utf-8') as f:
        for text, title in facts(f.read()):
            if title not in seen:
                seen.add(title)
                score = len(STRIKING.findall(text)) - 1.5 * len(DRY.findall(text))
                bank.append((score, text, title))
total = len(bank)
bank = sorted(bank, key=lambda b: -b[0])[:KEEP]
bank.sort(key=lambda b: b[2])
with open(os.path.join(ROOT, 'lib/factbank.js'), 'w', encoding='utf-8') as f:
    f.write('// Made by dev/build_facts.py from Wikipedia\'s "Did you know" archive. Do not edit.\n'
            '// Text: Wikipedia contributors, CC BY-SA 4.0. Each entry is [fact, article title].\n'
            'export default [\n' + ',\n'.join(json.dumps([t, a], ensure_ascii=False) for _, t, a in bank) + ',\n];\n')
print(f'{len(bank)} of {total} facts kept, lowest score {min(b[0] for b in bank)}')
