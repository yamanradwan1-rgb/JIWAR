import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { matchesGlob, relative, resolve, sep } from 'node:path';
import process from 'node:process';
import { URL, fileURLToPath } from 'node:url';
import ts from 'typescript';

const browser = /^(src\/|apps\/(guest|hotel|support|partner|[^/]+-web)\/)/;
const browserRuntime = /^(react|react-dom|lucide-react|react-router-dom)(\/|$)/;
const demo = /^src\/(fixtures\/|features\/(demo-controller\/|hotel-commerce\/(store|seed)\.ts$))/;
const shared = /^packages\/(contracts|api-client|ui|design-tokens|i18n)\//;
const local = (root, path) => relative(root, path).split(sep).join('/');

function collect(root, errors) {
  const files = new Set();
  for (const name of ['src', 'modules', 'apps', 'packages']) {
    if (!existsSync(resolve(root, name))) continue;
    for (const e of readdirSync(resolve(root, name), { recursive: true, withFileTypes: true })) {
      const path = local(root, resolve(e.parentPath, e.name));
      if (e.isSymbolicLink()) errors.push('unsupported link: ' + path);
      if (e.isFile()) files.add(path);
    }
  }
  return files;
}

function forbidden(from, to, external) {
  if (from.startsWith('packages/contracts/')) {
    return (external || !to.startsWith('packages/contracts/')) && 'contract depends on implementation';
  }
  const [root, name, layer] = from.split('/');
  if (browser.test(from) || shared.test(from)) {
    if (external) return !browserRuntime.test(to) && 'browser dependency not approved';
    if (shared.test(to)) return false;
    const owner = root === 'src' ? 'src/' : root + '/' + name + '/';
    return !to.startsWith(owner) && 'browser imports server or another composition';
  }
  if (!external && browser.test(to)) return 'server imports browser';
  if (!external && to.startsWith('modules/') && !from.startsWith('modules/' + to.split('/')[1] + '/')
    && !/^modules\/[^/]+\/index\.ts$/.test(to)) return 'private module import';
  if (root !== 'modules' || (layer !== 'domain' && layer !== 'application')) return false;
  if (!external && to.startsWith('packages/contracts/')) return false;
  const module = 'modules/' + name + '/';
  if (!external && to.startsWith(module + 'domain/')) return false;
  if (layer === 'application' && !external && (to.startsWith(module + 'application/')
    || (/^modules\/[^/]+\/index\.ts$/.test(to) && !to.startsWith(module)))) return false;
  return layer + ' depends on an outer layer';
}

function cycles(graph, errors) {
  const done = new Set();
  const active = new Set();
  function check(file) {
    if (active.has(file)) return errors.push('cycle: ' + [...active, file].join(' -> '));
    if (done.has(file)) return;
    active.add(file);
    for (const to of graph.get(file) ?? []) check(to);
    active.delete(file);
    done.add(file);
  }
  for (const file of graph.keys()) check(file);
}

