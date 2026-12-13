"""Validate the versioned W01 contract, not the behavior of the application.

Python 3.11+ standard library. No writes or network calls. Only the pinned
originals may be parsed. Treat future PRD revisions as a reviewed migration.
"""
from collections import Counter
from copy import deepcopy
from hashlib import sha256
import json
from pathlib import Path
import re
from xml.etree import ElementTree
from zipfile import ZipFile

HERE = Path(__file__).resolve().parent
DOCS = HERE.parent.parent
PROTOCOL = HERE.parent
DOCX = {
    'AR': 'd74070658bbd5829b7e04f09b86556c1ae6e3f2e8f57198e3f12932845b1ddb6',
    'EN': '9bc84603efa7f0692c4ed9ace34dbf17121b8d5c12877dbe2134289552843624',
}
CASES = ['allow', 'deny', 'concurrent', 'recover']
LANES = {'prime', 'worker-1', 'worker-2'}
PROFILES = {'hotel': (False, False), 'hotel-gifts': (True, False),
            'hotel-external': (False, True), 'hotel-both': (True, True)}
OFF = {'livePms', 'livePos', 'payments', 'roomPosting',
       'messageDeliveryToRealPeople', 'customerDeployment'}
WORD = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'


class Invalid(ValueError):
    """Reject any mismatch, including when Python is launched with -O."""


def check(ok, reason):
    if not ok:
        raise Invalid(reason)


def unique_object(items):
    result = dict(items)
    check(len(result) == len(items), 'duplicate property')
    return result


def sequence(prefix, n, width=2):
    return [f'{prefix}{i:0{width}d}' for i in range(1, n + 1)]


def text(element):
    return ''.join(t.text or '' for t in element.iter(WORD + 't')).strip()


def extract(lang):
    path = DOCS / 'PRD & Investor Pitch Deck' / f'JIWAR-PRD-{lang}.docx'
    check(sha256(path.read_bytes()).hexdigest() == DOCX[lang], 'PRD revision changed')
    with ZipFile(path) as source:
        body = ElementTree.fromstring(source.read('word/document.xml')).find(WORD + 'body')
    lines, tables = [], []
    for node in body:
        if node.tag == WORD + 'p' and text(node):
            lines.append(text(node))
        elif node.tag == WORD + 'tbl':
            table = [[text(c) for c in r.findall(WORD + 'tc')] for r in node.findall(WORD + 'tr')]
            tables.append(table)
            lines.extend(' | '.join(row) for row in table)
    check((len(lines), len(tables), sum(map(len, tables))) == (269, 10, 109), 'DOCX structure')
    fr = [row for table in tables for row in table if re.fullmatch(r'FR-\d\d', row[0])]
    check([row[0] for row in fr] == sequence('FR-', 28), 'PRD functional IDs')
    return {
        'functional': fr,
        'quality': [s.lstrip('• ') for s in lines[204:212]],
        'metrics': [s.split(' | ')[0] for s in lines[147:160] + lines[235:243]],
    }


def load():
    names = ['contract', 'functional', 'quality', 'scenarios', 'metrics']
    return {key: json.loads((HERE / f'{key}-v1.json').read_text(encoding='utf-8'),
                            object_pairs_hook=unique_object) for key in names}


