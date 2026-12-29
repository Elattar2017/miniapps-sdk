# Miniapps AI tools

The local server lets an AI client inspect the five Miniapps projects, draft screens, plan actions and run checks. The tools work on supplied JSON and the checked-out source. No AI provider, session token or database connection is needed. A client may send prompts and tool results to its own model provider. Use synthetic values and unsigned drafts only. Never submit real credentials, customer records, payment information, documents or private keys.

## Connect

Run from the Miniapps workspace root with the five project checkouts and their dependencies installed. The server is a separate Node package. It stays out of the React Native bundle and the customer-facing apps.

```sh
npm ci --prefix sdk/ai-tools
node sdk/ai-tools/start.cjs check
node sdk/ai-tools/start.cjs config
```

The last command prints an MCP client configuration with absolute paths for the current machine. Merge the `miniapps` entry into your client's existing configuration. It starts `node /absolute/path/to/Miniapps/sdk/ai-tools/start.cjs serve` over standard input and output. Regenerate the paths after moving the checkout or changing Node installations. The command leaves existing client settings untouched. A restart reloads the source catalogs.

For clients with their own adapters, [tools.json](tools.json) contains the complete input schemas. `node sdk/ai-tools/start.cjs list` prints the current definitions. To call a tool directly, pass one JSON object on standard input.

```sh
echo '{"surface":"components","query":"step"}' | node sdk/ai-tools/start.cjs call find_features
echo '{"type":"stepper"}' | node sdk/ai-tools/start.cjs call describe_component
echo '{"screenId":"help","starter":"support"}' | node sdk/ai-tools/start.cjs call create_screen
```

## What to ask an assistant

| Request | Tools | Scope |
| --- | --- | --- |
| Find the editor, admin, marketplace or host screen for a task | `find_features` | Supply a surface and optional search term. Follow the returned offset for further results. |
| Inspect a control or event | `describe_component`, `describe_action` | Read both editor and native definitions, insertion policy, action examples and callbacks. |
| Create a form, appointment or plan catalog | `create_screen`, `edit_screen` | Start from blank, support, booking, catalog or directory. Apply changes to a copy. |
| Check a draft or full export | `validate_screen`, `validate_module` | Screen structure, bindings, references, CLI checks, backend component rules and sample endpoint guards. A successful result covers local checks only. |
| Review creation or replacement | `prepare_screen_save` | Compare supplied metadata and expected revision. Duplicate IDs get a suggestion. The backend remains authoritative. |
| Plan validation and confirmation | `plan_actions`, `simulate_request` | Inspect normalized steps, the first deferred continuation and local HTTP examples. Neither tool executes an operation. |
| Check an older host | `check_host` | Supply supported capability IDs. Review both compatibility and preflight. Device permissions, native availability and signatures require separate verification. |
| Inspect a backend contract | `check_route` | Supply service, method and route template. Discovery covers platform, operator and identity endpoints. Authorization and execution stay in the applications. |
| Review a public listing or comparison | `check_listing`, `compare_plans` | Preview metadata and category links, search sample data, validate IDs and preserve filtered selections. |

## Editing a draft

1. Call `create_screen` with `{"screenId":"help","starter":"support"}`. The result contains a `draft` and a separate `preflight` result. The sample URL is a deliberate release blocker.
2. Pass the returned `draft` as `screen` to `edit_screen`. A valid `operations` value is `[{"op":"update","path":"/body/children/0","props":{"value":"How can we help today?"}}]`. Paths are evaluated in order. Use explicit field IDs when binding rules. A move index describes the gap before removal. Inserting into occupied slots or moving a node inside itself fails. Configure replaces only the supplied top-level settings. Preserve any unrelated entries in a supplied map.
3. Validate the returned draft. Check feature requirements against the target host. Import only the `draft` object using **Import Screen**. Review the result in the editor and test the saved revision. Replace sample paths with approved endpoints before release.

The tools never save, delete, sign, approve, publish, install or send a service request. Local editing supports version 2 screens with a container body. Legacy drafts can be checked independently. File Upload is insertable. Release requires a qualified `attachments.v1` host. Masked field authoring remains gated. The runtime-only analytics action has no editor label. Arbitrary secrets cannot be identified reliably from free text. The argument filters are an additional precaution.

