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
EVIDENCE = {
    'case_id', 'acceptance_version', 'profile', 'actor_scope', 'source_sha',
    'build_digest', 'seed_digest', 'schema_revision', 'environment', 'command',
    'observed', 'expected', 'first_outcome', 'reviewer',
    'private_evidence_reference', 'limitations',
}
MATRIX_WAVES = ('09–10 09 11 12 12 13 09 08 07+20 18 18 18 14 15 16 15 17 17 '
                '19 13 10+25 10 22 22 23 23 20+23 21').split()
MILESTONES = {
    'TWL': 'PRD:13.A + protocol:06-roadmap + protocol:10-verification',
    'DIN': 'protocol:10-verification',
}
JOURNEYS = {
    'A': ('W13', {'FR-04', 'FR-05', 'FR-06'}),
    'B': ('W19', {'FR-13', 'FR-14', 'FR-15', 'FR-16', 'FR-17', 'FR-18', 'FR-19'}),
    'C': ('W19', {'FR-10', 'FR-11', 'FR-12', 'FR-19'}),
    'D': ('W22', {'FR-23', 'FR-24'}),
    'E': ('W23', {'FR-25', 'FR-26'}),
}
AGGREGATIONS = ('count count duration duration ratio sum ratio breakdown breakdown count '
                'ratio ratio sum ratio ratio comparison ratio duration breakdown ratio breakdown').split()
# Change control for this draft, not an independent judgement about engineering prose.
# Functional recheck waves beyond the matrix minimum remain open to scheduling.
DRAFT = {
    'contract': 'ce739d01de1cc82d8dcc511f5a0f2436d9bf5110dc4768a5aeb6ef6b36df20a5',
    'functional': '24deadff5a00da2874f569211d3d1d5a3463b98ad45ccd86cbf16fe2a7882f03',
    'quality': '53df2ca057ba1dcb63b33c59aa698f6dec01acd0b4e78a19be344d7c24c9f2b4',
    'scenarios': '898a0776954c1fff6874310f6497cd4fd56086b1b25c2a5f06c142e4bf6bb217',
    'metrics': 'bccf00ea87b4f6e97ed47a09242b3495cd9c9e3c38989a0a3eaa7db46c591665',
}
WORD = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'


class Invalid(ValueError):
    """Reject any mismatch, including when Python is launched with -O."""


def check(ok, reason):
    if not ok:
        raise Invalid(reason)


def nonblank(value):
    return isinstance(value, str) and bool(value.strip())


def strings(value, *, empty=False):
    return (isinstance(value, list) and (empty or bool(value))
            and all(nonblank(x) for x in value) and len(set(value)) == len(value))


def verify_draft(data):
    for section, expected in DRAFT.items():
        content = data[section]
        if section == 'functional':
            content = [{k: v for k, v in row.items() if k != 'waves'} for row in content]
        encoded = json.dumps(content, ensure_ascii=False, sort_keys=True, separators=(',', ':'))
        check(sha256(encoded.encode()).hexdigest() == expected,
              'draft changed; review acceptance version and impact: ' + section)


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
    check(isinstance(c, dict) and set(c) == expected_fields, 'unrecognized contract field')
    check(c['scope'] == 'synthetic planning and verification; never a production configuration',
          'planning scope')
    check(c['version'] == 'acceptance-v1', 'criterion version')
    check(c['approval'] == 'UNVERIFIED' and c['tested_sha'] is None
          and c['evidence'] == [], 'planning is not execution')
    check(c['inputs'] == DOCX, 'unrecognized originals')
    check(c['defaultProfile'] == 'hotel' and set(c['profiles']) == set(PROFILES), 'profile set')
    check(strings(c['disabledForEveryProfile']) and set(c['disabledForEveryProfile']) == OFF,
          'unsafe capability')
    check(c['coverage'] == {
        'functional': 28, 'quality': 12, 'casesPerCard': CASES,
        'categories': {'core': 23, 'internal': 1, 'gifts': 2, 'external': 2},
        'scenarios': {'TWL': 18, 'DIN': 18, 'JRN': 5}, 'metrics': {'OP': 13, 'BIZ': 8},
    }, 'counts must not be redefined by the candidate')
    all_scopes = {'core', 'internal', 'cross-cutting', 'gifts', 'external'}
    for name, keys in [('exposureRules', all_scopes), ('stages', {'TWL', 'DIN', 'JRN'})]:
        check(isinstance(c[name], dict) and set(c[name]) == keys
              and all(nonblank(v) for v in c[name].values()), 'missing rule: ' + name)
    for name, (gift, external) in PROFILES.items():
        p = c['profiles'][name]
        check(set(p) == {'gifts', 'external', 'allow', 'exclude'}, 'unrecognized profile rule')
        check(p['gifts'] is gift and p['external'] is external, 'option switch')
        excluded = {k for k in ('gifts', 'external') if not p[k]}
        check(strings(p['allow']) and strings(p['exclude'], empty=True) and
              set(p['exclude']) == excluded and set(p['allow']) == all_scopes - excluded,
              'optional dependency leaked')
    check(strings(c['evidenceFields']) and set(c['evidenceFields']) == EVIDENCE,
          'missing evidence provenance')