def verify_contract(c):
    expected_fields = {'version', 'scope', 'approval', 'tested_sha', 'evidence', 'inputs',
                       'coverage', 'defaultProfile', 'profiles', 'disabledForEveryProfile',
                       'exposureRules', 'stages', 'evidenceFields'}
    check(set(c) == expected_fields, 'unrecognized contract field')
    check(c['version'] == 'acceptance-v1', 'criterion version')
    check(c['approval'] == 'UNVERIFIED' and c['tested_sha'] is None
          and c['evidence'] == [], 'planning is not execution')
    check(c['inputs'] == DOCX, 'unrecognized originals')
    check(c['defaultProfile'] == 'hotel' and set(c['profiles']) == set(PROFILES), 'profile set')
    check(set(c['disabledForEveryProfile']) == OFF and
          len(c['disabledForEveryProfile']) == len(OFF), 'unsafe capability')
    check(c['coverage'] == {
        'functional': 28, 'quality': 12, 'casesPerCard': CASES,
        'categories': {'core': 23, 'internal': 1, 'gifts': 2, 'external': 2},
        'scenarios': {'TWL': 18, 'DIN': 18, 'JRN': 5}, 'metrics': {'OP': 13, 'BIZ': 8},
    }, 'counts must not be redefined by the candidate')
    all_scopes = {'core', 'internal', 'cross-cutting', 'gifts', 'external'}
    check(set(c['exposureRules']) == all_scopes, 'missing scope rule')
    for name, (gift, external) in PROFILES.items():
        p = c['profiles'][name]
        check(set(p) == {'gifts', 'external', 'allow', 'exclude'}, 'unrecognized profile rule')
        check(p['gifts'] is gift and p['external'] is external, 'option switch')
        excluded = {k for k in ('gifts', 'external') if not p[k]}
        check(len(p['exclude']) + len(p['allow']) == len(all_scopes) and
              set(p['exclude']) == excluded and set(p['allow']) == all_scopes - excluded,
              'optional dependency leaked')
    check({'reviewer', 'source_sha', 'first_outcome', 'build_digest', 'seed_digest',
           'case_id', 'schema_revision', 'private_evidence_reference'} <= set(c['evidenceFields']),
          'missing evidence provenance')


def check_source(ref):
    if ref.startswith('protocol:'):
        stem = ref.removeprefix('protocol:')
        check(re.fullmatch(r'\d\d-[a-z-]+', stem) and (PROTOCOL / f'{stem}.md').is_file(),
              'unknown project source')
    else:
        check(re.fullmatch(r'(?:[1-9]|1\d|2[0-2]|6\.[1-4]|8\.[1-4]|9\.[1-5]|13\.[A-E]|15\.[1-8]|14:FR-\d\d)', ref),
              'unknown PRD location')


def verify_sources(originals):
    matrix = (PROTOCOL / '05-requirements.md').read_text(encoding='utf-8')
    rows = [[part.strip() for part in line.split('|')[1:4]]
            for line in matrix.splitlines() if line.startswith('| FR-')]
    check(rows == originals['ar']['functional'], 'engineering matrix diverges from Arabic PRD')
    roadmap = (PROTOCOL / '06-roadmap.md').read_text(encoding='utf-8')
    waves = re.findall(r'^\| (W[0-9]{2}) \|', roadmap, re.MULTILINE)
    check(waves == ['W00', *sequence('W', 30)], 'roadmap wave IDs')
    studies = (PROTOCOL / 'plans/README.md').read_text(encoding='utf-8')
    entries = re.findall(r'^\| \[(S[0-9]{2})\]\((S[0-9]{2})\.md\)', studies, re.MULTILINE)
    check(entries == [(s, s) for s in sequence('S', 24)], 'study index IDs')
    check(all((PROTOCOL / 'plans' / f'{ref}.md').is_file() for ref, _ in entries),
          'study file missing')