### Data region

Use `create_screen` with the `directory` starter or insert `data_region` with a configured GET dataSource and content children. Validate the export and check host support for `dataRegion.v1`. Call `simulate_request` with `region` set to `loading`, `refreshing`, `empty`, `ready`, `error`, `offline`, `staleError` or `staleOffline` and optional `locale` of `en` or `ar`. It returns default copy, action and content visibility without executing a request.

### Pinned screen actions

Use `find_features` with “sticky” and inspect `action_bar` with `describe_component`. Use `edit_screen` to insert the Top toolbar section or an action bar directly under /body. Configure its child button and check the host for `actionBar.v1`. Verify one bar per edge with `validate_screen`. See [the sample screen](../../docs/action-bar-example.json).

### Forms

Use `create_screen` with starter `support` for a working example. For a new form, use `edit_screen` to insert `form` with a label and onPress, then insert fields under its path and configure screen validation. Each field needs a screen-unique ID. The runtime validates mounted fields before running onPress. Check for `form.v1` and all child capabilities with `check_host`.

## Keeping coverage current

The workspace release check runs type checking, `node sdk/ai-tools/start.cjs check` and the tool tests. The inventory reads actual component specifications, action types, validators, host screens, portal and marketplace pages and registered API routes. Tests exercise every advertised tool over MCP and every insertable component through the editor's tree operations. The isolated backend test imports a generated draft and verifies conflict and release behavior.

For each feature change, run the following from the workspace root.

1. Run `node sdk/ai-tools/start.cjs check`. Inspect every reported change. The [reviewed inventory](reviewed.json) tracks source changes as well as public names, so implementation changes can prompt review even when a name stays the same.
2. Verify that an existing tool handles the new behavior or add a tool, schema, feature mapping and successful and failing tests. Update the examples for new SDK actions. Include newly introduced source directories or registration patterns in the scanner. Keep administrative and customer operations explicitly scoped.
3. Run `node sdk/ai-tools/start.cjs record` only after that review. Inspect the changes to `reviewed.json` and `tools.json` together. Recording a baseline alone cannot establish behavioral coverage.
4. Run `./docs/release-check.sh` from the workspace root. The normal check never regenerates the baseline. It fails on stale definitions, mismatched catalogs or failed tests.

The guard covers the paths in [coverage.ts](coverage.ts). It cannot infer a feature's intended behavior, observe unconnected services or prove what a person using an assistant will accomplish. The local package implements the [MCP tools interface](https://modelcontextprotocol.io/specification/2025-11-25/server/tools) over [stdio](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports).

### Layered offers

Search for `overlay` with `find_features`. Inspect `stack` and `stack_layer` with `describe_component`. On a blank screen, pass `[{"op":"section","name":"Offer banner"}]` as the operations for `edit_screen`. Replace the example toast with the intended button action. Keep meaningful text and controls outside decorative layers. Run `validate_screen` and use `check_host` to confirm `stack.v1` and any child requirements. Compare the result with the [exported example](../../docs/stack-example.json).

### Adaptive list and detail

Call `create_screen` with starter `adaptive` or use `edit_screen` to set `displayMode` to `adaptive` on a collection. Use `describe_component` for `collection_view` to inspect the field mappings. The optional `onPress` runs only via the detail button. Set `detailActionLabel` for that button and use `$item.id` in the action. To keep one pane on wide screens, set `splitView` to false. Replace the sample endpoint and run `validate_screen` and `check_host` for `collection.v1`, `listDetail.v1` and any enclosing region. See the [example](../../docs/adaptive-example.json).

### Icon buttons and floating actions

Search for `floating action button` with `find_features` and inspect `button` with `describe_component`. Pass `[{"op":"section","name":"Floating action"}]` to `edit_screen` on a blank screen or configure a button with `icon`, `iconPosition`, `iconOnly` and `floating`. Keep a descriptive label, place only one floating button directly under the screen layout and replace the preview toast. Run `validate_screen` and `check_host` for `buttonIcon.v1`. See [Quick actions](../../docs/button-example.json).

