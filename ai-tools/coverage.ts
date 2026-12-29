import { examples, actionInfo } from './actions';
import type { ActionType } from '../src/types/schema.types';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {
  VALID_COMPONENT_TYPES,
  CONTAINER_TYPES,
} from '../../miniapps-backend/apps/api/src/modules/developer/draft-rules';
import { ACTION_TYPES } from '../../web-frontend/apps/web/src/lib/editor-catalog';
import {
  surfaces,
  coverage,
  root,
  web,
  native,
  events,
  actions,
  palette,
  sections,
  registrations,
  cases,
  union,
  type Surface,
} from './inventory';
import { definitions } from './tools';

const snapshot = path.join(__dirname, 'reviewed.json');
const manifest = path.join(__dirname, 'tools.json');
const digest = (data: unknown) =>
  createHash('sha256').update(JSON.stringify(data)).digest('hex').slice(0, 24);
const compare = (label: string, a: string[], b: string[]) =>
  assert.deepEqual([...a].sort(), [...b].sort(), label);
const webRoot = 'web-frontend/apps/web/src';
export function parity() {
  const names = definitions.map((tool) => tool.name);
  const mapped = new Set(Object.values(coverage).flat());
  compare('Tool missing from feature map', names, [...mapped]);
  for (const [surface, values] of Object.entries(surfaces)) {
    assert.ok(values.length && coverage[surface as Surface].length, 'Empty feature group ' + surface);
    assert.equal(new Set(values).size, values.length, 'Duplicate feature in ' + surface);
  }
  compare('Portal catalog', surfaces.components, Object.keys(web));
  compare('Native registry', surfaces.components, registrations());
  compare('Backend catalog', surfaces.components, VALID_COMPONENT_TYPES);
  compare(
    'Backend containers',
    CONTAINER_TYPES,
    surfaces.components.filter((key) => web[key].hasChildren),
  );
  compare(
    'SDK containers',
    CONTAINER_TYPES,
    surfaces.components.filter((key) => native[key].children),
  );
  compare('Unreviewed palette exclusion', surfaces.components, [...palette]);
  compare('Action tool examples', surfaces.actions, Object.keys(examples));
  compare('SDK ActionType and CLI', surfaces.actions, union('ActionType'));
  compare('Runtime-only actions', surfaces.actions, [...ACTION_TYPES.map((a) => a.value), 'analytics']);
  const interactive = cases(webRoot + '/lib/interactive-preview.tsx');
  const canvas = cases(webRoot + '/lib/schema-renderer.tsx');
  const runtime = cases('sdk/src/components/ScreenRenderer.tsx');
  for (const type of surfaces.components) {
    assert.ok(interactive.has(type) && canvas.has(type), 'Missing preview for ' + type);
    for (const name of [...web[type].events, ...native[type].events])
      assert.ok(
        events.some((e) => e === name),
        'Missing serializer for ' + name,
      );
  }
  for (const name of surfaces.actions)
    assert.ok(interactive.has(name) && runtime.has(name), 'Missing handler for ' + name);
  const validation = cases('sdk/src/schema/ValidationEngine.ts');
  for (const rule of surfaces.validation) assert.ok(validation.has(rule), 'Missing validation rule ' + rule);
}

// Flag additions and changed implementations, even when no public name changed.
// The reviewed file contains names and digests only, never customer data or environment files.
export function inventory() {
  const result: Record<string, string> = {};
  for (const [surface, values] of Object.entries(surfaces)) {
    result['tools/' + surface] = coverage[surface as Surface].join(', ');
    for (const value of values) result[surface + '/' + value.replace(/^\//, '')] = 'covered';
  }
  for (const key of surfaces.components)
    result['components/' + key] = digest([web[key], native[key], palette.has(key)]);
  for (const action of actions)
    result['actions/' + action.name] =
      (action.editor ?? 'runtime only') + ' ' + digest(actionInfo(action.name as ActionType));
  for (const [name, value] of Object.entries(sections)) result['sections/' + name] = digest(value);
  for (const tool of definitions) result['schema/' + tool.name] = digest(tool);
  for (const dir of [
    'sdk/src',
    'sdk/cli',
    'sdk/native',
    'host-app/src',
    'host-app/ios/WeConnectApp',
    'host-app/android/app/src/main',
    webRoot,
    'marketplace-frontend/src',
    'miniapps-backend/apps/api/src',
    'miniapps-backend/apps/module-api',
    'miniapps-backend/apps/token-factory',
    'miniapps-backend/packages/shared/src',
    'web-frontend/packages/shared/src',
    'marketplace-frontend/packages/shared/src',
  ]) {
    for (const name of fs.readdirSync(path.join(root, dir), { encoding: 'utf8', recursive: true }).sort()) {
      if (
        !/\.(tsx?|jsx?|json|css|kt|swift|java|mm?|h|xml|plist)$/.test(name) ||
        /(^|[\\/])(node_modules|dist|__tests__|data|build)([\\/]|$)/.test(name)
      )
        continue;
      const file = dir + '/' + name.replaceAll('\\', '/');
      const absolute = path.join(root, file);
      if (fs.lstatSync(absolute).isFile())
        result[file] = digest(fs.readFileSync(absolute, 'utf8').replaceAll('\r\n', '\n'));
    }
  }
  for (const file of [
    'host-app/App.tsx',
    'host-app/index.js',
    'sdk/index.ts',
    'miniapps-backend/packages/db/prisma/schema.prisma',
  ])
    result[file] = digest(fs.readFileSync(path.join(root, file), 'utf8').replaceAll('\r\n', '\n'));
  return result;
}
export function changes(before: Record<string, string>, after: Record<string, string>) {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(
    (key) => before[key] !== after[key],
  );
}
export function check(record: boolean) {
  parity();
  const current = inventory();
  if (record) {
    fs.writeFileSync(snapshot, JSON.stringify(current, null, 2) + '\n');
    fs.writeFileSync(manifest, JSON.stringify(definitions, null, 2) + '\n');
  }
  assert.deepEqual(
    JSON.parse(fs.readFileSync(manifest, 'utf8')),
    JSON.parse(JSON.stringify(definitions)),
    'Tool definitions changed. Review and regenerate tools.json.',
  );
  const stale = changes(JSON.parse(fs.readFileSync(snapshot, 'utf8')), current);
  if (stale.length)
    throw new Error(
      'Review these changes for AI tool impact before updating the baseline.\n' + stale.join('\n'),
    );
  return {
    tools: definitions.length,
    counts: Object.fromEntries(Object.entries(surfaces).map(([k, v]) => [k, v.length])),
  };
}
