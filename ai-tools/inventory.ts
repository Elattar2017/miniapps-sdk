import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { COMPONENT_SPECS as native } from '../src/schema/ComponentSpecs';
import { capabilities, events } from '../src/schema/screen-contract';
import { VALID_ACTION_TYPES, VALID_DEVICE_CAPABILITIES } from '../cli/commands/validate';
import {
  COMPONENT_SPECS as web,
  COMPONENT_CATEGORIES,
} from '../../web-frontend/apps/web/src/lib/component-specs';
import { ACTION_TYPES, sections } from '../../web-frontend/apps/web/src/lib/editor-catalog';
import { starterNames } from '../../web-frontend/apps/web/src/lib/screen-starters';

export const root = path.resolve(__dirname, '../..');
const files = (dir: string) =>
  fs
    .readdirSync(path.join(root, dir), { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.tsx?$/.test(file))
    .sort()
    .map((file) => dir + '/' + file.replaceAll('\\', '/'));
function visit(file: string, fn: (node: ts.Node) => void) {
  const source = ts.createSourceFile(
    file,
    fs.readFileSync(path.join(root, file), 'utf8'),
    ts.ScriptTarget.Latest,
    true,
  );
  function walk(node: ts.Node) {
    fn(node);
    ts.forEachChild(node, walk);
  }
  walk(source);
}
const quote = (node?: ts.Node) => (node && ts.isStringLiteralLike(node) ? node.text : undefined);
function property(obj: ts.Node | undefined, key: string) {
  if (!obj || !ts.isObjectLiteralExpression(obj)) return;
  const prop = obj.properties.find((p) => ts.isPropertyAssignment(p) && p.name.getText() === key);
  return prop && ts.isPropertyAssignment(prop) ? quote(prop.initializer) : undefined;
}

export type Route = { service: string; method: string; path: string };
function routes() {
  const output: Route[] = [];
  for (const [service, dir] of [
    ['platform', 'api/src'],
    ['operator', 'module-api'],
    ['identity', 'token-factory'],
  ]) {
    const base = 'miniapps-backend/apps/' + dir;
    const prefixes = new Map<string, string>();
    const imports = new Map<string, string>();
    const index = base + '/index.ts';
    visit(index, (node) => {
      if (ts.isImportDeclaration(node)) {
        const names = node.importClause?.namedBindings;
        if (names && ts.isNamedImports(names))
          for (const name of names.elements)
            imports.set(name.name.text, path.posix.join(base, quote(node.moduleSpecifier) + '.ts'));
      }
      if (ts.isCallExpression(node) && node.expression.getText() === 'app.register') {
        const prefix = property(node.arguments[1], 'prefix');
        const file = imports.get(node.arguments[0].getText());
        if (prefix && file && file.startsWith(base + '/')) prefixes.set(file, prefix);
      }
    });
    const routeFiles = files(base).filter((file) => file.endsWith('routes.ts') || file.includes('/routes/'));
    for (const file of new Set([index, ...routeFiles, ...prefixes.keys()]))
      visit(file, (node) => {
        if (service === 'operator' && file.includes('/routes/') && ts.isObjectLiteralExpression(node)) {
          const method = property(node, 'method'),
            url = property(node, 'url');
          if (method && url) output.push({ service, method, path: url });
        }
        if (!ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression)) return;
        const method = node.expression.name.text.toUpperCase();
        if (
          node.expression.expression.getText() !== 'app' ||
          !['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'HEAD', 'OPTIONS', 'ROUTE'].includes(method)
        )
          return;
        const url = quote(node.arguments[0]);
        if (!url || (file !== index && !prefixes.has(file)))
          throw new Error('Review AI route detection in ' + file);
        output.push({ service, method, path: ((prefixes.get(file) ?? '') + url).replace(/\/$/, '') || '/' });
      });
  }
  return output.sort((a, b) => (routeKey(a) < routeKey(b) ? -1 : 1));
}
export const routeKey = (r: Route) => r.service + ' ' + r.method + ' ' + r.path;
export const api = routes();
export const palette = new Set(COMPONENT_CATEGORIES.flatMap((group) => group.types));
export const actions = [...VALID_ACTION_TYPES].map((name) => ({
  name,
  editor: ACTION_TYPES.find((a) => a.value === name)?.label ?? null,
}));
export function union(name: string) {
  const values: string[] = [];
  visit('sdk/src/types/schema.types.ts', (node) => {
    if (ts.isTypeAliasDeclaration(node) && node.name.text === name && ts.isUnionTypeNode(node.type))
      for (const v of node.type.types)
        if (ts.isLiteralTypeNode(v) && ts.isStringLiteral(v.literal)) values.push(v.literal.text);
  });
  return values;
}
export function cases(file: string) {
  const values = new Set<string>();
  visit(file, (node) => {
    if (ts.isCaseClause(node) && ts.isStringLiteral(node.expression)) values.add(node.expression.text);
  });
  return values;
}
export function registrations() {
  const values: string[] = [];
  visit('sdk/src/components/SDKProvider.tsx', (node) => {
    if (
      ts.isVariableDeclaration(node) &&
      node.name.getText() === 'componentMap' &&
      node.initializer &&
      ts.isObjectLiteralExpression(node.initializer)
    )
      for (const p of node.initializer.properties)
        if (p.name) values.push(p.name.getText().replace(/['"]/g, ''));
  });
  return values;
}
function pages(base: string) {
  return files(base)
    .filter((f) => f.endsWith('/page.tsx'))
    .map((f) => f.slice(base.length, -9) || '/');
}
export const surfaces = {
  portal: pages('web-frontend/apps/web/src/app'),
  marketplace: pages('marketplace-frontend/src/app'),
  host: files('host-app/src/screens').map((file) => path.basename(file, '.tsx')),
  backend: api.map(routeKey),
  components: Object.keys(native),
  actions: actions.map((a) => a.name),
  events: [...events],
  validation: union('ValidationRuleType'),
  capabilities: [...capabilities],
  devices: [...VALID_DEVICE_CAPABILITIES],
  starters: Object.keys(starterNames),
  sections: Object.keys(sections),
};
export type Surface = keyof typeof surfaces;
export const coverage: Record<Surface, string[]> = {
  portal: [
    'find_features',
    'create_screen',
    'edit_screen',
    'validate_screen',
    'prepare_screen_save',
    'validate_module',
  ],
  marketplace: ['find_features', 'check_listing'],
  host: ['find_features', 'check_host'],
  backend: ['find_features', 'check_route', 'validate_module', 'prepare_screen_save', 'simulate_request'],
  components: ['describe_component', 'edit_screen', 'validate_screen', 'compare_plans'],
  actions: ['describe_action', 'plan_actions', 'validate_screen'],
  events: ['edit_screen', 'validate_screen'],
  validation: ['validate_screen'],
  capabilities: ['check_host'],
  devices: ['check_host'],
  starters: ['create_screen'],
  sections: ['edit_screen'],
};
export { web, native, starterNames, sections, events, capabilities };