### Action menu and dialog

Find `action menu` or `action dialog` with `find_features` and inspect `bottom_sheet` with `describe_component`. For `edit_screen`, use `[{"op":"section","name":"Action menu"}]` or the section name `Action dialog`. Replace the sample toasts. Give each direct button a visible label and an `onPress`. Panel `onDismiss` is for cancellation. Use `confirm` for simple decisions and keep destructive work in `onSuccess`. Run `validate_screen` and check `actionPanel.v1` with `check_host`. See the [example](../../docs/panels-example.json).

### Banners and snackbars

Use `describe_component` on `inline_banner` and set `value` and `tone`. Link a configured GET source only for automatic retry. Search actions for `snackbar` and use `describe_action` on `show_toast` and `update_state` for examples. Pass `[{"op":"section","name":"Remove with Undo"}]` to `edit_screen` for the [saved item example](../../docs/feedback-example.json). Restrict Undo to direct local scalar changes. Validate the screen and check for `feedback.v1` and any child requirements.

### Segmented control

Search for `time period` and inspect `segmented_control` with `describe_component`. Use `[{"op":"section","name":"Period selector"}]` with `edit_screen` or insert a field directly. Specify at least two labelled options with unique string values, a unique ID, and optionally an enabled `initialValue`. The default binding is the ID. Read `$event.value` in `onChange`. Validate and check the host for `segments.v1` and `fields.v2`. See [Activity periods](../../docs/segments-example.json).

### Carousel and pager

Search for `pager` and inspect `carousel` with `describe_component`. Use `[{"op":"section","name":"Highlights carousel"}]` with `edit_screen` for the [example](../../docs/carousel-example.json). Static carousels use one child per page. An array source takes exactly one template child with `$item` and `$index`. Manual changes emit a zero-based `$event.value`. Run `validate_screen` and check the host for `carousel.v1` and any child requirements.

### Image gallery and viewer

Search for `image gallery` with `find_features`. Inspect `image` and `carousel` with `describe_component`. Use `[{"op":"section","name":"Image gallery"}]` with `edit_screen` to insert [Landscapes](../../docs/gallery-example.json). Replace sample sources and descriptions together. Use `fallbackSource` for a backup and `zoomable` for standalone viewing. Gallery pages require alt text and no `onPress`. Run `validate_screen` and check for `imageViewer.v1` plus `carousel.v1` for galleries.

### Avatar and Identity Row

Search for `identity row` with `find_features`. Inspect `image` and `row` with `describe_component`. In `edit_screen`, use `{"op":"section","name":"Avatar"}` or `{"op":"section","name":"Identity row"}`. Update the avatar’s `alt` and the visible name together. The photo is optional. Use `avatarFallback` to choose `icon` or `initials`. Run `check_host` for `avatar.v1` before delivery.

### Number, Currency and Phone Fields

Search for `currency field`, `phone field` or `number field` with `find_features`. Inspect `input` with `describe_component`. Insert the matching section with `edit_screen`, for example `{"op":"section","name":"Currency field"}`. Set a unique ID, currency code and fraction digits to match the service. Use a direct `$state.amount` reference in the body template to send the whole money object. Numbers and phone numbers are strings. Check the host for `fields.v2` and `formattedInput.v1`.

### Quantity selector

Search for `stock` with `find_features`, inspect `quantity_selector` with `describe_component` and use `edit_screen` to insert it. For example, use `{"op":"insert","component":"quantity_selector","props":{"id":"units","label":"Units","increment":2,"stockBinding":"$data.product.available"}}` when that data source exists. Omit the binding for fixed limits. Check for `quantity.v1` and `fields.v2` with `check_host`.

### Slider and Range Selector

Find `slider` or `range_selector` with `find_features` and inspect the selected type with `describe_component`. In `edit_screen`, insert a price filter with `{"op":"insert","component":"range_selector","props":{"id":"price","label":"Price","unit":"EGP","minValue":0,"maxValue":500,"increment":0.5,"startValue":50,"endValue":350}}`. Use `onChange` to preview and `onCommit` to apply the numeric value or ordered pair. Run `validate_screen` and check for `fields.v2` and `slider.v1` with `check_host`.

