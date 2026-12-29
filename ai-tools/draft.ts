import { verifySteps } from './actions';
import {
  validateNode,
  type ValidationIssue,
} from '../../miniapps-backend/apps/api/src/modules/developer/draft-rules';
import { z } from 'zod';
import { safeDraft, fieldModel } from '../src/schema/field-model';
import { inferredCapabilities, compatibilityIssue, sequence } from '../src/schema/screen-contract';
import { validateScreen, VALID_ACTION_TYPES } from '../cli/commands/validate';
import {
  accepts,
  createDefaultNode,
  normalizeActionConfig,
  placeNode,
  removeNode,
  schemaToTree,
  treeToSchema,
  updateNodeInTree,
  type TreeNode,
} from '../../web-frontend/apps/web/src/lib/screen-tree';
import { starterScreen, type Starter } from '../../web-frontend/apps/web/src/lib/screen-starters';
import { native, web, sections, palette, surfaces, events } from './inventory';

export type Data = Record<string, unknown>;
export const object = z.record(z.string(), z.unknown());
export const id = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[a-zA-Z0-9_-]+$/);
export class InputError extends Error {}
const isObject = (v: unknown): v is Data => !!v && typeof v === 'object' && !Array.isArray(v);
const children = ['children', 'then', 'else', 'template'];
const wrappers = ['column', 'row', 'card', 'scroll', 'safe_area_view'];

export function checkInput(value: unknown) {
  let budget = 15000;
  function inspect(value: unknown, depth: number) {
    if (depth > 48 || --budget < 0) throw new InputError('Input too large or deeply nested.');
    if (value && typeof value === 'object')
      for (const [key, child] of Object.entries(value)) {
        if (['__proto__', 'constructor', 'prototype', '_id'].includes(key))
          throw new InputError('Reserved key in input.');
        if (
          /^(authorization|cookie|access[_-]?token|refresh[_-]?token|private[_-]?key|api[_-]?key|client[_-]?secret|password|otp|one[_-]?time[_-]?code|verification[_-]?code|biometric[_-]?data|card[_-]?number|cvv|cvc|payment[_-]?token)$/i.test(
            key,
          )
        )
          throw new InputError('Remove credentials. Only synthetic drafts are supported.');
        inspect(child, depth + 1);
      }
  }
  inspect(value, 0);
  if (Buffer.byteLength(JSON.stringify(value)) > 512000) throw new InputError('Input exceeds 512 KB.');
}

export function unwrap(input: Data) {
  const draft = input.type === 'sdk-screen-export' ? input.schemaJson : input;
  if (!isObject(draft)) throw new InputError('Provide a screen or a screen export.');
  if (input.type === 'sdk-screen-export' && input.screenId !== draft.id)
    throw new InputError('Export screenId must match the draft ID.');
  if ([draft, input].some((s) => 'signature' in s || 'screenHashes' in s || 'signatureVersion' in s))
    throw new InputError('Provide an unsigned working draft.');
  return safeDraft(draft);
}

function structural(
  node: unknown,
  path: string,
  errors: string[],
  screen: Data,
  parent?: TreeNode,
  editing = false,
) {
  if (!isObject(node) || typeof node.type !== 'string' || !Object.hasOwn(native, node.type)) {
    errors.push(path + ' needs a known component type.');
    return;
  }
  const type = node.type;
  if (!accepts(parent, type)) errors.push(path + ' is not allowed in this slot.');
  if (!editing && type === 'stepper' && (!Array.isArray(node.children) || !node.children.length))
    errors.push(path + ' requires a step.');
  if (
    !editing &&
    type === 'conditional' &&
    !node.then &&
    !node.else &&
    !(Array.isArray(node.children) && node.children.length)
  )
    errors.push(path + ' requires at least one branch.');

  if (type === 'input' && fieldModel(node).secure)
    errors.push(path + ' masked input needs device qualification.');
  if ('children' in node && !Array.isArray(node.children)) errors.push(path + ' children must be an array.');
  if (node.id !== undefined && (typeof node.id !== 'string' || !node.id.trim()))
    errors.push(path + ' needs a string ID.');
  if (type === 'calendar' && Array.isArray(node.children) && node.children.length > 1)
    errors.push(path + ' allows one time slot template.');
  if (type === 'conditional' && node.then && Array.isArray(node.children) && node.children.length)
    errors.push(path + ' cannot mix children with an occupied then slot.');
  if (type === 'repeater' && node.template && Array.isArray(node.children) && node.children.length)
    errors.push(path + ' cannot mix children with an occupied template.');
  if (Array.isArray(node.children))
    node.children.forEach((child, i) =>
      structural(
        child,
        path + '/children/' + i,
        errors,
        screen,
        path === '/body' && wrappers.includes(type) ? undefined : (node as unknown as TreeNode),
        editing,
      ),
    );
  for (const slot of ['then', 'else', 'template'])
    if (node[slot] != null) {
      if (type !== (slot === 'template' ? 'repeater' : 'conditional'))
        errors.push(path + ' does not support ' + slot);
      structural(node[slot], path + '/' + slot, errors, screen, node as unknown as TreeNode, editing);
    }
  if (editing) return;
  for (const [key, value] of Object.entries(node))
    if (/^on[A-Z]/.test(key)) {
      if (
        !events.some((event) => event === key) ||
        ![...web[type].events, ...native[type].events].includes(key)
      )
        errors.push(path + ' unsupported event ' + key);
      verifySteps(value, errors, path + '/' + key, screen);
    }
}

