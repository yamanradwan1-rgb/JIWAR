// Read-only W00 snapshot. Run from the exported project root after npm ci.
import assert from 'node:assert/strict';
import console from 'node:console';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { posix as path } from 'node:path';
import ts from 'typescript';

const files = readdirSync('src', { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile())
  .map(entry => path.join(entry.parentPath.replaceAll('\\', '/'), entry.name)).sort();
const paths = new Set(files);
const globs = [];
const edges = [];
const issues = [];
const byFile = new Map();
const manifest = createHash('sha256');
const tsFiles = files.filter(f => /\.tsx?$/.test(f));
const config = ts.readConfigFile('tsconfig.app.json', ts.sys.readFile);
assert.deepEqual(config.config.compilerOptions.paths, { '@/*': ['./src/*'] });
assert.equal(config.config.compilerOptions.verbatimModuleSyntax, true);
assert.equal(ts.version, '5.9.3');

function resolveLocal(f, specifier) {
  const p = specifier.startsWith('@/')
    ? path.join('src', specifier.slice(2))
    : path.join(path.dirname(f), specifier);
  const candidates = ['', '.ts', '.tsx', '/index.ts', '/index.tsx']
    .map(ext => p + ext).filter(candidate => paths.has(candidate));
  if (candidates.length !== 1) issues.push({ f, specifier, candidates });
  return candidates[0];
}

function record(from, source, kind) {
  if (!source || !ts.isStringLiteralLike(source)) {
    issues.push({ f: from, reason: 'nonliteral module name' });
    return;
  }
  const specifier = source.text;
  const local = specifier.startsWith('.') || specifier.startsWith('@/');
  const to = local ? resolveLocal(from, specifier) : specifier;
  if (to) edges.push({ from, to, kind, local });
}

function glob(from, call) {
  const [arg] = call.arguments;
  if (call.arguments.length !== 1 || !ts.isStringLiteral(arg) ||
      arg.text !== '../features/*/index.tsx') {
    issues.push({ f: from, reason: 'unsupported Vite glob' });
    return;
  }
  const pattern = path.join(path.dirname(from), arg.text);
  const matches = files.filter(f => path.matchesGlob(f, pattern));
  assert(matches.length > 0);
  globs.push({ from, pattern, matches: matches.length });
  for (const to of matches) edges.push({ from, to, kind: 'glob', local: true });
}

function inspect(file) {
  const f = ts.createSourceFile(file, byFile.get(file), ts.ScriptTarget.Latest, true);
  if (f.parseDiagnostics.length) issues.push({ f: file, reason: 'parse failure' });
  function visit(node) {
    if (ts.isImportDeclaration(node)) {
      // verbatimModuleSyntax preserves a side-effectful empty named import if
      // every inline specifier, but not the whole declaration, is type-only.
      record(file, node.moduleSpecifier, node.importClause?.isTypeOnly ? 'types' : 'static');
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
      record(file, node.moduleSpecifier, node.isTypeOnly ? 'types' : 'reexport');
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      record(file, node.arguments[0], 'lazy');
    } else if (ts.isCallExpression(node) && node.expression.getText(f) === 'import.meta.glob') {
      glob(file, node);
    } else if (ts.isImportTypeNode(node) || ts.isImportEqualsDeclaration(node) ||
               (ts.isCallExpression(node) && node.expression.getText(f) === 'require')) {
      issues.push({ f: file, reason: 'unsupported module form' });
    }
    ts.forEachChild(node, visit);
  }
  visit(f);
}

// Exact reachability over this small, closed graph. Group mutually reachable
// vertices rather than reporting a separate cycle for every path around one.
function loops(links) {
  const out = new Map();
  for (const { from, to } of links) {
    if (!out.has(from)) out.set(from, new Set());
    out.get(from).add(to);
  }
  function reach(start) {
    const seen = new Set(out.get(start));
    for (const v of seen) for (const w of out.get(v) ?? []) seen.add(w);
    return seen;
  }
  const all = new Map([...out.keys()].map(v => [v, reach(v)]));
  const used = new Set();
  const groups = [];
  for (const [v, seen] of all) {
    if (!seen.has(v) || used.has(v)) continue;
    const group = [...seen].filter(w => all.get(w)?.has(v)).sort();
    for (const w of group) used.add(w);
    groups.push(group);
  }
  return groups;
}

const control = ['ab', 'bc', 'ca', 'da', 'ee'].map(([from, to]) => ({ from, to }));
assert.deepEqual(loops(control), [['a', 'b', 'c'], ['e']]);
assert.deepEqual(loops(control.slice(0, 2)), []);
for (const file of files) {
  const bytes = readFileSync(file);
  const hash = createHash('sha256').update(bytes).digest('hex');
  manifest.update(hash + '  ' + file + '\n');
  byFile.set(file, bytes.toString('utf8'));
}
const sourceHash = manifest.digest('hex');
assert.equal(sourceHash, '1244b1fb27a7dd913de20920b547481755413fcd90000915df7c46d7fd5384cb',
  'W00 input drift: restore the audited snapshot, do not certify a different tree');
for (const file of tsFiles) inspect(file);
const internal = edges.filter(e => e.local);
const runtime = internal.filter(e => e.kind !== 'types');
const eager = runtime.filter(e => e.kind !== 'lazy' && e.kind !== 'glob');
const consumers = predicate => [...new Set(runtime.filter(predicate).map(e => e.from))].sort();
const allTypes = edges.filter(e => e.kind === 'types').length;
const unique = rows => new Set(rows.map(e => e.from + ' -> ' + e.to)).size;
const report = {
  inputs: { files: files.length, tsFiles: tsFiles.length, manifest: sourceHash },
  globs,
  expandedReferences: {
    total: edges.length, types: allTypes, internal: internal.length,
    globMatches: runtime.filter(e => e.kind === 'glob').length,
    lazy: runtime.filter(e => e.kind === 'lazy').length,
    external: edges.length - internal.length,
    internalTypeOnly: internal.length - runtime.length,
  },
  distinctInternalPairs: { runtime: unique(runtime), eager: unique(eager), all: unique(internal) },
  cycles: { eager: loops(eager), runtime: loops(runtime), includingTypes: loops(internal) },
  directRuntimeConsumers: {
    fixtures: consumers(e => e.to.startsWith('src/fixtures/') && !e.from.startsWith('src/fixtures/')),
    commerceStore: consumers(e => e.to === 'src/features/hotel-commerce/store.ts'),
    demoController: consumers(e => e.to === 'src/features/demo-controller/index.tsx'),
  },
  tsOver300Lines: tsFiles.map(file => [file, byFile.get(file).trimEnd().split('\n').length])
    .filter(([, lines]) => lines > 300),
  issues,
};
console.log(JSON.stringify(report, null, 2));
assert.equal(globs.length, 1, 'the W00 router contains one lazy glob');
assert.equal(issues.length, 0, 'unsupported input: do not infer a clean graph');