### Rating input and display

Search for `rating` with `find_features` and inspect `radio_group` and `text` with `describe_component`. Use `{"op":"section","name":"Rating input"}` for a labeled 0–5 scale and `{"op":"section","name":"Rating display"}` for a read-only score. Keep the text expression synchronized with the binding and maximum. Use a required validation rule when unanswered ratings must block submission. The saved string `"0"` is a valid answer.

### Timeline and Status Tracker

Search for `timeline` with `find_features`. Inspect `repeater`, `conditional` and `collection_view` with `describe_component`. In `edit_screen`, configure an `events` GET source and insert `{"op":"section","name":"Timeline and status tracker"}` or `{"op":"section","name":"Event history"}` at screen level. Supply events in reading order with unique IDs, labels, timestamps and explicit statuses. Set `current` on the current event. Use the short template for an optional next action and the longer searchable history for read-only rows. Run `validate_screen` and `check_host` before delivery.

### Receipt and Price Summary

Search for `receipt` with `find_features`. Use `edit_screen` to configure a trusted `receipt` GET source and insert `{"op":"section","name":"Receipt and price summary"}` or `{"op":"section","name":"Receipt with action"}`. The second preset adds a Done button with `go_back`. For a pinned action, use the first preset and a separate bottom Action Bar. Preserve the response’s formatted amounts, currency, signed discounts and total. Verify the source with `validate_screen` and check `dataRegion.v1` and `branches.v2` with `check_host`.

### Formatted Text and Links

Search for `formatted text`, inspect `text`, and insert the **Formatted text** section with `edit_screen`. Keep `value` as plain fallback text. Use literal text spans with optional bold, italic or link fields. Each link names a single Navigate step to a fixed screen in the current module. Use `configure` to supply the screen actions, preserving existing named sequences. Pass the module’s screen IDs in `screens` to `edit_screen` and `validate_screen`. Check for `formattedText.v1` with `check_host`. The host can deny destinations at runtime.

## Attachment picker

Search `find_features` for attachment and call `describe_component` for `file_upload`. In `edit_screen`, use `{"op":"section","name":"Document attachment"}`. Configure MIME types and a byte limit. Use `onChange` for the returned ID or empty string on removal and `onError` for a short failure code. Do not put paths, bytes, upload destinations or tokens in drafts.

Default preflight blocks this screen. Use `check_host` and `validate_screen` with the target's reported capabilities. The preset requires both `fields.v2` and `attachments.v1`. A capability simulation cannot grant device access or enable delivery.

## Map and Location Picker

Find `map` with `find_features` and inspect `location_picker` with `describe_component`. Use `{"op":"section","name":"Branch finder"}` in `edit_screen`. Replace sample pins with approved branch data. Validate unique IDs, addresses and coordinate bounds using `validate_screen`. Check `locationPicker.v1` and `fields.v2` with `check_host`. Local search works without map or GPS callbacks. Only enable `allowCoordinates` when the submission accepts coordinate objects as well as branch IDs. Foreground requests also require `useCurrentLocation` and the host callback. Tools use synthetic data and cannot request device location.

## Delivery address

Use `create_screen` with `starter: "address"`. The starter supplies separate Egyptian and US form branches with sample endpoints. Use `edit_screen` to configure approved static GET lists of city strings and replace the POST endpoint in both branches. Preserve separate country field IDs and the shared delivery instructions binding. For manual entry, remove `suggestionsSource` and the unused lookups. Validate the draft and check `inputSuggestions.v1` using `check_host`. Never include a typed address in a lookup URL.

## QR and Barcode Display

Discover `code_display` with `find_features` or `describe_component`. Use `edit_screen` with these operations for a synthetic sample.

```json
[
  {"op":"configure","settings":{"dataSources":{"pass":{"api":"/__sample__/pass","method":"GET","cachePolicy":"no-cache"}}}},
  {"op":"section","name":"Loyalty pass"}
]
```