export function analyze(input: Data, screens?: string[], supported?: string[]) {
  const draft = unwrap(input);
  const errors: string[] = [];
  structural(draft.body, '/body', errors, draft);
  if (
    typeof draft.id !== 'string' ||
    !draft.id.trim() ||
    typeof draft.title !== 'string' ||
    !draft.title.trim()
  )
    errors.push('A nonempty screen ID and title are required.');
  if (draft.onLoad !== undefined) verifySteps(draft.onLoad, errors, 'onLoad', draft);
  if (draft.actions !== undefined) {
    if (!isObject(draft.actions)) errors.push('Expected named action sequences.');
    else
      for (const [key, value] of Object.entries(draft.actions)) {
        if (!Array.isArray(value)) errors.push('Named actions must be arrays.');
        else verifySteps(value, errors, 'actions.' + key, draft);
      }
  }
  if (draft.validation !== undefined) {
    if (!isObject(draft.validation)) errors.push('Validation must map fields to rule lists.');
    else
      for (const [field, rules] of Object.entries(draft.validation)) {
        if (!Array.isArray(rules) || rules.some((r) => !r || !surfaces.validation.includes(r.rule)))
          errors.push('Unknown or malformed validation rule for ' + field);
      }
  }
  const name = typeof draft.id === 'string' ? draft.id : 'screen';
  const warnings: string[] = [];
  if (!errors.length) {
    const apiErrors: ValidationIssue[] = [],
      apiWarnings: ValidationIssue[] = [];
    validateNode(draft.body as Data, 'body', apiErrors, apiWarnings);
    errors.push(...apiErrors.map((issue) => issue.message));
    warnings.push(...apiWarnings.map((issue) => issue.message));
    const report = validateScreen(draft, name, screens ?? [name],supported);
    errors.push(...report.errors.map((issue) => issue.message));
    warnings.push(...report.warnings.map((issue) => issue.message));
  }
  const issue = compatibilityIssue(draft, supported);
  if (issue && !errors.some(error=>error.endsWith(issue))) errors.push(issue);
  return {
    valid: !errors.length,
    errors: [...new Set(errors)],
    warnings,
    requiredCapabilities: [
      ...new Set([
        ...(Array.isArray(draft.requiredCapabilities) ? draft.requiredCapabilities : []),
        ...inferredCapabilities(draft),
      ]),
    ],
  };
}

const path = z.string().regex(/^\/body(?:\/(?:children\/\d+|then|else|template))*$/);
const destination = {
  parent: path.default('/body'),
  index: z.number().int().nonnegative().optional(),
  branch: z.enum(['then', 'else']).optional(),
};
export const operations = z
  .array(
    z.discriminatedUnion('op', [
      z.strictObject({
        op: z.literal('insert'),
        component: z.string(),
        props: object.optional(),
        ...destination,
      }),
      z.strictObject({ op: z.literal('section'), name: z.string(), ...destination }),
      z.strictObject({ op: z.literal('move'), path, ...destination }),
      z.strictObject({ op: z.literal('update'), path, props: object }),
      z.strictObject({ op: z.literal('remove'), path }),
      z.strictObject({
        op: z.literal('configure'),
        settings: z.strictObject({
          title: z.string().min(1).optional(),
          header: object.optional(),
          validation: object.optional(),
          actions: object.optional(),
          dataSources: object.optional(),
          onLoad: z.array(object).optional(),
        }),
      }),
    ]),
  )
  .max(100);

function locate(tree: TreeNode[], path: string) {
  let current: unknown = { children: tree };
  for (const part of path.split('/').slice(2)) {
    if (!current || typeof current !== 'object' || !Object.hasOwn(current, part))
      throw new InputError('No node at ' + path);
    current = (current as Data)[part];
  }
  if (!isObject(current) || typeof current._id !== 'string')
    throw new InputError('Select a component below /body.');
  return current as unknown as TreeNode;
}