def verify_cards(d, originals):
    f, q = d['functional'], d['quality']
    check([r['id'] for r in f] == sequence('FR-', 28), 'functional coverage')
    check([r['id'] for r in q] == sequence('NFR-', 12), 'quality coverage')
    check(Counter(r['scope'] for r in f) == d['contract']['coverage']['categories'], 'scope counts')
    for i, r in enumerate(f):
        f_id = r['id']
        scope = 'gifts' if i in (22, 23) else 'external' if i in (24, 25) else 'internal' if i == 27 else 'core'
        check(r['scope'] == scope and r['source'][0] == '14:' + f_id, 'functional origin or scope')
        for lang, source in originals.items():
            doc_id, title, criterion = source['functional'][i]
            check(doc_id == f_id and title == r['original']['label'][lang]
                  and criterion == r['original']['criterion'][lang], 'changed original: ' + f_id)
    for i, r in enumerate(q):
        check(r['scope'] == 'cross-cutting' and r['label'].strip(), 'quality scope')
        if i < 8:
            check(r['source'][0] == f'15.{i+1}' and all(
                r['original'][lang] == source['quality'][i] for lang, source in originals.items()),
                'quality origin')
        else:
            check('original' not in r and any(x.startswith('protocol:') for x in r['source']),
                  'do not invent PRD sections')
    allowed = {'W00', *sequence('W', 30)}
    tasks = set(sequence('S', 24))
    criteria = set()
    for card in f + q:
        c_id = card['id']
        check(card['lead'] in LANES and card['reviewer'] in LANES
              and card['lead'] != card['reviewer'], 'self-review: ' + c_id)
        expected = {'id', 'source', 'scope', 'waves', 'requires', 'studies', 'lead',
                    'reviewer', 'facets', 'cases', 'observe'}
        if c_id.startswith('NFR-'):
            expected.add('label')
        if c_id.startswith('FR-') or int(c_id.split('-')[1]) <= 8:
            expected.add('original')
        check(set(card) == expected, 'unexpected fields or approval on planning card')
        check(all(isinstance(x, str) and x.strip() for x in card['facets']), 'empty facet')
        check(card['source'] and card['facets'] and card['observe'].strip(), 'missing detail')
        for ref in card['source']:
            check_source(ref)
        for name, valid in [('waves', allowed), ('requires', allowed), ('studies', tasks)]:
            values = card[name]
            check(values and len(values) == len(set(values)) and set(values) <= valid,
                  'bad dependency: ' + c_id)
        check(max(card['requires']) < min(card['waves']), 'dependency order: ' + c_id)
        check(set(card['cases']) == set(CASES), 'scenario classes: ' + c_id)
        for value in card['cases'].values():
            check(isinstance(value, str) and len(value.strip()) >= 30 and value not in criteria,
                  'missing or repeated expectation: ' + c_id)
            criteria.add(value)
    check(('W13' in f[12]['requires']) and ('S24' in f[3]['studies']), 'service gate before dining')
    return {r['id']: r for r in f + q}


def verify_scenarios(rows, cards):
    order = sequence('TWL-', 18, 3) + sequence('DIN-', 18, 3) + ['JRN-' + x for x in 'ABCDE']
    check([r['id'] for r in rows] == order, 'journey and gate coverage')
    for r in rows:
        check(set(r) == {'id', 'scope', 'source', 'wave', 'requirements', 'title',
                         'exercise', 'evidence'}, 'unexpected scenario field')
        key = r['id']
        expected = {'JRN-D': 'gifts', 'JRN-E': 'external'}.get(key, 'core')
        check(r['scope'] == expected and r['requirements'], 'journey scope')
        check(set(r['requirements']) <= set(cards), 'unknown linked requirement')
        check({cards[k]['scope'] for k in r['requirements']} <=
              {'core', 'cross-cutting', expected}, 'wrong optional dependency')
        waves = {'TWL': {'W12', 'W13'}, 'DIN': {'W17'}, 'JRN': {'W13', 'W19', 'W22', 'W23'}}
        check(r['wave'] in waves[key[:3]], 'journey wave')
        if key.startswith('JRN-'):
            check(r['wave'] == dict(zip('ABCDE', ['W13', 'W19', 'W19', 'W22', 'W23']))[key[-1]]
                  and r['source'] == 'PRD:13.' + key[-1], 'integrated journey source or gate')
        else:
            check('protocol:10-verification' in r['source'], 'missing milestone reference')
        check(len(r['requirements']) == len(set(r['requirements'])), 'duplicate requirement link')
        check(all(r[v].strip() for v in ['title', 'source', 'exercise', 'evidence']), 'scenario incomplete')
    check(len({r['exercise'] for r in rows}) == len(rows), 'repeated exercise')