Preserve other sources when configuring an existing screen. Replace the sample endpoint before release. The QR payload limit is 128 printable ASCII characters. Set `codeFormat` to `code-128` for a linear barcode of up to 16 characters. Bind the expiry in Unix milliseconds and keep the readable ID optional. Never include real credentials in drafts. Verify `codeDisplay.v1` with `check_host`.

## Video and Audio Player

Discover `media_player` using `find_features` and inspect it with `describe_component`. Insert `Captioned video` or `Audio lesson` with `edit_screen`. Replace all sample URLs and transcript text. Choose approved HTTPS media and provide a transcript for audio or captions and a two-letter language for video without a transcript. Configure `onComplete` and `onError` as needed. Run `validate_screen` and `check_host` with actual target capabilities including `mediaPlayer.v1`. The tools cannot verify codecs, URL authorization or audio routing.

## Document Viewer

Use `find_features` and `describe_component` for `document_viewer`. Insert `{"op":"section","name":"Statement reader"}` in `edit_screen`. Set the document source to a no-cache GET returning an opaque reference, MIME contentType and expiresAt in Unix milliseconds. Do not embed document bodies, file paths, credentials or external viewer links. Keep Share and Download off unless the operator explicitly authorizes them. Check `documentViewer.v1` with `validate_screen` and `check_host`. The tools cannot authorize document access.

## Signature Capture

Find `signature_capture` with `find_features`. Add the Delivery signature section through `edit_screen` with `[{"op":"section","name":"Delivery signature"}]`. Replace the sample statement and version ID with approved values before release. Use `check_host` to verify `signatureCapture.v1` and `fields.v2`. The operator supplies both signing methods. Never generate a mark, prefill a receipt or embed credentials. Submit the completed receipt through `$state.signature` and verify it on the server.

## Verification and Sign-in

Use `describe_action` with `verify_identity` or insert the **Verify identity** section with `edit_screen`. Set `challengeMethod` to `sign_in`, `one_time_code` or `biometric`. Never request, generate or embed credentials. Use `plan_actions` to inspect how following steps move under `onSuccess`. Handle cancellation with `onCancel` and denial, failure or expiry with `onError`. Read `$event.verificationStatus` for UI feedback. Confirm `verification.v1` with `check_host` before release. AI tools only author and validate the flow.

## Checkout and Payment Result

Insert **Checkout and result** using `edit_screen`. Use `describe_action` for `checkout` and `describe_component` for `payment_result`. Check `checkout.v1` with `check_host`. Keep the action and result on the same screen. Supply only outcome callbacks to checkout. Never embed amounts, credentials, transaction references or success flags.

Use `plan_actions` to inspect the success continuation. Handle cancellation and failure separately. Pending payments use Check status. Do not implement payment retries as new API submissions. Tools only author and validate this workflow.

## Messages and Composer

Find `messages` using chat or composer in `find_features`. Insert **Support conversation** through `edit_screen` and set `threadId` to an approved static host alias. Use `check_host` to verify `messaging.v1` and, when `allowAttachments` is true, `attachments.v1`. Omit message content, history, credentials and recipient identifiers. Delivery IDs, unread counts and retries belong to the host integration. AI tools create the conversation UI and cannot send live messages.

## Notification Inbox

Use `create_screen` with starter `inbox` or insert the **Notification inbox** section through `edit_screen`. Configure a no-cache notifications GET and a mark-as-read POST returning the updated array. Use the response key notifications. Register destinations as inbox_ prefixed named actions with a single local Navigate step. Check compatibility with `check_host`. No push permissions are needed.

For a local exercise call `simulate_request` with inbox set to list, read, rejected or unconfirmed. Only read reduces the synthetic unread count. No request is sent.

## Share, Call and Open Directions

Find `share_link`, `call` and `open_directions` with `find_features`. Use `describe_action` for typed examples or insert **Contact and directions** with `edit_screen`. Replace the placeholders with approved public destinations. Never include private or signed URLs. Validate `handoff.v1` with `check_host` and inspect the continuation through `plan_actions`.

Use `simulate_request` with handoff set to opened, cancelled, unavailable, denied, invalid, copied or unconfirmed. Only opened resumes the sequence. The simulator never opens an app, places a call or writes to the clipboard.
