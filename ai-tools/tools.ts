import { regionView, readFailure } from '../src/schema/data-region';
import {handoffBranch} from '../src/schema/handoff';
import { examples, actionInfo } from './actions';
import type { ActionType } from '../src/types/schema.types';
import { z } from 'zod';
import {
  api,
  web,
  native,
  surfaces,
  coverage,
  actions,
  palette,
  sections,
  starterNames,
  type Surface,
} from './inventory';
import {
  availableScreenId,
  MODULE_ID_PATTERN,
  SEMVER_PATTERN,
} from '../../miniapps-backend/apps/api/src/modules/developer/draft-rules';
import {
  analyze,
  unwrap,
  create,
  edit,
  plan,
  checkInput,
  id,
  InputError,
  object,
  operations,
  type Data,
} from './draft';
import { accepts, createDefaultNode, treeToSchema } from '../../web-frontend/apps/web/src/lib/screen-tree';
import { sampleInbox, samplePlans, type Starter } from '../../web-frontend/apps/web/src/lib/screen-starters';
import { previewRequest } from '../../web-frontend/apps/web/src/lib/preview-request';
import { choices, filterChoices, resultCount } from '../src/schema/comparison';
import { compatibilityIssue, inferredCapabilities } from '../src/schema/screen-contract';
import { listing } from '../../miniapps-backend/apps/api/src/modules/listing';
import { catalogLink } from '../../marketplace-frontend/src/lib/catalog-link';

const names = <T extends string>(keys: T[]) => z.enum(keys as [T, ...T[]]);
const keys = Object.keys(surfaces) as Surface[];
const toolsByName = new Map<
  string,
  { description: string; schema: z.ZodType; run: (args: unknown) => unknown }