function visitImports(from, source, record, errors, files) {
  const ast = ts.createSourceFile(from, source, ts.ScriptTarget.Latest, true);
  if (ast.parseDiagnostics.length) errors.push(from + ': parse error');
  function visit(node) {
    if (ts.isImportDeclaration(node)) record(node.moduleSpecifier, !!node.importClause?.isTypeOnly);
    if (ts.isExportDeclaration(node) && node.moduleSpecifier) record(node.moduleSpecifier, node.isTypeOnly);
    if (ts.isImportTypeNode(node)) record(node.argument.literal, true);
    if (ts.isImportEqualsDeclaration(node)) errors.push(from + ': unsupported import assignment');
    if (ts.isCallExpression(node)) {
      const callee = node.expression.getText(ast);
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword) record(node.arguments[0], false);
      if (callee === 'require') errors.push(from + ': unsupported require');
      if (callee.startsWith('import.meta.glob')) {
        if (from !== 'src/app/router.tsx' || callee !== 'import.meta.glob' || node.arguments.length !== 1
          || !ts.isStringLiteral(node.arguments[0]) || node.arguments[0].text !== '../features/*/index.tsx') {
          errors.push(from + ': unreviewed glob');
        } else {
          const targets = [...files].filter(x => matchesGlob(x, 'src/features/*/index.tsx'));
          if (!targets.length) errors.push(from + ': empty glob');
          for (const to of targets) record(ts.factory.createStringLiteral('@/' + to.slice(4)), false);
        }
      }
    }
    if (/^modules\/[^/]+\/domain\//.test(from) && ts.isIdentifier(node) && node.text === 'Date'
      && (ts.isNewExpression(node.parent) || ts.isPropertyAccessExpression(node.parent)
        || ts.isCallExpression(node.parent))) errors.push(from + ': inject clock instead of Date');
    if (/^modules\/[^/]+\/domain\//.test(from) && ts.isPropertyAccessExpression(node)
      && /^(?:globalThis\.)?(?:Math\.random|performance\.now|crypto\.(?:randomUUID|getRandomValues))$/.test(node.getText(ast))) {
      errors.push(from + ': inject clock or random input');
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
}

export function inspect(root, baseline) {
  const errors = [], legacy = new Set(), graph = new Map(), runtime = new Set();
  const files = collect(root, errors);
  if (new Set(baseline).size !== baseline.length) errors.push('duplicate legacy edges');
  const expected = new Set(baseline);
  const config = ts.readConfigFile(resolve(root, 'tsconfig.app.json'), ts.sys.readFile);
  if (config.error) throw Error('invalid tsconfig.app.json');
  const options = ts.convertCompilerOptionsFromJson(config.config.compilerOptions, root);
  if (options.errors.length) throw Error('unresolved compiler options');
  const cache = ts.createModuleResolutionCache(root, x => x, options.options);
  for (const from of [...files].sort()) {
    if (!/\.[cm]?[jt]sx?$/.test(from)) continue;
    const file = resolve(root, from);
    const edges = new Set();
    graph.set(from, edges);
    function record(spec, typeOnly) {
      if (!spec || !ts.isStringLiteralLike(spec)) return errors.push(from + ': nonliteral dependency');
      const name = spec.text;
      const resolved = ts.resolveModuleName(name, file, options.options, ts.sys, cache).resolvedModule;
      const css = name.endsWith('.css') && (name.startsWith('.') || name.startsWith('@/'));
      const alias = Object.keys(options.options.paths ?? {}).some(key => matchesGlob(name, key.replace('/*', '/**')));
      const external = !css && (resolved?.isExternalLibraryImport ?? (!alias && !/^(\.|@\/|\/)/.test(name)));
      if (!resolved && !css && !external) return errors.push(from + ': unresolved ' + name);
      const to = external ? name : local(root, css
        ? resolve(name.startsWith('@/') ? root + '/src' : file + '/..', name.replace(/^@\//, ''))
        : resolved.resolvedFileName);
      const key = from + ' -> ' + to;
      if (!external && !files.has(to)) return errors.push('outside managed roots: ' + key);
      const reason = forbidden(from, to, external);
      if (reason) errors.push(reason + ': ' + key);
      if (external) return;
      if (demo.test(to)) {
        const debt = (typeOnly ? 'type ' : 'runtime ') + key;
        legacy.add(debt);
        if (!expected.has(debt)) errors.push('new legacy edge: ' + debt);
      }
      edges.add(to);
      if (!typeOnly) runtime.add(key);
    }
    visitImports(from, readFileSync(file, 'utf8'), record, errors, files);
  }
  for (const debt of expected) if (!legacy.has(debt)) errors.push('stale legacy edge: ' + debt);
  cycles(graph, errors);
  const pairs = [...graph.values()].reduce((n, edges) => n + edges.size, 0);
  return { errors, pairs, runtime: runtime.size, sources: graph.size, legacy: [...legacy].sort() };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const baseline = JSON.parse(readFileSync(new URL('./legacy-edges.json', import.meta.url), 'utf8'));
  const { sources, pairs, runtime, legacy, errors } = inspect(process.cwd(), baseline);
  if (!sources || !pairs) errors.push('empty project graph');
  process.stdout.write(JSON.stringify({ sources, pairs, runtime, legacy: legacy.length, errors }, null, 2) + '\n');
  if (errors.length) process.exitCode = 1;
}