def verify_metrics(rows, originals):
    ids = sequence('OP-', 13) + sequence('BIZ-', 8)
    check([r['id'] for r in rows] == ids, 'metric coverage')
    for i, r in enumerate(rows):
        check(set(r) == {'id', 'source', 'label', 'unit', 'grain', 'calculation',
                         'requires', 'measure', 'denominator', 'unavailable', 'control'},
              'unexpected metric field')
        check(r['calculation'] in {'ratio', 'count', 'duration', 'breakdown', 'comparison', 'sum'},
              'metric aggregation')
        check(r['source'] == (f'12:{i+1}' if i < 13 else f'18:{i-12}'), 'metric source')
        check(all(r['label'][lang] == doc['metrics'][i] for lang, doc in originals.items()), 'metric label')
        check(r['requires'] and all(r[k].strip() for k in
              ['measure', 'grain', 'unit', 'unavailable', 'control']), 'metric semantics')
        if r['id'] in {'OP-05', 'OP-07', 'OP-11', 'OP-12', 'BIZ-01', 'BIZ-02', 'BIZ-04', 'BIZ-07'}:
            check(r['calculation'] == 'ratio' and r['denominator']
                  and r['denominator'].strip(), 'missing denominator')


def verify(data, originals):
    verify_contract(data['contract'])
    cards = verify_cards(data, originals)
    verify_scenarios(data['scenarios'], cards)
    verify_metrics(data['metrics'], originals)


def controls(data, originals):
    changes = [
        ('functional', 0, 'id', 'FR-02'), ('functional', 1, 'scope', 'external'),
        ('functional', 2, 'reviewer', data['functional'][2]['lead']),
        ('functional', 3, 'cases', {}), ('functional', 4, 'requires', ['W30']),
        ('functional', 5, 'studies', ['S99']), ('functional', 6, 'tested_sha', 'not-a-test'),
        ('functional', 12, 'requires', ['W09']), ('functional', 27, 'scope', 'core'),
        ('quality', 0, 'original', {'ar': 'غير مطابق', 'en': 'different'}),
        ('quality', 9, 'source', ['15']), ('scenarios', 0, 'requirements', ['FR-26']),
        ('scenarios', 18, 'requirements', ['FR-99']), ('scenarios', 40, 'scope', 'core'),
        ('metrics', 4, 'denominator', None), ('metrics', 17, 'control', ''),
    ]
    for section, i, key, wrong in changes:
        bad = deepcopy(data)
        bad[section][i][key] = wrong
        try:
            verify(bad, originals)
        except Invalid:
            continue
        raise Invalid(f'undetected mutation {section}[{i}].{key}')
    bad_contracts = [
        ('approval', 'PASS'), ('tested_sha', 'premature'), ('defaultProfile', 'hotel-external'),
        ('disabledForEveryProfile', sorted(OFF - {'roomPosting'})), ('billingEnabled', True),
    ]
    for key, value in bad_contracts:
        bad = deepcopy(data['contract'])
        bad[key] = value
        try:
            verify_contract(bad)
        except Invalid:
            continue
        raise Invalid(f'undetected mutation contract.{key}')
    for name in PROFILES:
        bad = deepcopy(data['contract'])
        bad['profiles'][name]['allow'].append('external')
        try:
            verify_contract(bad)
        except Invalid:
            continue
        raise Invalid(f'undetected profile mutation: {name}')
    return len(changes) + len(bad_contracts) + len(PROFILES)


if __name__ == '__main__':
    inputs = {lang.lower(): extract(lang) for lang in DOCX}
    verify_sources(inputs)
    records = load()
    verify(records, inputs)
    rejected = controls(records, inputs)
    print('Planning structure only: 28 FR, 12 NFR, 160 case expectations, '
          '41 scenarios, 21 metrics, 4 profiles; rejected', rejected, 'mutations.')
    print('Product acceptance: UNVERIFIED')