>();
function tool<S extends z.ZodRawShape>(
  name: string,
  description: string,
  shape: S,
  handle: (args: z.output<z.ZodObject<S, z.core.$strict>>) => unknown,
) {
  const schema = z.strictObject(shape);
  if (toolsByName.has(name)) throw new Error('Duplicate tool ' + name);
  toolsByName.set(name, {
    description,
    schema,
    run(args) {
      const parsed = schema.safeParse(args);
      if (!parsed.success)
        throw new InputError(
          'Invalid arguments at ' +
            parsed.error.issues
              .map((i) => i.path.join('.') || 'root')
              .slice(0, 5)
              .join(', '),
        );
      return handle(parsed.data);
    },
  });
}
const screen = object.describe('Unsigned schema or sdk-screen-export. Supply synthetic data only.');
tool(
  'find_features',
  'Discover app pages, native screens, APIs, components, actions, events, validation, capabilities and starters. Returns matching tools and runtime-only exclusions.',
  {
    surface: names(keys).optional(),
    query: z.string().max(120).default(''),
    offset: z.number().int().min(0).default(0),
  },
  ({ surface, query, offset }) => {
    const items = (surface ? [surface] : keys)
      .flatMap((group) =>
        surfaces[group].map((name) => ({
          surface: group,
          name,
          tools: coverage[group],
          ...(group === 'components'
            ? { insertable: palette.has(name), label: web[name].label, category: web[name].category }
            : {}),
          ...(group === 'actions' ? { editor: actions.find((a) => a.name === name)?.editor } : {}),
        })),
      )
      .filter((item) =>
        [item.name, item.surface, item.surface==='starters' && starterNames[item.name as Starter],
          item.surface === 'actions' && (item.name==='share_link'?'share link URL copy sheet':item.name==='call'?'call dial phone number telephone copy':item.name==='open_directions'?'open directions maps location coordinates copy':item.name === 'checkout' ? 'payment purchase pay checkout host transaction' : item.name === 'verify_identity' ? 'verification sign in sign-in biometric OTP one time code authentication' : item.name === 'update_state' ? 'undo snackbar reversible local change' :
            item.name === 'show_toast' ? 'snackbar temporary feedback' : ''),
          item.surface === 'components' && ({
            row: 'receipt price summary subtotal fees discount total identity row profile contact account user status avatar',
            image: 'avatar profile photo initials identity row image gallery viewer full screen zoom aspect ratio fallback photo',
            carousel: 'image gallery viewer thumbnails pager carousel swipe gallery manual pages slides previous next',
            inline_banner: 'persistent notice connection error retry feedback snackbar undo',
            bottom_sheet: 'action menu overflow contextual menu action dialog modal cancel dismiss',
            button: 'icon button icon-only floating action button fab extended fab',
            stack: 'overlap overlay layers offer banner',
            stack_layer: 'anchor gradient decoration overlay layer',
            data_region: 'receipt price summary checkout loading empty error offline retry refresh stale data states',
            action_bar: 'sticky action bar pinned footer top toolbar fixed bottom checkout',
            form: 'form container scoped validation submit button',
            messages:'messages chat messaging conversation thread composer unread delivery support attachments retry reconnect',
            payment_result:'payment result checkout transaction pending success failure cancellation retry reconcile',
            document_viewer: 'PDF document viewer reader accessible text statement share download expiry',
            media_player: 'video audio player playback transcript captions webvtt poster lesson',
            code_display: 'QR barcode display Code 128 loyalty pass membership ticket expiry alternative identifier',
            location_picker: 'map location picker address search branches branch finder pins coordinates latitude longitude foreground GPS',
            signature_capture: 'signature capture sign consent review delivery approval accessible alternative',
            file_upload: 'attachment picker file upload transfer document PDF JPEG PNG',
            slider: 'slider volume percentage adjustable drag numeric commit',
            range_selector: 'range selector price filter minimum maximum slider interval',
            quantity_selector: 'quantity selector stock cart counter plus minus increment decrease increase units',
            input: 'delivery address form suggestions city lookup autocomplete number field decimal currency field money amount phone field telephone prefix text area textarea multiline maxLength',
            repeater: 'receipt price summary line items timeline and status tracker order tracking event history',
            conditional: 'timeline and status tracker current event next step',
            collection_view: 'notification inbox read unread grouped mark as read push alerts event history long timeline and status tracker adaptive list and detail split view tablet grid directory searchable list sorting filters',
            segmented_control: 'segmented control time period week month year local view selector single choice',
            text: 'formatted text rich text links paragraphs bold italic bullet numbered list rating display read only score',
            radio_group: 'rating input stars review feedback score radio button single choice',
            switch: 'boolean toggle',
            select: 'searchable multi-select multiple choices',
          } as Record<string,string>)[item.name], 'label' in item && item.label, 'category' in item && item.category]
          .join(' ')
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
      );
    return {
      total: items.length,
      items: items.slice(offset, offset + 50),
      next: offset + 50 < items.length ? offset + 50 : null,
    };
  },
);
tool(
  'describe_component',
  'Return actual native and editor definitions, default node, valid parents and insertion policy. Review both definitions for legacy differences.',
  {
    type: names(surfaces.components),
  },
  ({ type }) => ({
    ...(type === 'segmented_control' ? {
      usage: 'Bind a single local period or view to bind or id. Supply two or more labelled options with unique string values. Optional initialValue must be enabled and never replaces saved state. onChange receives $event.value. Use tabs for navigation. Long labels reflow into a list.',
    } : {}),
    ...(type === 'text' ? {
      usage:'Use Formatted text or add blocks to text with a plain fallback value. Each kind is paragraph, bullet or numbered with spans of literal text and optional bold, italic and link. A link is a named action containing only one navigate with a fixed local screen and no params. Never use markup, URLs, onPress or truncation in blocks. Validate with the module screen IDs. The Rating display section is read-only text bound to $state.rating on a 0–5 scale. Adjust its expression to match the saved key and maximum.',
    } : {}),
    ...(type === 'radio_group' ? {
      usage:'Use Rating input for an editable 0–5 score, or Rating display for read-only Text. In rating mode use increasing string scores from 0 to 10 and accessible labels. Enable showStars and allowClear as needed. The string 0 is answered and clearing emits an empty string. Match the display state key and scale to the input.',
    } : {}),
    ...(type === 'slider' || type === 'range_selector' ? {
      usage:'Set minValue, maxValue, increment, unit and optional startValue. Range selector also accepts endValue. Use aligned values. State and $event.value are a number for slider or ordered [lower,upper] for range_selector. Use onChange for live preview and onCommit for work after a completed edit.',
    } : {}),
    ...(type === 'messages' ? {
      usage:'Insert Support conversation. Set threadId to a host-authorized static alias. Requires messaging.v1. Enable allowAttachments only with attachments.v1. Never place message history, drafts or user identifiers in the schema.',
    } : {}),
    ...(type === 'payment_result' ? {
      usage:'Use Checkout and result on the checkout screen. Never supply a status, payment details, reference or amount. Only the host can verify the payment. Pending payments offer Check status.',
    } : {}),
    ...(type === 'document_viewer' ? {
      usage:'Insert Statement reader and configure a no-cache GET named document returning an opaque reference, contentType (application/pdf or text/plain) and Unix expiresAt in milliseconds. Requires documentViewer.v1. Host supplies accessible text. Sharing and downloads need separate host authorization and explicit opt-in. Never embed URLs, bytes or real documents.',
    } : {}),
    ...(type === 'media_player' ? {
      usage:'Use Captioned video or Audio lesson. Replace sample URLs with host-approved HTTPS media. Provide a transcript for audio, a transcript or WebVTT captions and two-letter captionLanguage for video. Playback requires mediaPlayer.v1. Use onComplete and onError. No autoplay.',
    } : {}),
    ...(type === 'code_display' ? {
      usage:'Insert Loyalty pass or code_display. Configure a no-cache GET named pass. Bind valueField to a printable ASCII string (qr up to 128, code-128 up to 16) and expiryField to Unix milliseconds. Only set fallbackField for a separate permitted identifier. Refresh reloads the source. Never embed a real token. Check expiry and redemption on the server.',
    } : {}),
    ...(type === 'signature_capture' ? {
      usage:'Use Delivery signature. Set consentText and change consentId on every revision. Requires signatureCapture.v1 and an approved accessible alternative. Submit the completed receipt via $state.signature. Never provide signature images, names or strokes.',
    } : {}),
    ...(type === 'location_picker' ? {
      usage:'Branch finder returns a place ID. Replace sample places with 1–50 unique id, name, address, latitude and longitude entries. Enable allowCoordinates for manual entry or pin drops and optionally useCurrentLocation for user-confirmed foreground access. Coordinate results contain latitude and longitude. Maps and device location require separate host providers. Search works offline.',
    } : {}),
    ...(type === 'quantity_selector' ? {
      usage:'Use quantity_selector for integer counts. Set minValue, maxValue and a positive increment. Set stockBinding to an independent $state.stock or $data.product.available path. Missing stock blocks entry. Use bind or id for numeric state and $event.value for changes. Use stepper for multi-step navigation.',
    } : {}),
    ...(type === 'input' ? {
      usage:'Use create_screen with starter address for country-specific delivery forms. Plain input suggestionsSource names a static approved GET array of strings. Keep manual entry available. Replace sample GET and POST paths. Insert Number field, Currency field or Phone field. Set inputFormat to number, currency or phone. Number saves a decimal string, phone preserves + and zeros, and currency saves {currency,minorUnits:string,scale}. Set currencyCode and fractionDigits explicitly. Use minValue and maxValue in major units. Use a direct $state.id expression for api_submit. Incomplete input saves null and blocks validation.',
    } : {}),
    ...(type === 'row' ? {
      usage:'For a receipt use the Receipt and price summary or Receipt with action section with a receipt GET. Display trusted formatted totals without arithmetic. Use the Identity row section for a profile, contact or account. Bind the image alt and visible name to the same name, and customize the subtitle and status badge.',
    } : {}),
    ...(type === 'image' ? {
      usage:'Use Avatar or Identity row sections. For avatar true set alt to the full name, an optional photo source, avatarSize 32–120, and avatarFallback icon or initials. Avatars are square. For ordinary images set aspectRatio like 16:9 without a fixed height. Supply a fallbackSource and descriptive alt text. Set zoomable for full-screen viewing without onPress. Use the Image gallery section for multiple photos.',
    } : {}),
    ...(type === 'carousel' ? {
      usage:'For thumbnails and zoom use the Image gallery section or set gallery true with direct image children, alt text and no onPress. Use the Highlights carousel section or insert carousel. Each child is a page. For an array dataSource keep exactly one child template with $item and $index. Set pageHeight to fit content. bind or id stores the zero-based index. onChange receives $event.value on manual changes. A single page hides controls.',
    } : {}),
    ...(type === 'inline_banner' ? {
      usage: 'Set value and tone for persistent feedback. Bind dataSource to a configured GET for automatic error and retry. For timed messages use show_toast with snackbar true. For Undo use the Remove with Undo section or a reversible local update_state with undoMessage.',
    } : {}),
    ...(type === 'bottom_sheet' ? {
      usage: 'Use Action menu or Action dialog sections. Set presentation menu or dialog, title and triggerLabel. Use direct buttons with visible labels and onPress. Dialog also accepts passive text, image and divider. onDismiss is cancel only. For simple decisions use confirm with onSuccess and onCancel. Only sheet mode uses isOpen.',
    } : {}),
    ...(type === 'button' ? {
      usage: 'Set icon (add, edit, search) and iconPosition left or right. Keep a descriptive label even when iconOnly is true. Use one floating button directly under /body, above any bottom action bar. Replace the Floating action section preview toast with the intended onPress.',
    } : {}),
    ...(type === 'stack' || type === 'stack_layer' ? {
      usage: 'Insert the Offer banner section or a stack with a default layer. Only stack_layer children are allowed directly inside stack. Later layers paint above earlier ones. Start and end mirror in RTL. Keep decorative layers free of actions. Gradient colors require a pair of hex values.',
    } : {}),
    ...(type === 'data_region' ? {
      usage: 'For Receipt and price summary configure a receipt GET with items, currency, subtotal, optional signed discount, optional fees and total. Use server-formatted strings. Keep zero visible and omit missing adjustments. Use Receipt with action for an inline Done button. Use a configured GET dataSource. Put loaded content in children. A wrapped collection must use the same source in a screen-level region. Use the directory starter and simulate_request to preview states.',
    } : {}),
    ...(type === 'action_bar' ? {
      usage: 'Insert directly under /body. Choose placement top or bottom, at most one per edge. Configure the default child button at /children/0 or use the Top toolbar section. Set button onPress explicitly.',
    } : {}),
    ...(type === 'form' ? {
      usage: 'Place fields with unique screen IDs inside the form. Define rules in screen validation. Set label and onPress for the built-in submit button. Validation runs first. Use explicit bodyTemplate bindings. Do not nest forms.',
    } : {}),
    ...(type === 'repeater' || type === 'conditional' ? {
      usage:'For Receipt and price summary bind $data.receipt.items with label, amount and optional detail. Use the Timeline and status tracker section for short histories. Configure events as a GET array in reading order with id, label, timestamp, status, optional current boolean, detail and nextStep. Use explicit statuses including cancelled and error. Never infer completion from position.',
    } : {}),
    ...(type === 'collection_view' ? {
      usage: 'Use the inbox starter for Notification inbox. Configure a no-cache notifications GET and a mark-as-read POST returning the updated array. Each row needs id, title, body and Boolean read. Optional destination aliases resolve only to inbox_ prefixed named local navigation actions. No push permission needed. Use Event history with a configured events GET for long read-only timelines. History mode preserves order and maps id, label, timestamp and status, plus current, detail and nextStep. Use the directory starter or adaptive for list and detail. With displayMode adaptive, selection opens details and only the detailActionLabel button fires onPress. Set splitView false to keep one pane on tablets. Bind dataSource to an array with unique IDs and titles. Map idField, titleField, categoryField, detailField and priceField to source keys. Use $item.id in onPress for the mapped string ID.',
    } : {}),
    editor: web[type],
    sdk: native[type],
    insertable: palette.has(type),
    example: palette.has(type) ? treeToSchema([createDefaultNode(type)])[0] : null,
    root: accepts(undefined, type),
    parents: surfaces.components.filter((parent) => accepts({ type: parent, _id: 'parent' }, type)),
    slots:
      type === 'conditional'
        ? ['then', 'else']
        : type === 'repeater'
        ? ['template']
        : web[type].hasChildren
        ? ['children']
        : [],
    restriction: type==='file_upload'
      ? 'Requires attachments.v1 and a qualified picker and transfer service. Bind only the returned att_ ID. Use onChange and onError.'
      : type === 'input'
      ? 'Masked fields require device qualification. Never supply real credentials.'
      : null,
  }),
);
tool(
  'create_screen',
  'Create an importable unsigned screen with local preflight. Starter service paths are samples and block release.',
  {
    screenId: id,
    starter: names(Object.keys(starterNames) as Starter[]).default('blank'),
    title: z.string().trim().min(1).optional(),
  },
  ({ screenId, starter, title }) => create(screenId, starter, title),
);
tool(
  'edit_screen',
  'Apply ordered operations to a copy of an unsigned v2 draft. Paths use /body/children/0, /then, /else and /template. Parent /body is the root. Index is the gap before moving. Configure replaces each supplied settings field. Returns an importable draft without saving.',
  {
    screen,
    screens:z.array(id).optional().describe('Module screen IDs used to check inline and navigation destinations'),
    operations: operations.describe(
      'Insert editor components or sections, update properties and events, move, remove or configure screen settings. Section names: ' +
        Object.keys(sections).join(', '),
    ),
  },
  ({ screen, operations, screens }) => edit(screen, operations, screens),
);
tool(
  'validate_screen',
  'Run the SDK CLI screen validator, structural checks and release guards. Returns errors and warnings without executing actions or verifying signatures.',
  {
    screen,
    screens: z.array(id).optional(),
    supported: z.array(z.string()).optional(),
  },
  ({ screen, screens, supported }) => analyze(screen, screens, supported),
);
tool(
  'describe_action',
  'Show required arguments, callbacks, editable status and a schema example. Examples are illustrative and must be bound to the target app.',
  {
    action: names(Object.keys(examples) as ActionType[]),
  },
  ({ action }) => ({ ...actionInfo(action), editor: actions.find((a) => a.name === action)?.editor ?? null }),
);
tool(
  'plan_actions',
  'Normalize action steps and show the first deferred continuation. No actions run. Supported actions include ' +
    surfaces.actions.join(', '),
  {
    steps: z.array(object).min(1).max(64),
  },
  ({ steps }) => plan(steps),
);
tool(
  'check_host',
  'Check a screen against the SDK loader capability rules for a host, including inferred controls. This does not verify device permissions or authenticity.',
  {
    screen,
    supported: z
      .array(z.string())
      .describe('Feature IDs supported by the target host. An empty list simulates a restricted host.'),
  },
  ({ screen, supported }) => {
    const value = (screen.type === 'sdk-screen-export' ? screen.schemaJson : screen) as Data;
    if (!value?.body) throw new InputError('A screen body is required.');
    const issue = compatibilityIssue(value, supported);
    return {
      compatible: !issue,
      issue: issue ?? null,
      inferred: inferredCapabilities(value),
      declared: value.requiredCapabilities ?? [],
      sdk: surfaces.capabilities,
      preflight: analyze(screen, undefined, supported),
    };
  },
);
tool(
  'check_route',
  'Look up a backend route template. Matches method and service without sending requests. Pass parameter names rather than subscriber values.',
  {
    service: names(['platform', 'operator', 'identity']),
    method: names([...new Set(api.map((r) => r.method))]),
    path: z.string().regex(/^\/[a-zA-Z0-9._\-/:]*$/),
  },
  ({ service, method, path }) => {
    const matches = api.filter((r) => r.service === service && r.path === path);
    const route = matches.find((r) => r.method === method);
    return {
      registered: !!route,
      route: route ?? null,
      methods: matches.map((r) => r.method),
      executed: false,
      guidance:
        route?.path === '/api/developer/modules/:id/screens'
          ? 'Create with no revision. Replace only with current expectedRevision. Resolve 409 before retry.'
          : 'Route discovery grants no access. Use the host authorization and review workflow.',
    };
  },
);
tool(
  'check_listing',
  'Preview public marketplace metadata locally using the backend listing resolver. Generate a filtered catalog link. Does not publish.',
  {
    base: z.strictObject({
      name: z.string(),
      category: z.string().nullable(),
      description: z.string().nullable(),
      icon: z.string().nullable(),
    }),
    overrides: z
      .strictObject({ name: z.string(), category: z.string(), description: z.string(), icon: z.string() })
      .partial()
      .optional(),
    search: z.string().default(''),
    page: z.number().int().positive().default(1),
  },
  ({ base, overrides, search, page }) => {
    const value = listing(base, overrides);
    const missing = Object.entries(value)
      .filter(([, v]) => !v?.trim())
      .map(([k]) => k);
    return {
      listing: value,
      missing,
      catalog: catalogLink(value.category ?? '', search, page),
      published: false,
    };
  },
);
tool(
  'simulate_request',
  'Simulate a response, external app handoff, inbox acknowledgement or data region state locally, including empty, offline and refreshing. No credentials, network or state writes.',
  {
    handoff:z.enum(['opened','cancelled','copied','unavailable','unconfirmed','denied','invalid']).optional(),
    inbox: z.enum(['list','read','rejected','unconfirmed']).optional(),
    region: z.enum(['loading','refreshing','empty','ready','error','offline','staleError','staleOffline']).optional(),
    locale: z.enum(['en','ar']).default('en'),
    status: z.number().int().min(100).max(599).optional(),
    method: names(['GET', 'POST', 'PUT', 'DELETE', 'PATCH']).default('GET'),
  },
  async ({ method, status, region, locale, inbox, handoff }) => {
    if(handoff){
      if(inbox||region||status!==undefined||method!=='GET')throw new InputError('Use handoff simulation alone.');
      const callback=handoffBranch(handoff);
      return {handoff,callback:callback??null,continues:callback==='onSuccess',executed:false};
    }
    if(inbox){
      if(region||status!==undefined||method!=='GET')throw new InputError('Use inbox simulation alone.');
      const data=sampleInbox(new Set(inbox==='read'?['shipment']:[]));
      return {inbox,data,unread:data.filter(row=>!row.read).length,
        callback:inbox==='list'?undefined:inbox==='read'?'onSuccess':'onError',executed:false};
    }
    if (region) {
      if (method !== 'GET' || status !== undefined) throw new InputError('Region simulation uses GET without an HTTP status.');
      const states = {loading:'Loading', refreshing:'Refreshing', empty:'Empty', ready:'Ready',
        error:readFailure(false,false), offline:readFailure(true,false),
        staleError:readFailure(false,true), staleOffline:readFailure(true,true)};
      return {region,...regionView(states[region],{},locale),executed:false};
    }
    const result = await previewRequest(
      null,
      '/__sample__/probe',
      method,
      status === undefined ? undefined : { status },
    );
    return { ...result, callback: result.ok ? 'onSuccess' : 'onError', executed: false };
  },
);
tool(
  'compare_plans',
  'Validate stable plan IDs, apply search and category filters, and retain selected plans outside the filter. Omitting rows uses 1,000 synthetic plans.',
  {
    rows: z.array(object).max(2000).optional(),
    query: z.string().default(''),
    category: z.string().default(''),
    ids: z.array(z.string()).max(2).default([]),
    arabic: z.boolean().default(false),
  },
  ({ rows, query, category, ids, arabic }) => {
    const all = choices(rows ?? samplePlans());
    if (!all) throw new InputError('Each plan needs a unique ID and title.');
    const selected = all.filter((row) => ids.includes(row.id));
    if (selected.length !== ids.length) throw new InputError('Selected IDs must exist and be distinct.');
    const filtered = filterChoices(all, query, category);
    return {
      total: filtered.length,
      label: resultCount(filtered.length, arabic),
      first: filtered.slice(0, 10),
      selected,
    };
  },
);