function patch(node: TreeNode, props: Data = {}) {
  for (const key of Object.keys(props)) {
    if (['type', 'props', ...children].includes(key))
      throw new InputError('Use tree operations to change structure.');
    if (
      !Object.hasOwn(web[node.type].props, key) &&
      !Object.hasOwn(native[node.type].props, key) &&
      ![
        'id',
        'style',
        'visible',
        'accessibilityLabel',
        'accessibilityHint',
        'accessibilityRole',
        'accessibilityLiveRegion',
        ...events,
      ].includes(key)
    )
      throw new InputError('Unsupported property ' + key);
  }
  const result = { ...node, ...props };
  if (result.type === 'input' && fieldModel(result).secure)
    throw new InputError('Masked input authoring requires device qualification.');
  return result;
}

function exportScreen(draft: Data, screens?:string[]) {
  // The editor includes undefined optional slots until its JSON export boundary.
  const clean: Data = JSON.parse(JSON.stringify(safeDraft(draft)));
  const report = analyze(clean,screens);
  return {
    draft: { type: 'sdk-screen-export', version: '1.0', screenId: clean.id, schemaJson: clean },
    preflight: report,
    saved: false,
  };
}
export function create(screenId: string, starter: Starter, title?: string) {
  const screen = starterScreen(screenId, starter);
  return exportScreen({ ...screen, title: title ?? screen.title });
}
export function edit(input: Data, ops: z.infer<typeof operations>,screens?:string[]) {
  const draft = unwrap(input);
  if (
    draft.schemaVersion !== 2 ||
    !isObject(draft.body) ||
    !wrappers.includes(String(draft.body.type)) ||
    !Array.isArray(draft.body.children)
  )
    throw new InputError('Editing needs a version 2 draft with a container body.');
  // Incomplete drafts must remain repairable, including empty branches and missing data sources.
  const errors: string[] = [];
  structural(draft.body, '/body', errors, draft, undefined, true);
  if (errors.length) throw new InputError(errors[0]);
  let tree = schemaToTree(draft.body.children);
  for (const op of ops) {
    if (op.op === 'configure') {
      Object.assign(draft, op.settings);
      continue;
    }
    if (op.op === 'remove') {
      tree = removeNode(tree, locate(tree, op.path)._id);
      continue;
    }
    if (op.op === 'update') {
      tree = updateNodeInTree(tree, locate(tree, op.path)._id, (node) => patch(node, op.props));
      continue;
    }
    const destination = op.parent === '/body' ? undefined : locate(tree, op.parent);
    let source: TreeNode | string;
    if (op.op === 'move') source = locate(tree, op.path)._id;
    else if (op.op === 'section') {
      if (!Object.hasOwn(sections, op.name)) throw new InputError('Unknown section.');
      source = schemaToTree([sections[op.name]])[0];
    } else {
      if (!palette.has(op.component)) throw new InputError('Component unavailable in the editor.');
      source = patch(createDefaultNode(op.component), op.props);
    }
    const result = placeNode(tree, source, destination?._id, op.index, op.branch);
    if (result.error) throw new InputError(result.error);
    tree = result.tree;
  }
  draft.body.children = treeToSchema(tree);
  if (draft.requiredCapabilities !== undefined && !Array.isArray(draft.requiredCapabilities))
    throw new InputError('Invalid required capabilities.');
  draft.requiredCapabilities = [
    ...new Set([...(draft.requiredCapabilities ?? []), ...inferredCapabilities(draft)]),
  ];
  return exportScreen(draft,screens);
}

export function plan(steps: Data[]) {
  const actions = steps.map((step) => normalizeActionConfig(step));
  if (actions.some((step) => !VALID_ACTION_TYPES.has(String(step.action))))
    throw new InputError('Unsupported action.');
  const screen = {
    id: 'plan',
    title: 'Actions',
    schemaVersion: 2,
    body: { type: 'button', label: 'Run', onPress: actions },
  };
  const errors: string[] = [];
  verifySteps(actions, errors, 'steps');
  if (errors.length) throw new InputError(errors.join(' '));
  const result = validateScreen(screen, 'plan', ['plan']);
  const preflight = {
    valid: result.valid,
    errors: result.errors.map((x) => x.message),
    warnings: result.warnings.map((x) => x.message),
  };
  return {
    actions,
    continuation: sequence(actions as { action: string }[]),
    preflight,
    executed: false,
    scope:
      'Standalone steps only. Validate the finished screen to check data sources and named action references.',
  };
}