def check_source(ref):
    if ref.startswith('protocol:'):
        stem = ref.removeprefix('protocol:')
        check(re.fullmatch(r'\d\d-[a-z-]+', stem) and (PROTOCOL / f'{stem}.md').is_file(),
              'unknown project source')
    else:
        check(re.fullmatch(r'(?:[1-9]|1\d|2[0-2]|6\.[1-4]|8\.[1-4]|9\.[1-5]|13\.[A-E]|15\.[1-8]|14:FR-(?:0[1-9]|1[0-9]|2[0-8]))', ref),
              'unknown PRD location')


def verify_sources(originals):
    matrix = (PROTOCOL / '05-requirements.md').read_text(encoding='utf-8')
    rows = [[part.strip() for part in line.split('|')[1:4]]
            for line in matrix.splitlines() if line.startswith('| FR-')]
    check(rows == originals['ar']['functional'], 'engineering matrix diverges from Arabic PRD')
    waves_by_row = [line.split('|')[4].strip() for line in matrix.splitlines()
                    if line.startswith('| FR-')]
    check(waves_by_row == MATRIX_WAVES, 'engineering wave minima changed')
    roadmap = (PROTOCOL / '06-roadmap.md').read_text(encoding='utf-8')
    waves = re.findall(r'^\| (W[0-9]{2}) \|', roadmap, re.MULTILINE)
    check(waves == ['W00', *sequence('W', 30)], 'roadmap wave IDs')
    studies = (PROTOCOL / 'plans/README.md').read_text(encoding='utf-8')
    entries = re.findall(r'^\| \[(S[0-9]{2})\]\((S[0-9]{2})\.md\)', studies, re.MULTILINE)
    check(entries == [(s, s) for s in sequence('S', 24)], 'study index IDs')
    check(all((PROTOCOL / 'plans' / f'{ref}.md').is_file() for ref, _ in entries),
          'study file missing')


def verify_reverse(cards, table):
    expected = []
    count = 0
    for study in sequence('S', 24):
        refs = [r['id'] for r in cards.values() if study in r['studies']]
        check(refs, 'unreferenced study: ' + study)
        expected.append(f"| [{study}](../plans/README.md) | {', '.join(refs)} | {len(refs)} |")
        count += len(refs)
    rows = [line for line in table.splitlines() if line.startswith('| [S')]
    check(rows == expected and count == 142, 'reverse study links')
    summary = f'{count} study-to-card associations for {len(cards)} unique cards.'
    rendered = [line for line in table.splitlines() if 'study-to-card associations' in line]
    check(len(rendered) == 1 and rendered[0].startswith(summary), 'study coverage summary')
    headings = re.findall(r'^\| ([0-9]{2})\. ', table, re.MULTILINE)
    check(headings == sequence('', 18), 'narrative study review headings')


