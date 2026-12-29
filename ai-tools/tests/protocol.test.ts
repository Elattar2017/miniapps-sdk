import assert from 'node:assert/strict';
import test from 'node:test';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { surfaces } from '../inventory';

test('an MCP client can discover and call every tool from outside the workspace', async (t) => {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [path.resolve(__dirname, '../start.cjs'), 'serve'],
    cwd: path.parse(__dirname).root,
    stderr: 'pipe',
  });
  const client = new Client({ name: 'miniapps-acceptance', version: '1.0' });
  t.after(async () => client.close());
  await client.connect(transport);
  const { tools } = await client.listTools();
  const used = new Set<string>();
  async function run(name: string, args: Record<string, unknown>) {
    const result = await client.callTool({ name, arguments: args });
    assert.ok(!result.isError, JSON.stringify(result.content));
    assert.deepEqual(result.structuredContent, JSON.parse((result.content as { text: string }[])[0].text));
    used.add(name);
    return result.structuredContent as Record<string, any>;
  }
  for (const def of tools) {
    assert.equal(def.inputSchema.type, 'object');
    assert.equal(def.annotations?.readOnlyHint, true);
    assert.equal(def.annotations?.openWorldHint, false);
  }
  for (const [surface, names] of Object.entries(surfaces)) {
    const found: string[] = [];
    let offset = 0;
    do {
      const page = await run('find_features', { surface, offset });
      for (const item of page.items) {
        assert.ok(
          item.tools.length && item.tools.every((n: string) => tools.some((tool) => tool.name === n)),
        );
        found.push(item.name);
      }
      offset = page.next;
    } while (offset);
    assert.deepEqual(found, names);
  }
  for (const type of surfaces.components) {
    const component = await run('describe_component', { type });
    assert.equal(component.sdk.type, type);
    assert.equal(component.editor.type, type);
    assert.equal(component.insertable, true);
    if (component.insertable) assert.equal(component.example.type, type);
  }
  const { draft } = await run('create_screen', { starter: 'blank', screenId: 'home' });
  const edited = await run('edit_screen', {
    screen: draft,
    operations: [
      { op: 'section', name: 'Section heading' },
      {
        op: 'insert',
        component: 'input',
        props: { id: 'contact', label: 'Email', keyboardType: 'email-address' },
      },
      {
        op: 'insert',
        component: 'button',
        props: {
          label: 'Continue',
          onPress: [{ action: 'validate' }, { action: 'confirm', message: 'Proceed?' }],
        },
      },
      { op: 'configure', settings: { validation: { contact: [{ rule: 'email' }] } } },
      { op: 'move', path: '/body/children/1', index: 0 },
      { op: 'update', path: '/body/children/0', props: { label: 'Contact' } },
    ],
  });
  assert.equal(edited.preflight.valid, true, JSON.stringify(edited.preflight));
  assert.equal(edited.draft.schemaJson.body.children[0].label, 'Contact');
  assert.deepEqual(edited.draft.schemaJson.requiredCapabilities, ['fields.v2', 'actions.v2']);
  assert.ok((await run('validate_screen', { screen: edited.draft })).valid);
  assert.equal((await run('check_host', { screen: edited.draft, supported: [] })).compatible, false);
  assert.equal(
    (await run('check_host', { screen: edited.draft, supported: surfaces.capabilities })).compatible,
    true,
  );
  assert.equal(
    (
      await run('validate_module', {
        moduleExport: {
          type: 'sdk-module-export',
          module: { moduleId: 'com.example.app', version: '1.0.0', entryScreen: 'home' },
          screens: [edited.draft],
        },
      })
    ).valid,
    true,
  );
  const conflict = await run('prepare_screen_save', {
    mode: 'create',
    screen: draft,
    existing: [{ screenId: 'home' }, { screenId: 'home-copy' }],
  });
  assert.equal(conflict.suggestedScreenId, 'home-copy-2');
  assert.equal(conflict.saved, false);
  for (const action of surfaces.actions) {
    const description = await run('describe_action', { action });
    assert.equal(description.example.action, action);
    const compiled = await run('plan_actions', { steps: [description.example] });
    assert.equal(compiled.executed, false);
  }
  const planned = await run('plan_actions', {
    steps: [{ action: 'validate' }, { action: 'confirm' }, { action: 'api_submit', api: '/book' }],
  });
  assert.equal(planned.continuation[0].onValid[0].action, 'confirm');
  assert.equal(planned.executed, false);
  for (const status of [201, 401, 403, 503]) {
    const r = await run('simulate_request', { status });
    assert.equal(r.callback, status === 201 ? 'onSuccess' : 'onError');
  }
  assert.equal((await run('simulate_request', {})).ok, false);
  const plans = await run('compare_plans', {
    ids: ['plan-1', 'plan-1000'],
    query: '1000',
    category: 'Home',
    arabic: true,
  });
  assert.equal(plans.label, 'نتيجة واحدة');
  assert.equal(plans.selected.length, 2);
  const listing = await run('check_listing', {
    base: { name: 'old', description: null, icon: null, category: 'Home & work' },
    overrides: { name: 'new' },
  });
  assert.equal(listing.listing.name, 'new');
  assert.equal(listing.catalog, '/?category=Home+%26+work');
  assert.equal(listing.published, false);
  for (const route of surfaces.backend) {
    const [service, method, path] = route.split(' ');
    const r = await run('check_route', { service, method, path });
    assert.equal(r.registered, true, route);
    assert.equal(r.executed, false);
  }
  assert.deepEqual([...used].sort(), tools.map((t) => t.name).sort());
  const bad = await client.callTool({
    name: 'edit_screen',
    arguments: { screen: draft, operations: [], publish: true },
  });
  assert.equal(bad.isError, true);
  const sentinel = 'SYNTHETIC-PRIVATE-VALUE';
  const blocked = await client.callTool({
    name: 'validate_screen',
    arguments: { screen: { authorization: sentinel } },
  });
  assert.equal(blocked.isError, true);
  assert.ok(!JSON.stringify(blocked).includes(sentinel));
  assert.ok((await run('validate_screen', { screen: draft })).valid);
});
