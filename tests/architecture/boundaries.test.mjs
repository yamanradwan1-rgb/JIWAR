import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { inspect } from '../../tooling/architecture/boundaries.mjs';

const ui = 'src/guest.ts';
const api = 'apps/api/index.ts';
const domain = 'modules/stays/domain/check.ts';
const contract = 'packages/contracts/src/status.ts';
const files = {
  'tsconfig.app.json': JSON.stringify({ compilerOptions: { baseUrl: '.', paths: {
    '@/*': ['src/*'], '@service/*': ['modules/*'], '@dto/*': ['packages/contracts/src/*'],
  } } }),
  'src/fixtures/guest.ts': 'export const demo = 1;',
  [ui]: "export type { Status } from '@dto/status';",
  [contract]: "export type Status = 'done';",
  [api]: "import '../../modules/stays/index.ts';",
  'modules/stays/index.ts': "export { check } from './domain/check.ts';",
  [domain]: "import type { Status } from '../../../packages/contracts/src/status.ts'; export const check = (s: Status) => s === 'done';",
  'modules/stays/infrastructure/store.ts': '',
  'modules/other/domain/check.ts': '',
  'tooling/helper.ts': '',
};

function project(t, change, baseline = []) {
  const dir = mkdtempSync(join(tmpdir(), 'jiwar-graph-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [path, text] of Object.entries({ ...files, ...change })) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return inspect(dir, baseline);
}

test('API to public module, browser to DTO and domain to DTO only', t => {
  const result = project(t, {});
  assert.deepEqual(result.errors, []);
  assert.equal(result.pairs, 4);
  assert.equal(result.runtime, 2);
});

for (const [label, target, source, pattern] of [
  ['API deep link', api, "import '../../modules/stays/domain/check';", /private/],
  ['cross-module internals', domain, "import '../../other/domain/check';", /private/],
  ['alias', ui, "import '@service/stays';", /browser/],
  ['relative escape', ui, "import '../tooling/helper.ts';", /outside/],
  ['unresolved module alias', domain, "import '@service/missing';", /unresolved/],
  ['unknown relative target', ui, "import './typo';", /unresolved/],
  ['reexport', ui, "export * from '../modules/stays';", /browser/],
  ['type-only import', ui, "import type { X } from '../apps/api';", /browser/],
  ['import type expression', ui, "type X = import('../apps/api').Y;", /browser/],
  ['lazy chunk', ui, "void import('../modules/stays/index');", /browser/],
  ['unreviewed glob', ui, "import.meta.glob('../modules/*/index.ts');", /glob/],
  ['computed module', ui, "void import(folder + '/index');", /nonliteral/],
  ['CommonJS', ui, "require('../modules/stays');", /unsupported/],
  ['fixture', ui, "import '@/fixtures/guest';", /legacy/],
  ['node in browser', ui, "import fs from 'node:fs';", /browser/],
  ['server DTO', contract, "export * from '../../../modules/stays';", /contract/],
  ['domain to persistence', domain, "import '../infrastructure/store';", /domain/],
  ['domain to framework', domain, "import React from 'react';", /domain/],
  ['domain wall clock', domain, 'export const now = Date.now();', /clock/],
  ['self-loop', ui, "import './guest';", /cycle/],
  ['cycle through a type-only edge', domain, "type X = import('../index').Y;", /cycle/],
]) test('reject ' + label, t => {
  assert.match(project(t, { [target]: source }).errors.join('\n'), pattern);
});

test('legacy debt is enumerated by edge and cannot transfer to a new consumer', t => {
  const change = { [ui]: "import '@/fixtures/guest';" };
  const debt = project(t, change).legacy;
  assert.equal(debt.length, 1);
  assert.deepEqual(project(t, change, debt).errors, []);
  assert.match(project(t, { 'src/new.ts': change[ui] }, debt).errors.join('\n'), /legacy/);
  assert.match(project(t, {}, debt).errors.join('\n'), /stale/);
});

for (const name of ['guest-web', 'hotel-web', 'merchant-web', 'restaurant-web', 'hq-web']) {
  test(name + ' is a browser entry, never a server client', t => {
    const entry = 'apps/' + name + '/screen.tsx';
    const result = project(t, { [entry]: "import '../api/index';" });
    assert.match(result.errors.join('\n'), /browser/);
  });
}

test('guest, HQ and API are independent composition roots', t => {
  const result = project(t, {
    'apps/guest-web/index.tsx': `
      import '../../packages/database';
      import '../../modules/stays';
      void import('../hq-web');
    `,
    'apps/hq-web/index.tsx': 'export const data = 0;',
    'packages/database/index.ts': '',
    [api]: "import '../hq-web';",
  });
  assert.equal(result.errors.filter(x => x.includes('browser')).length, 4);
});

test('UI can use tokens; tokens cannot depend on API', t => {
  const uiUsesTokens = { 'packages/ui/index.tsx': "import '../design-tokens';" };
  const tokens = 'packages/design-tokens/index.ts';
  assert.deepEqual(project(t, { ...uiUsesTokens, [tokens]: '' }).errors, []);
  const result = project(t, { ...uiUsesTokens, [tokens]: "import '../../apps/api';" });
  assert.match(result.errors.join('\n'), /browser/);
});

for (const expr of ['Math.random()', 'performance.now()', 'new Date()', 'crypto.randomUUID()']) {
  test('inject nondeterministic inputs: ' + expr, t => {
    const result = project(t, { [domain]: 'export const check = () => ' + expr });
    assert.match(result.errors.join('\n'), /clock|random/);
  });
}