def verify_cards(d, originals):
    f, q = d['functional'], d['quality']
    check(isinstance(f, list) and isinstance(q, list), 'card collections')
    for row in f + q:
        check(isinstance(row, dict) and all(strings(row[k])
              for k in ('source', 'facets', 'requires', 'waves', 'studies')),
              'card fields must be nonempty arrays of unique text')
    check([r['id'] for r in f] == sequence('FR-', 28), 'functional coverage')
    check([r['id'] for r in q] == sequence('NFR-', 12), 'quality coverage')
    check(Counter(r['scope'] for r in f) == d['contract']['coverage']['categories'], 'scope counts')
    for i, r in enumerate(f):
        f_id = r['id']
        scope = 'gifts' if i in (22, 23) else 'external' if i in (24, 25) else 'internal' if i == 27 else 'core'
        check(r['scope'] == scope and r['source'][0] == '14:' + f_id, 'functional origin or scope')
        minimum = {'W' + w for w in re.split('[+–]', MATRIX_WAVES[i])}
        check(minimum <= set(r['waves']), 'missing engineering wave: ' + f_id)
        check(set(r['original']) == {'label', 'criterion'} and
              all(set(v) == set(originals) for v in r['original'].values()), 'original shape')
        for lang, source in originals.items():
            doc_id, title, criterion = source['functional'][i]
            check(doc_id == f_id and title == r['original']['label'][lang]
                  and criterion == r['original']['criterion'][lang], 'changed original: ' + f_id)
    for i, r in enumerate(q):
        check(r['scope'] == 'cross-cutting' and nonblank(r['label']), 'quality scope')
        if i < 8:
            check(set(r['original']) == set(originals) and r['source'][0] == f'15.{i+1}' and all(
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
        check(nonblank(card['observe']), 'missing detail')
        direct = [r for r in card['source'] if r.startswith('14:')]
        check(direct == (['14:' + c_id] if c_id.startswith('FR-') else []), 'direct FR source')
        for ref in card['source']:
            check_source(ref)
        for name, valid in [('waves', allowed), ('requires', allowed), ('studies', tasks)]:
            values = card[name]
            check(set(values) <= valid,
                  'bad dependency: ' + c_id)
        check(max(card['requires']) < min(card['waves']), 'dependency order: ' + c_id)
        check(isinstance(card['cases'], dict) and set(card['cases']) == set(CASES), 'scenario classes: ' + c_id)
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
        check(r['scope'] == expected and strings(r['requirements']), 'journey scope or anchors')
        check(set(r['requirements']) <= set(cards), 'unknown linked requirement')
        check({cards[k]['scope'] for k in r['requirements']} <=
              {'core', 'cross-cutting', expected}, 'wrong optional dependency')
        if key.startswith('JRN-'):
            wave, anchors = JOURNEYS[key[-1]]
            check(r['wave'] == wave and r['source'] == 'PRD:13.' + key[-1]
                  and anchors <= set(r['requirements']), 'integrated journey source, anchors or gate')
        else:
            group, number = key.split('-')
            late_towel = int(number) in {10, 12, 14, 15, 17, 18}
            wave = 'W17' if group == 'DIN' else 'W13' if late_towel else 'W12'
            check(r['source'] == MILESTONES[group] and r['wave'] == wave,
                  'milestone source or first wave')
        check(all(nonblank(r[v]) for v in ['title', 'source', 'exercise', 'evidence']),
              'scenario incomplete')
    check(len({r['exercise'] for r in rows}) == len(rows), 'repeated exercise')


def verify_metrics(rows, originals):
    ids = sequence('OP-', 13) + sequence('BIZ-', 8)
    check([r['id'] for r in rows] == ids, 'metric coverage')
    for i, r in enumerate(rows):
        check(set(r) == {'id', 'source', 'label', 'unit', 'grain', 'calculation',
                         'requires', 'measure', 'denominator', 'unavailable', 'control'},
              'unexpected metric field')
        check(r['calculation'] == AGGREGATIONS[i], 'metric aggregation: ' + r['id'])
        check(r['source'] == (f'12:{i+1}' if i < 13 else f'18:{i-12}'), 'metric source')
        check(set(r['label']) == set(originals) and all(
            r['label'][lang] == doc['metrics'][i] for lang, doc in originals.items()), 'metric label')
        check(strings(r['requires']) and all(nonblank(r[k]) for k in
              ['measure', 'grain', 'unit', 'unavailable', 'control']), 'metric semantics')
        if r['calculation'] == 'ratio' or r['id'] in {'OP-08', 'BIZ-06'}:
            check(nonblank(r['denominator']), 'missing denominator')
        else:
            check(r['denominator'] is None, 'unexpected denominator')


def verify(data, originals, reverse):
    verify_contract(data['contract'])
    cards = verify_cards(data, originals)
    verify_reverse(cards, reverse)
    check(isinstance(data['metrics'], list) and isinstance(data['scenarios'], list),
          'scenario and metric collections')
    verify_scenarios(data['scenarios'], cards)
    verify_metrics(data['metrics'], originals)


def controls(data, originals, reverse):
    changes = [
        ('functional', 0, 'id', 'FR-02'), ('functional', 1, 'scope', 'external'),
        ('functional', 2, 'reviewer', data['functional'][2]['lead']),
        ('functional', 3, 'cases', {}), ('functional', 4, 'requires', ['W30']),
        ('functional', 5, 'studies', ['S99']), ('functional', 6, 'tested_sha', 'not-a-test'),
        ('functional', 12, 'requires', ['W09']), ('functional', 27, 'scope', 'core'),
        ('quality', 0, 'original', {'ar': 'غير مطابق', 'en': 'different'}),
        ('quality', 9, 'source', ['15']), ('scenarios', 0, 'requirements', ['FR-26']),
        ('scenarios', 18, 'requirements', ['FR-99']), ('scenarios', 40, 'scope', 'core'),
        ('functional', 0, 'source', ['14:FR-01', '14:FR-99']),
        ('functional', 1, 'facets', 'x'), ('functional', 3, 'waves', ['W30']),
        ('functional', 4, 'studies', ['S04']), ('functional', 8, 'waves', ['W07']),
        ('quality', 8, 'source', ['protocol:03-memory', '14:FR-00']),
        ('quality', 8, 'source', ['protocol:03-memory', '14:FR-01']),
        ('scenarios', 0, 'source', 'not-a-protocol:10-verification-Z'),
        ('scenarios', 18, 'source', 'protocol:10-verificationX'),
        ('scenarios', 0, 'wave', 'W13'), ('scenarios', 38, 'requirements', ['FR-21']),
        ('scenarios', 39, 'requirements', ['FR-01']), ('scenarios', 40, 'requirements', ['FR-25']),
        ('metrics', 2, 'calculation', 'count'), ('metrics', 2, 'denominator', 'count'),
        ('metrics', 7, 'denominator', None), ('metrics', 10, 'requires', 'text-only'),
        ('metrics', 9, 'requires', ['']),
        ('metrics', 4, 'denominator', None), ('metrics', 17, 'control', ''),
    ]
    for section, i, key, wrong in changes:
        bad = deepcopy(data)
        bad[section][i][key] = wrong
        try:
            verify(bad, originals, reverse)
        except Invalid:
            continue
        raise Invalid(f'undetected mutation {section}[{i}].{key}')
    bad_contracts = [
        ('stages', {}), ('stages', dict(data['contract']['stages'], TWL=' ')),
        ('exposureRules', dict(data['contract']['exposureRules'], core=' ')),
        ('evidenceFields', sorted(EVIDENCE - {'acceptance_version'})),
        ('evidenceFields', [*sorted(EVIDENCE), 'profile']),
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
    stale = (reverse.replace('NFR-09', 'NFR-08', 1),
             reverse.replace('[S24]', '[S25]'), reverse.replace('| 07. ', '| 08. '),
             reverse.replace('142 study-to-card', '143 study-to-card'),
             reverse.replace('40 unique cards', '41 unique cards'),
             reverse.replace('study-to-card associations', 'associations'),
             reverse + '\n142 study-to-card associations for 40 unique cards.\n')
    for table in stale:
        try:
            verify(data, originals, table)
        except Invalid:
            continue
        raise Invalid('undetected reverse lookup mutation')
    return len(changes) + len(bad_contracts) + len(PROFILES) + len(stale)


if __name__ == '__main__':
    inputs = {lang.lower(): extract(lang) for lang in DOCX}
    verify_sources(inputs)
    records = load()
    lookup = (HERE / 'study-coverage.md').read_text(encoding='utf-8')
    verify(records, inputs, lookup)
    verify_draft(records)
    # Mutations must fail the structural checks, not merely a revision digest.
    rejected = controls(records, inputs, lookup)
    print('Planning structure only: 28 FR, 12 NFR, 160 case expectations, '
          '41 scenarios, 21 metrics, 4 profiles, 142 study links; rejected', rejected, 'mutations.')
    print('Product acceptance: UNVERIFIED')