tool(
  'prepare_screen_save',
  'Plan a create or revision-checked replacement against supplied draft metadata. Reports conflicts and suggests a new ID. Never saves.',
  {
    screen,
    mode: z.enum(['create', 'replace']),
    existing: z.array(
      z.strictObject({
        screenId: id,
        revision: z
          .string()
          .regex(/^[a-f0-9]{64}$/)
          .optional(),
      }),
    ),
    expectedRevision: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
  },
  ({ screen, mode, existing, expectedRevision }) => {
    const draft = unwrap(screen);
    const screenId = id.safeParse(draft.id);
    if (!screenId.success) throw new InputError('Invalid screen ID.');
    const match = existing.find((s) => s.screenId.toLowerCase() === screenId.data.toLowerCase());
    if (mode === 'create' && expectedRevision) throw new InputError('A create cannot carry a revision.');
    if (mode === 'create' && match)
      return { saved: false, conflict: true, suggestedScreenId: availableScreenId(screenId.data, existing) };
    if (
      mode === 'replace' &&
      (!match || match.screenId !== screenId.data || !expectedRevision || match.revision !== expectedRevision)
    )
      return {
        saved: false,
        conflict: true,
        recovery: 'Download the working draft, reload and reconcile the current revision.',
      };
    return { saved: false, conflict: false, screenId: screenId.data, mode, preflight: analyze(draft) };
  },
);
tool(
  'validate_module',
  'Audit a local sdk-module-export, including identity, declared entry, duplicate screen IDs, navigation and host requirements. No signature, account, policy or deployed service checks.',
  {
    moduleExport: z.object({
      type: z.literal('sdk-module-export'),
      module: object,
      screens: z.array(z.object({ screenId: id, schemaJson: object })).min(1),
    }),
    supported: z.array(z.string()).optional(),
  },
  ({ moduleExport: { module, screens }, supported }) => {
    const errors: string[] = [];
    if (typeof module.moduleId !== 'string' || !MODULE_ID_PATTERN.test(module.moduleId))
      errors.push('Invalid module ID.');
    if (typeof module.version !== 'string' || !SEMVER_PATTERN.test(module.version))
      errors.push('Invalid module version.');
    const ids = screens.map((s) => s.screenId);
    if (new Set(ids.map((s) => s.toLowerCase())).size !== ids.length) errors.push('Duplicate screen IDs.');
    if (typeof module.entryScreen !== 'string' || !ids.includes(module.entryScreen))
      errors.push('Missing entry screen.');
    const reports = screens.map(({ screenId, schemaJson }) => {
      if (schemaJson.id !== screenId) errors.push('Check the ID for ' + screenId);
      return { screenId, ...analyze(schemaJson, ids, supported) };
    });
    return { valid: !errors.length && reports.every((r) => r.valid), errors, screens: reports };
  },
);

export const definitions = Array.from(toolsByName, ([name, { description, schema }]) => ({
  name,
  description,
  inputSchema: z.toJSONSchema(schema, { target: 'draft-7', io: 'input' }) as { type: 'object' },
  annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false, idempotentHint: true },
}));
export async function call(name: string, args: unknown) {
  const tool = toolsByName.get(name);
  if (!tool) throw new InputError('Unknown tool.');
  checkInput(args);
  return await tool.run(args);
}
