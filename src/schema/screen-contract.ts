// Shared by the portal, CLI, backend and SDK. Kept identical by docs/check-contracts.cjs.
import {handoffIssue,isHandoff} from './handoff';
import {checkoutField,verificationField,validVerificationMethod,validBound,sliderModel,type FieldFormat} from './field-model';
export const events = [
  'onPress', 'onChange', 'onCommit', 'onBlur', 'onFocus', 'onLoad', 'onError', 'onScroll', 'onDismiss',
  'onToggle', 'onTabChange', 'onStepChange', 'onComplete', 'onScan', 'onMonthChange',
  'onSlotSelect', 'onChartPress',
] as const;

import {validPlaces,attachmentPolicy} from './field-model';
export const capabilities = ['fields.v2', 'branches.v2', 'steps.v2', 'actions.v2', 'comparison.v1', 'collection.v1', 'textArea.v1', 'choices.v1', 'multiSelect.v1', 'form.v1', 'actionBar.v1', 'dataRegion.v1', 'stack.v1', 'listDetail.v1', 'buttonIcon.v1', 'actionPanel.v1', 'feedback.v1', 'segments.v1', 'carousel.v1', 'imageViewer.v1', 'avatar.v1', 'formattedInput.v1', 'quantity.v1', 'slider.v1', 'formattedText.v1','attachments.v1','locationPicker.v1','inputSuggestions.v1','codeDisplay.v1','mediaPlayer.v1','documentViewer.v1','signatureCapture.v1','verification.v1','checkout.v1','messaging.v1','inbox.v1','handoff.v1'] as const;
export function hostedCapabilities(attachments:boolean,player:boolean,requested:readonly string[]=capabilities,documents=false,signatures=false,verification=false,checkout=false,messaging=false,handoff=false){
  return requested.filter(id=>(id!=='attachments.v1'||attachments) && (id!=='mediaPlayer.v1'||player) && (id!=='documentViewer.v1'||documents) && (id!=='signatureCapture.v1'||signatures) && (id!=='verification.v1'||verification) && (id!=='checkout.v1'||checkout) && (id!=='messaging.v1'||messaging) && (id!=='handoff.v1'||handoff));
}
export const defaultCapabilities:readonly string[]=hostedCapabilities(false,false);
interface ScreenFeatures {
  schemaVersion?: unknown;
  requiredCapabilities?: unknown;
  body?: unknown;
  actions?: unknown;
  onLoad?: unknown;
}

// Check the actual controls even if an imported screen omits its feature declaration.
// Walk only component slots and event handlers. Data rows can also have a "type".
function feedbackIssues(screen:ScreenFeatures,found?:Set<string>) {
  const errors:string[]=[];
  function action(item:unknown) {
    if(Array.isArray(item)) return item.forEach(action);
    if(!item || typeof item!=='object') return;
    const a=item as Record<string,unknown>;
    if(isHandoff(a.action)||isHandoff(a.type)){
      found?.add('handoff.v1');
      const issue=handoffIssue(a);
      if(issue)errors.push(issue);
      for(const key of ['onSuccess','onError','onCancel']){
        const steps=Array.isArray(a[key])?a[key]:[a[key]];
        if(a[key]!=null && !steps.every(step=>step && typeof step==='object' && typeof step.action==='string'))
          errors.push('Handoff callbacks require actions');
      }
    }
    if(a.action==='checkout'||a.type==='checkout'){
      found?.add('checkout.v1');
      if(!Object.keys(a).every(checkoutField))errors.push('Checkout accepts only host outcome callbacks');
      for(const key of ['onSuccess','onError','onCancel']){
        const steps=Array.isArray(a[key])?a[key]:[a[key]];
        if(a[key]!=null && !steps.every(step=>step && typeof step==='object' && typeof step.action==='string'))
          errors.push('Checkout callbacks require actions');
      }
    }
    if(a.action==='verify_identity'||a.type==='verify_identity'){
      found?.add('verification.v1');
      if(!validVerificationMethod(a.challengeMethod)||!Object.keys(a).every(verificationField))
        errors.push('verify_identity requires an approved method and only success, error or cancel callbacks');
      for(const key of ['onSuccess','onError','onCancel']){
        const steps=Array.isArray(a[key])?a[key]:[a[key]];
        if(a[key]!=null && !steps.every(step=>step && typeof step==='object' && typeof step.action==='string'))
          errors.push('Verification callbacks require actions');
      }
    }
    if(a.snackbar!=null || a.undoMessage!=null) {
      found?.add('feedback.v1');
      if(a.snackbar!=null && (a.action!=='show_toast' || typeof a.snackbar!=='boolean'))
        errors.push('snackbar requires show_toast and a Boolean flag');
      if(a.undoMessage!=null && (a.action!=='update_state' || typeof a.undoMessage!=='string' || !a.undoMessage.trim() ||
         typeof a.key!=='string' || !a.key.trim() || a.mode!=null || a.value===undefined || (a.value!==null && typeof a.value==='object')))
        errors.push('undoMessage requires a direct local update_state with a key, scalar value and message');
      if(a.duration!=null && (typeof a.duration!=='number' || !Number.isFinite(a.duration) || a.duration<2000 || a.duration>30000))
        errors.push('Snackbar duration must be 2000 to 30000 ms');
    }
    for(const key of ['onSuccess','onValid','onError','onCancel','onInvalid']) action(a[key]);
  }
  function visit(item:unknown) {
    if(Array.isArray(item)) return item.forEach(visit);
    if(!item || typeof item!=='object') return;
    const n=item as Record<string,unknown>;
    if(n.type==='inline_banner') found?.add('feedback.v1');
    for(const event of events) action(n[event]);
    if(n.type==='table' && Array.isArray(n.columns))for(const column of n.columns)action(column?.onPress);
    for(const key of ['children','then','else','template']) visit(n[key]);
  }
  visit(screen.body);
  action(screen.onLoad);
  Object.values(screen.actions ?? {}).forEach(action);
  return errors;
}

export function inferredCapabilities(screen: ScreenFeatures) {
  const found = new Set<string>();
  feedbackIssues(screen,found);
  const v2 = screen.schemaVersion === 2;
  function sequenceUsed(value: unknown): boolean {
    if (Array.isArray(value)) return value.length > 1 || sequenceUsed(value[0]);
    if (!value || typeof value !== 'object') return false;
    const action = value as Record<string, unknown>;
    return action.action === 'confirm' ||
      ['onSuccess','onValid','onError','onCancel','onInvalid'].some(key => sequenceUsed(action[key]));
  }
  function visit(item: unknown): void {
    if (Array.isArray(item)) return item.forEach(visit);
    if (!item || typeof item !== 'object') return;
    const node = item as Record<string, unknown>;
    if (node.type === 'bottom_sheet' && node.presentation != null && node.presentation !== 'sheet') found.add('actionPanel.v1');
    if (node.type === 'stack' || node.type === 'stack_layer') found.add('stack.v1');
    if (node.type === 'data_region') found.add('dataRegion.v1');
    if (node.type === 'button' && (node.icon != null || node.iconOnly || node.floating)) found.add('buttonIcon.v1');
    if (node.type === 'action_bar') found.add('actionBar.v1');
    if (node.type === 'form') found.add('form.v1');
    if (node.type === 'select' && node.multiple) found.add('multiSelect.v1');
    if(node.type==='image' && node.avatar) found.add('avatar.v1');
    if((node.type==='carousel' && node.gallery) || (node.type==='image' && (node.zoomable || node.fallbackSource!=null || node.aspectRatio!=null))) found.add('imageViewer.v1');
    if(node.type==='carousel') found.add('carousel.v1');
    if(node.type==='messages'){
      found.add('messaging.v1');
      if(node.allowAttachments===true)found.add('attachments.v1');
    }
    if(node.type==='payment_result') found.add('checkout.v1');
    if(node.type==='document_viewer') found.add('documentViewer.v1');
    if(node.type==='media_player') found.add('mediaPlayer.v1');
    if(node.type==='code_display') found.add('codeDisplay.v1');
    if(node.type==='location_picker') found.add('locationPicker.v1');
    if(node.type==='signature_capture') found.add('signatureCapture.v1');
    if(node.type==='file_upload') found.add('attachments.v1');
    if(node.type==='text' && node.blocks!=null) found.add('formattedText.v1');
    if(node.type==='slider' || node.type==='range_selector') found.add('slider.v1');
    if(node.type==='quantity_selector') found.add('quantity.v1');
    if(node.type==='segmented_control') found.add('segments.v1');
    if (node.type === 'radio_group' || node.type === 'switch') found.add('choices.v1');
    if (node.type === 'collection_view') found.add('collection.v1');
    if (node.type === 'collection_view' && node.displayMode === 'inbox') found.add('inbox.v1');
    if (node.type === 'collection_view' && node.displayMode === 'adaptive') found.add('listDetail.v1');
    if(node.type==='input' && node.suggestionsSource!=null) found.add('inputSuggestions.v1');
    if(node.type==='input' && node.inputFormat && node.inputFormat!=='text') found.add('formattedInput.v1');
    if (node.type === 'input' && (node.multiline || node.maxLength != null)) found.add('textArea.v1');
    if (node.type === 'comparison_list') found.add('comparison.v1');
    if (v2) {
      if (['input','location_picker','signature_capture','file_upload','slider','range_selector','quantity_selector','select','checkbox','radio_group','segmented_control','switch'].includes(String(node.type))) found.add('fields.v2');
      if (node.type === 'stepper') found.add('steps.v2');
      if (node.type === 'conditional') found.add('branches.v2');
      if (events.some(event => sequenceUsed(node[event]))) found.add('actions.v2');
    }
    for (const slot of ['children','then','else','template']) if (node[slot]) visit(node[slot]);
  }
  visit(screen.body);
  if (v2 && (sequenceUsed(screen.onLoad) || Object.values(screen.actions ?? {}).some(sequenceUsed)))
    found.add('actions.v2');
  return [...found];
}

export function compatibilityIssue(screen: ScreenFeatures,
  supported: readonly string[] = defaultCapabilities): string | undefined {
  const version = screen.schemaVersion ?? 1;
  if (version !== 1 && version !== 2) return 'Unsupported screen schema version ' + String(version);
  const required = screen.requiredCapabilities ?? [];
  if (!Array.isArray(required)) return 'Invalid required capabilities';
  for (const feature of [...required, ...inferredCapabilities(screen)]) {
    if (typeof feature !== 'string' || !(capabilities as readonly string[]).includes(feature) || !supported.includes(feature))
      return 'Update the host app to use ' + String(feature);
  }
  return undefined;
}

export function stepFields(value: unknown): string[] {
  const list = typeof value === 'string' ? value.split(',') : Array.isArray(value) ? value : [];
  return list.map(v => String(v).trim()).filter(Boolean);
}

export type TextSpan={text:string;bold?:boolean;italic?:boolean;link?:string};
export type TextBlock={kind:'paragraph'|'bullet'|'numbered';spans:TextSpan[]};

function plainRecord(value:unknown,allowed:string[]):value is Record<string,unknown>{
  return !!value && typeof value==='object' && !Array.isArray(value) &&
    Object.keys(value).every(key=>allowed.includes(key));
}
function linkName(value:unknown):value is string{
  return typeof value==='string' && /^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,127}$/.test(value) &&
    !['__proto__','constructor','prototype'].includes(value);
}

// Inline links can only resolve to a single literal, parameter-free local navigation.
export function textDestination(name:unknown,actions:unknown,screens?:readonly string[]){
  if(!linkName(name) || !actions || typeof actions!=='object' || !Object.prototype.hasOwnProperty.call(actions,name)) return;
  const steps=(actions as Record<string,unknown>)[name];
  if(!Array.isArray(steps) || steps.length!==1) return;
  const step=steps[0];
  if(!plainRecord(step,['action','screen']) || step.action!=='navigate' || !linkName(step.screen)) return;
  return !screens || screens.includes(step.screen)?step.screen:undefined;
}
export function validTextBlocks(value:unknown):value is TextBlock[]{
  if(!Array.isArray(value) || !value.length || value.length>60) return false;
  let length=0;
  return value.every(block=>{
    if(!plainRecord(block,['kind','spans']) || !['paragraph','bullet','numbered'].some(k=>k===block.kind) ||
      !Array.isArray(block.spans) || !block.spans.length || block.spans.length>40) return false;
    return block.spans.every((span:unknown)=>{
      if(!plainRecord(span,['text','bold','italic','link']) || typeof span.text!=='string' ||
        !span.text.trim() || /<\/?[A-Za-z!][^>]*>/.test(span.text)) return false;
      length+=span.text.length;
      return length<=20000 && (span.bold===undefined || typeof span.bold==='boolean') &&
        (span.italic===undefined || typeof span.italic==='boolean') && (span.link===undefined || linkName(span.link));
    });
  });
}

export function textGroups(blocks:TextBlock[]){
  const groups:{kind:TextBlock['kind'];items:TextBlock[]}[]=[];
  for(const block of blocks){
    const last=groups[groups.length-1];
    if(block.kind!=='paragraph' && last?.kind===block.kind) last.items.push(block);
    else groups.push({kind:block.kind,items:[block]});
  }
  return groups;
}

export function validMediaUrl(url:unknown):url is string{
  return typeof url==='string' && url.length<=2048 &&
    /^https:\/\/[a-z0-9.-]+(?::[0-9]{1,5})?\/[^\s\\$#]+$/i.test(url);
}
export function mediaIssue(node:{source?:unknown;label?:unknown;mediaKind?:unknown;poster?:unknown;captions?:unknown;captionLanguage?:unknown;transcript?:unknown}){
  if(node.mediaKind!=='video' && node.mediaKind!=='audio') return 'choose video or audio';
  if(typeof node.label!=='string' || !node.label.trim()) return 'provide a player label';
  if(!validMediaUrl(node.source) || (node.poster!=null && !validMediaUrl(node.poster)) ||
    (node.captions!=null && !validMediaUrl(node.captions))) return 'use static HTTPS media URLs';
  if(node.transcript!=null && (typeof node.transcript!=='string'||!node.transcript.trim()||node.transcript.length>12000))
    return 'provide a transcript of up to 12000 characters';
  if(!node.transcript && (!node.captions || node.mediaKind==='audio')) return 'provide video captions or a transcript, and a transcript for audio';
  if(node.captions && (node.mediaKind!=='video' || typeof node.captionLanguage!=='string' || !/^[a-z]{2}$/.test(node.captionLanguage)))
    return 'provide a two-letter video caption language';
  return undefined;
}
export function validCodeField(value:unknown):value is string{
  return typeof value==='string' && /^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(value) &&
    !['__proto__','constructor','prototype'].includes(value);
}
export function screenIssues(screen: Record<string, unknown>,screenIds?:readonly string[],supported?:readonly string[]) {
  if (!screen || typeof screen !== 'object') return ['Invalid screen'];
  const issue = compatibilityIssue(screen,supported);
  const errors = issue ? [issue] : [];
  if (JSON.stringify(screen).includes('/__sample__/')) errors.push('Replace sample endpoints before release');
  for (const feature of inferredCapabilities(screen)) {
    if (feature !== 'collection.v1' && feature !== 'textArea.v1' && feature !== 'choices.v1' && feature !== 'multiSelect.v1' && feature !== 'form.v1' && feature !== 'actionBar.v1' && feature !== 'dataRegion.v1' && feature !== 'stack.v1' && feature !== 'listDetail.v1' && feature !== 'buttonIcon.v1' && feature !== 'actionPanel.v1' && feature !== 'feedback.v1' && feature !== 'segments.v1' && feature !== 'carousel.v1' && feature !== 'imageViewer.v1' && feature !== 'avatar.v1' && feature !== 'formattedInput.v1' && feature !== 'quantity.v1' && feature !== 'slider.v1' && feature !== 'formattedText.v1' && feature !== 'attachments.v1' && feature !== 'locationPicker.v1' && feature !== 'inputSuggestions.v1' && feature !== 'codeDisplay.v1' && feature !== 'mediaPlayer.v1' && feature !== 'documentViewer.v1' && feature !== 'signatureCapture.v1' && feature !== 'verification.v1' && feature !== 'checkout.v1' && feature !== 'messaging.v1' && feature !== 'inbox.v1' && feature !== 'handoff.v1') continue;
    if (screen.schemaVersion !== 2 || !Array.isArray(screen.requiredCapabilities) || !screen.requiredCapabilities.includes(feature))
      errors.push('Use schema version 2 and declare ' + feature);
  }
  if (screen.schemaVersion !== 2) return errors;
  errors.push(...feedbackIssues(screen));
  const barEdges = new Set<string>();
  const ids = new Set<string>();
  const fields = new Set<string>();
  const sources = new Set<string>();
  const rules = screen.validation as Record<string, unknown> | undefined;
  function inspect(item: unknown, path: string, form?: {count:number}, repeated = false, stackChild = false, decorative = false) {
    if (!item || typeof item !== 'object') { errors.push(path + ' requires a component'); return; }
    const node = item as Record<string, unknown>;
    if (stackChild && node.type !== 'stack_layer') errors.push(path + ' must be a Stack layer');
    if (decorative && (!['image','text','icon','divider','row','column','spacer'].includes(String(node.type)) ||
        events.some(key => node[key] != null))) errors.push(path + ' cannot put a control or action inside a decorative layer');
    if (node.type === 'stack' || node.type === 'stack_layer') {
      if (node.then != null || node.else != null || node.template != null)
        errors.push(path + ' must use children for Stack content');
      if (node.decorative === true && events.some(key => node[key] != null))
        errors.push(path + ' cannot attach actions to a decorative layer');
      const numberIn = (key:string, min:number, max:number) => {
        const value=node[key];
        if (value != null && (typeof value !== 'number' || !Number.isFinite(value) || value<min || value>max))
          errors.push(path + ' needs ' + key + ' between ' + min + ' and ' + max);
      };
      if (node.type === 'stack') {
        numberIn('stackHeight',48,1600);
        numberIn('stackRadius',0,96);
        if (!Array.isArray(node.children) || !node.children.length) errors.push(path+' needs a Stack layer');
      } else {
        if (!stackChild) errors.push(path + ' needs a Stack parent');
        if (node.anchor != null && (typeof node.anchor !== 'string' || !stackAnchors.includes(node.anchor))) errors.push(path+' has an invalid anchor');
        if (node.decorative != null && typeof node.decorative !== 'boolean') errors.push(path+' needs a Boolean decorative flag');
        numberIn('inset',0,96);
        if ((node.gradientFrom || node.gradientTo) && !validGradient(node.gradientFrom,node.gradientTo))
          errors.push(path+' needs two hex gradient colors');
      }
    }
    if (typeof node.id === 'string') {
      if (ids.has(node.id)) errors.push(path + ' repeats ID ' + node.id);
      ids.add(node.id);
    }
    if (['stepper','input','location_picker','signature_capture','file_upload','slider','range_selector','quantity_selector','select','checkbox','radio_group','segmented_control','switch'].includes(String(node.type)) && !node.id)
      errors.push(path + ' needs a unique field or stepper ID');
    if (['input','location_picker','signature_capture','file_upload','slider','range_selector','quantity_selector','select','checkbox','radio_group','segmented_control','switch'].includes(String(node.type)) && typeof node.id === 'string') {
      if (form && repeated) errors.push(path + ' cannot repeat form field IDs');
      if (form) form.count++;
      fields.add(node.id);
      const binding = String(node.bind || (typeof node.value === 'string' && node.value.startsWith('$state.')
        ? node.value : node.id)).replace(/^\$state\./, '');
      sources.add(binding);
    }
    if (node.type === 'input' && (node.secureEntry || (node.props as { secureEntry?: boolean })?.secureEntry))
      errors.push(path + ' uses masked input. Device qualification is required before release.');
    if(node.type==='messages'){
      if(repeated || !validCodeField(node.threadId) ||
         (node.allowAttachments!==undefined && typeof node.allowAttachments!=='boolean') ||
         !plainRecord(node,['type','id','threadId','label','allowAttachments','style','visible']))
        errors.push(path+' needs a static host thread alias and no embedded messages or composer state');
    }
    if(node.type==='payment_result'){
      if(repeated || !plainRecord(node,['type','id','label','style','visible']))
        errors.push(path+' must show the current host payment without embedded data or result overrides');
    }
    if(node.type==='document_viewer'){
      const key=node.dataSource;
      const sources=screen.dataSources as Record<string,{method?:string;api?:string;cachePolicy?:string}>|undefined;
      const source=typeof key==='string' && key && sources && Object.prototype.hasOwnProperty.call(sources,key)?sources[key]:undefined;
      if(!source || source.method!=='GET' || source.cachePolicy!=='no-cache' || typeof source.api!=='string' || !source.api.trim())
        errors.push(path+' needs a configured no-cache GET document reference');
      if(typeof node.label!=='string'||!node.label.trim()) errors.push(path+' needs a document title');
      if(['allowShare','allowDownload'].some(k=>node[k]!==undefined && typeof node[k]!=='boolean'))
        errors.push(path+' needs boolean share and download options');
      if(['source','url','uri','value','file','bytes','onPress','headers','reference','html'].some(k=>k in node))
        errors.push(path+' must use a host-approved document reference without inline data or actions');
    }
    if(node.type==='media_player'){
      const problem=mediaIssue(node);
      if(problem) errors.push(path+' '+problem);
      if([node.source,node.poster,node.captions].some(url=>typeof url==='string' && url.startsWith('https://media.example.invalid/')))
        errors.push(path+' replace sample media before release');
      if(node.autoPlay || node.autoplay || node.playInBackground) errors.push(path+' requires user-initiated foreground playback');
    }
    if(node.type==='code_display'){
      const key=node.dataSource;
      const sources=screen.dataSources as Record<string,{method?:string;api?:string;cachePolicy?:string}>|undefined;
      const source=typeof key==='string' && key && sources && Object.prototype.hasOwnProperty.call(sources,key)?sources[key]:undefined;
      if(!source || source.method!=='GET' || source.cachePolicy!=='no-cache' || typeof source.api!=='string' || !source.api.trim())
        errors.push(path+' needs a configured no-cache GET source for display codes');
      if(node.codeFormat!=='qr' && node.codeFormat!=='code-128') errors.push(path+' supports only qr and code-128');
      const names=[node.valueField,node.expiryField,...(node.fallbackField===undefined?[]:[node.fallbackField])];
      if(!names.every(validCodeField) || new Set(names).size!==names.length)
        errors.push(path+' needs distinct payload, expiry and optional alternative ID field names');
      if(node.value!=null || node.onScan!=null || node.onPress!=null)
        errors.push(path+' must read a code from its source without inline values or scan actions');
    }
    if(node.type==='location_picker'){
      if(!validPlaces(node.places)) errors.push(path+' needs 1–50 unique places with ID, name, address and valid latitude and longitude');
      if(repeated || typeof node.id!=='string' || !node.id.trim()) errors.push(path+' needs a stable location field ID');
      if(['allowCoordinates','useCurrentLocation'].some(k=>node[k]!==undefined && typeof node[k]!=='boolean') ||
         (node.useCurrentLocation && !node.allowCoordinates)) errors.push(path+' requires allowCoordinates for current location');
    }
    if(node.type==='signature_capture'){
      if(repeated || typeof node.id!=='string' || !validCodeField(node.id) ||
         (node.bind!=null && (typeof node.bind!=='string' || !validCodeField(node.bind.replace(/^\$state\./,'')))))
        errors.push(path+' needs a stable signature field and state key');
      if(typeof node.consentId!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(node.consentId) ||
        typeof node.consentText!=='string'||!node.consentText.trim()||node.consentText.length>1500||node.consentText.includes('$'))
        errors.push(path+' needs literal consent text and a versioned consent ID');
      if(['value','signature','strokes','bytes','image','base64','uri','url','attachmentId','onPress','props'].some(k=>k in node))
        errors.push(path+' must use host capture without embedded signature data');
    }
    if(node.type==='file_upload'){
      if(!attachmentPolicy(node)) errors.push(path+' needs unique PDF, PNG or JPEG MIME types and a positive integer byte limit');
      if(repeated || typeof node.id!=='string' || !/^[a-zA-Z_][a-zA-Z0-9_-]*$/.test(node.id))
        errors.push(path+' needs a stable, non-repeating attachment field ID');
      if(['value','onPress','url','uploadUrl','endpoint','uri','file','headers'].some(key=>key in node))
        errors.push(path+' must use host attachment handling and onChange/onError');
    }
    if (node.type === 'input') {
      const format=node.inputFormat ?? 'text';
      if(node.suggestionsSource!=null){
        const key=node.suggestionsSource;
        const sources=screen.dataSources as Record<string,{method?:string;api?:string}>|undefined;
        const source=typeof key==='string' && key && sources && Object.prototype.hasOwnProperty.call(sources,key)?sources[key]:undefined;
        if(!source || source.method!=='GET' || typeof source.api!=='string' || !source.api.trim() || source.api.includes('$'))
          errors.push(path+' suggestions need a configured static GET source');
        if(format!=='text' || node.secureEntry || node.multiline || (node.props as {secureEntry?:boolean})?.secureEntry)
          errors.push(path+' suggestions require a plain single-line input');
      }
      if(!['text','number','phone','currency'].includes(String(format)) || typeof format!=='string') errors.push(path+' needs a valid inputFormat');
      if(format!=='text' && (node.secureEntry || node.multiline || node.maxLength!=null || (node.props as {secureEntry?:boolean})?.secureEntry))
        errors.push(path+' formatted fields cannot use multiline, secureEntry or maxLength');
      if(format==='currency' && (typeof node.currencyCode!=='string' || !/^[A-Z]{3}$/.test(node.currencyCode)))
        errors.push(path+' needs a three-letter uppercase currencyCode');
      if(format!=='currency' && node.currencyCode!=null) errors.push(path+' currencyCode requires currency format');
      if(format!=='currency' && format!=='number' && [node.minValue,node.maxValue,node.fractionDigits].some(v=>v!=null))
        errors.push(path+' numeric bounds and precision require number or currency');
      if(node.fractionDigits!=null && (!Number.isInteger(node.fractionDigits) || Number(node.fractionDigits)<0 || Number(node.fractionDigits)>12))
        errors.push(path+' needs fractionDigits from 0 to 12');
      if([node.minValue,node.maxValue].some(v=>v!=null && !validBound(v)) || Number(node.minValue)>Number(node.maxValue))
        errors.push(path+' needs valid bounds with minValue no greater than maxValue');
      if (node.maxLength != null && (!Number.isSafeInteger(node.maxLength) || Number(node.maxLength) < 1))
        errors.push(path + ' needs a positive integer maxLength');
      if (node.multiline != null && typeof node.multiline !== 'boolean') errors.push(path + ' needs a Boolean multiline value');
    }
    if(node.type==='image'){
      if(node.avatar!=null && typeof node.avatar!=='boolean') errors.push(path+' needs a Boolean avatar flag');
      if(node.avatar===true){
        if(typeof node.alt!=='string' || !node.alt.trim()) errors.push(path+' needs a full name as avatar alt text');
        if(node.avatarSize!=null && (!Number.isInteger(node.avatarSize) || Number(node.avatarSize)<32 || Number(node.avatarSize)>120))
          errors.push(path+' needs avatarSize between 32 and 120');
        if(node.avatarFallback!=null && node.avatarFallback!=='icon' && node.avatarFallback!=='initials')
          errors.push(path+' needs icon or initials as avatarFallback');
        if(node.aspectRatio!=null) errors.push(path+' uses a square avatar and cannot set aspectRatio');
      }
      if(node.aspectRatio!=null && !imageRatio(node.aspectRatio)) errors.push(path+' needs a positive width:height aspectRatio');
      if(node.fallbackSource!=null && (typeof node.fallbackSource!=='string' || !node.fallbackSource.trim()))
        errors.push(path+' needs a nonempty fallbackSource');
      if(node.zoomable!=null && typeof node.zoomable!=='boolean') errors.push(path+' needs a Boolean zoomable flag');
      if(node.zoomable && (decorative || node.onPress!=null || typeof node.alt!=='string' || !node.alt.trim()))
        errors.push(path+' zoom needs alt text and cannot use onPress or decorative placement');
    }
    if(node.type==='carousel'){
      if(node.gallery!=null && typeof node.gallery!=='boolean') errors.push(path+' needs a Boolean gallery flag');
      if(node.gallery && Array.isArray(node.children) && node.children.some(child=>child?.type!=='image' || child.avatar ||
        typeof child.alt!=='string' || !child.alt.trim() || child.onPress!=null))
        errors.push(path+' gallery needs image children with alt text and no onPress');
      for(const key of ['id','label','bind','nextLabel','prevLabel'])
        if((key==='id' || key==='label' || node[key]!=null) && (typeof node[key]!=='string' || !String(node[key]).trim()))
          errors.push(path+' needs a nonempty '+key);
      if(node.pageHeight!=null && (!Number.isInteger(node.pageHeight) || Number(node.pageHeight)<80 || Number(node.pageHeight)>1200))
        errors.push(path+' needs pageHeight between 80 and 1200');
      if(node.initialPage!=null && (!Number.isSafeInteger(node.initialPage) || Number(node.initialPage)<0))
        errors.push(path+' needs a nonnegative initialPage');
      if(!Array.isArray(node.children) || !node.children.length) errors.push(path+' needs page children');
      if(node.dataSource!=null){
        const key=typeof node.dataSource==='string'?node.dataSource.replace(/^\$data\./,''):'';
        if(!key || !Object.prototype.hasOwnProperty.call(screen.dataSources ?? {},key))
          errors.push(path+' needs a configured array source');
        if(!Array.isArray(node.children) || node.children.length!==1) errors.push(path+' needs one page template');
      }
    }
    if (node.type === 'inline_banner') {
      if(typeof node.value!=='string' || !node.value.trim()) errors.push(path+' needs a banner message');
      if(node.tone!=null && (typeof node.tone!=='string' || !['info','success','warning','error'].includes(node.tone)))
        errors.push(path+' needs a valid banner tone');
      if(node.dataSource!=null) {
        const key=typeof node.dataSource==='string' ? node.dataSource.replace(/^\$data\./,'') : '';
        const sources=screen.dataSources as Record<string,{method?:string}>|undefined;
        if(!key || sources?.[key]?.method!=='GET') errors.push(path+' needs a configured GET source for retry');
      }
    }
    if (node.type === 'data_region') {
      const key = typeof node.dataSource === 'string' ? node.dataSource.replace(/^\$data\./,'') : '';
      const sources = screen.dataSources as Record<string,{method?:string}> | undefined;
      if (!key || !sources || !Object.prototype.hasOwnProperty.call(sources,key) || sources[key]?.method !== 'GET')
        errors.push(path + ' needs a configured GET source for retry');
      if (!Array.isArray(node.children) || !node.children.length) errors.push(path + ' needs content');
      else for (const child of node.children) {
        if (child?.type !== 'collection_view') continue;
        if (!/^body\.children\[\d+\]$/.test(path)) errors.push(path + ' must be at screen level to contain a collection');
        if (String(child.dataSource).replace(/^\$data\./,'') !== key) errors.push(path + ' must use the same source as its collection');
      }
    }
    if (node.type === 'collection_view') {
      if (typeof node.dataSource !== 'string' || !Object.prototype.hasOwnProperty.call(screen.dataSources ?? {}, node.dataSource.replace(/^\$data\./, '')))
        errors.push(path + ' needs a configured data source');
      if (node.displayMode != null && (typeof node.displayMode !== 'string' || !['list','grid','adaptive','history','inbox'].includes(node.displayMode)))
        errors.push(path + ' needs list, grid, adaptive, history or inbox');
      if(node.displayMode==='inbox'){
        const source=String(node.dataSource??'').replace(/^\$data\./,'');
        const config=(screen.dataSources as Record<string,{method?:string;cachePolicy?:string}>|undefined)?.[source];
        const step=node.onPress as Record<string,unknown>|undefined;
        if(!validCodeField(source)||config?.method!=='GET'||config.cachePolicy!=='no-cache')
          errors.push(path+' inbox requires a no-cache GET source');
        if(step?.action!=='api_submit'||step.method!=='POST'||typeof step.api!=='string'||!step.api.trim()||
          step.responseKey!==source||!plainRecord(step.bodyTemplate,['id'])||step.bodyTemplate.id!=='$item.id'||!step.onError)
          errors.push(path+' inbox requires a mark-as-read POST with $item.id, matching response key and error feedback');
      }
      if(node.displayMode==='history' && node.onPress) errors.push(path+' history rows are read-only');
      if (node.splitView != null && typeof node.splitView !== 'boolean') errors.push(path + ' needs a Boolean splitView');
      if (node.detailActionLabel != null && (typeof node.detailActionLabel !== 'string' || !node.detailActionLabel.trim()))
        errors.push(path + ' needs a valid detailActionLabel');
      for (const key of ['idField','titleField','detailField','categoryField','priceField'])
        if (node[key] != null && (typeof node[key] !== 'string' || !String(node[key]).trim())) errors.push(path + ' needs a valid ' + key);
    }
    if (node.type === 'comparison_list') {
      if (typeof node.dataSource !== 'string' || !Object.prototype.hasOwnProperty.call(screen.dataSources ?? {}, node.dataSource.replace(/^\$data\./, '')))
        errors.push(path + ' needs a configured data source');
      if (!Array.isArray(screen.requiredCapabilities) || !screen.requiredCapabilities.includes('comparison.v1'))
        errors.push(path + ' requires comparison.v1');
    }
    if(node.type==='text' && node.blocks!=null){
      if(node.onPress!=null || node.numberOfLines!=null) errors.push(path+' formatted text cannot use onPress or numberOfLines');
      if(!validTextBlocks(node.blocks)) errors.push(path+' needs valid formatted text blocks with literal spans and no markup');
      else for(const block of node.blocks) for(const span of block.spans){
        if(span.link && (decorative || !textDestination(span.link,screen.actions,screenIds)))
          errors.push(path+' needs a named link to one allowed local screen for '+span.link);
      }
    }
    if(node.type==='slider' || node.type==='range_selector'){
      if(typeof node.label!=='string' || !node.label.trim()) errors.push(path+' needs a slider label');
      if(node.unit!=null && typeof node.unit!=='string') errors.push(path+' needs a text unit');
      if(!sliderModel(node as FieldFormat)) errors.push(path+' needs increasing bounds, a positive increment dividing the span (up to six decimals), and aligned starting values in order');
    }
    if(node.type==='quantity_selector'){
      if(typeof node.label!=='string' || !node.label.trim()) errors.push(path+' needs a quantity label');
      const min=node.minValue ?? 0,max=node.maxValue ?? Number.MAX_SAFE_INTEGER,step=node.increment ?? 1;
      if(!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || Number(min)<0 || Number(max)<Number(min))
        errors.push(path+' needs nonnegative integer bounds with minValue no greater than maxValue');
      if(!Number.isSafeInteger(step) || Number(step)<1) errors.push(path+' needs a positive integer increment');
      if(node.stockBinding!=null && (typeof node.stockBinding!=='string' ||
        !/^\$(?:state|data)(?:\.[A-Za-z_]\w*)+$/.test(node.stockBinding) ||
        node.stockBinding==='$state.'+String(node.bind || node.id).replace(/^\$state\./,'')))
        errors.push(path+' needs an independent $state or $data stockBinding');
    }
    if (node.type==='segmented_control') {
      if (!Array.isArray(node.options) || node.options.length<2) errors.push(path+' needs at least two segments');
      else {
        if (node.options.some(o=>typeof o?.label!=='string' || !o.label.trim() || typeof o.value!=='string' ||
            !o.value.trim() || (o.disabled!=null && typeof o.disabled!=='boolean'))) errors.push(path+' needs labelled segments with string values and Boolean disabled flags');
        if (node.initialValue!=null && !node.options.some(o=>o?.value===node.initialValue && !o.disabled))
          errors.push(path+' initialValue must match an enabled segment');
      }
    }
    if ((node.type === 'radio_group' || node.type === 'segmented_control' || node.type === 'switch') && (typeof node.label !== 'string' || !node.label.trim()))
      errors.push(path + ' needs a label');
    if(node.type==='radio_group'){
      for(const prop of ['rating','showStars','allowClear']){
        if(node[prop]!=null && typeof node[prop]!=='boolean') errors.push(path+' needs a Boolean '+prop);
      }
      if(!node.rating && (node.showStars || node.allowClear)) errors.push(path+' needs rating mode for stars or clearing');
      if(node.rating && Array.isArray(node.options)){
        const options=node.options;
        if(options.length<2 || options.length>11 || !options.some(o=>o && !o.disabled) ||
          options.some((o,i)=>typeof o?.label!=='string' || !o.label.trim() || typeof o.value!=='string' ||
            !/^(?:[0-9]|10)$/.test(o.value) || (i>0 && Number(o.value)<=Number(options[i-1]?.value))))
          errors.push(path+' needs ordered rating choices with labels and increasing string scores from 0 to 10');
      }
    }
    if (node.type === 'radio_group' && (!Array.isArray(node.options) || !node.options.length))
      errors.push(path + ' needs radio options');
    if (node.type === 'select') {
      if (node.multiple != null && typeof node.multiple !== 'boolean') errors.push(path + ' needs a Boolean multiple value');
      if ((node.selectionLimit != null || node.optionsSource) && !node.multiple) errors.push(path + ' needs multiple mode');
      if (node.selectionLimit != null && (!Number.isSafeInteger(node.selectionLimit) || Number(node.selectionLimit)<1))
        errors.push(path + ' needs a positive integer selection limit');
      if (node.optionsSource && (typeof node.optionsSource !== 'string' || !Object.prototype.hasOwnProperty.call(screen.dataSources ?? {},node.optionsSource.replace(/^\$data\./,''))))
        errors.push(path + ' needs a configured options source');
    }
    if ((node.type === 'select' || node.type === 'radio_group' || node.type === 'segmented_control') && Array.isArray(node.options)) {
      const values = new Set<string>();
      for (const option of node.options) {
        if (!option?.label || !option.value || values.has(option.value))
          errors.push(path + ' needs labels and unique option values');
        values.add(option?.value);
      }
    }
    if (node.type === 'conditional' && !node.then && !node.else && !node.children)
      errors.push(path + ' needs a branch');
    if (node.type === 'step') for (const field of stepFields(node.validateFields))
      if (!Array.isArray(rules?.[field])) errors.push(path + ' needs validation for ' + field);
    if (node.type === 'bottom_sheet' && node.presentation != null && node.presentation !== 'sheet') {
      if (node.presentation !== 'menu' && node.presentation !== 'dialog') errors.push(path + ' needs sheet, menu or dialog presentation');
      if (typeof node.title !== 'string' || !node.title.trim()) errors.push(path + ' needs a panel title');
      if (node.triggerLabel != null && (typeof node.triggerLabel !== 'string' || !node.triggerLabel.trim()))
        errors.push(path + ' needs a nonempty trigger label');
      const items = Array.isArray(node.children) ? node.children : [];
      if (!items.some(child=>child?.type === 'button')) errors.push(path + ' needs a labelled action button');
      items.forEach((child,i)=>{
        const at = path + '.children[' + i + ']';
        if (child?.type === 'button') {
          if (typeof child.label !== 'string' || !child.label.trim() || child.iconOnly)
            errors.push(at + ' needs a visible action label');
          if (!child.onPress || (Array.isArray(child.onPress) && !child.onPress.length)) errors.push(at + ' needs an onPress action');
        } else if (node.presentation !== 'dialog' || !['text','divider','image'].includes(child?.type) ||
            events.some(event=>child[event] != null)) errors.push(at + ' is not supported in this action panel');
      });
    }
    if (node.type === 'button' && (node.icon != null || node.iconOnly != null || node.floating != null)) {
      if (typeof node.label !== 'string' || !node.label.trim()) errors.push(path + ' needs a nonempty accessible label');
      if ((node.iconOnly || node.icon != null) && (typeof node.icon !== 'string' || !node.icon.trim()))
        errors.push(path + ' needs an icon name');
      if (node.iconPosition != null && node.iconPosition !== 'left' && node.iconPosition !== 'right')
        errors.push(path + ' needs left or right iconPosition');
      for (const flag of ['floating','iconOnly'])
        if (node[flag] != null && typeof node[flag] !== 'boolean') errors.push(path + ' needs a Boolean ' + flag);
      if (node.floating === true) {
        if (!/^body\.children\[\d+\]$/.test(path) ||
            !['column','row','card','scroll','safe_area_view'].includes(String((screen.body as {type?:string})?.type)))
          errors.push(path + ' floating button must be a direct child of the screen layout');
        if (barEdges.has('floating')) errors.push(path + ' duplicates the floating button');
        barEdges.add('floating');
      }
    }
    if (node.type === 'action_bar') {
      const edge = node.placement ?? 'bottom';
      if (!/^body\.children\[\d+\]$/.test(path) ||
          !['column','row','card','scroll','safe_area_view'].includes(String((screen.body as {type?:string})?.type)))
        errors.push(path + ' must be a direct child of the screen layout');
      if (edge !== 'top' && edge !== 'bottom') errors.push(path + ' needs top or bottom placement');
      else if (barEdges.has(edge)) errors.push(path + ' duplicates the ' + edge + ' action bar');
      else barEdges.add(edge);
      if (!Array.isArray(node.children) || !node.children.length) errors.push(path + ' needs content');
      for (const prop of ['barPadding','gap']) {
        const value = node[prop];
        if (value != null && (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 64))
          errors.push(path + ' needs ' + prop + ' between 0 and 64');
      }
    }
    if (node.type === 'form') {
      if (form) errors.push(path + ' cannot nest forms');
      form = {count:0};
      if (typeof node.label !== 'string' || !node.label.trim()) errors.push(path + ' needs a submit label');
      if (!node.onPress || (Array.isArray(node.onPress) && !node.onPress.length)) errors.push(path + ' needs a submit action');
    }
    const repeatChildren = repeated || node.type === 'repeater' || (node.type==='carousel' && !!node.dataSource);
    if (Array.isArray(node.children)) node.children.forEach((child, i) => {
      if (node.type === 'stepper' && child?.type !== 'step') errors.push(path + ' only accepts steps');
      inspect(child, path + '.children[' + i + ']', form, repeatChildren, node.type === 'stack', decorative || (node.type === 'stack_layer' && node.decorative === true));
    });
    for (const slot of ['then', 'else', 'template']) if (node[slot]) inspect(node[slot], path + '.' + slot, form, repeatChildren, false, decorative);
    if (node.type === 'form' && !form?.count) errors.push(path + ' needs a field');
  }
  inspect(screen.body, 'body');
  for (const key of Object.keys(rules ?? {})) {
    if (!fields.has(key) && !sources.has(key)) errors.push('Check validation for missing field ' + key);
  }
  return errors;
}

// Emit all effects of a forward step only in the successful validation branch.
export function stepActions<T extends { action: string; payload?: Record<string, unknown> }>(
  id: string, from: number, to: number | null, completed: number[], validate: unknown,
  callback: T | T[] | undefined, title?: string,
) {
  const actions: Record<string, unknown>[] = [];
  if (to === null || to > from) actions.push({ action: 'update_state', key: '__stepper_completed_' + id,
    value: JSON.stringify(Array.from(new Set([...completed, from]))) });
  if (to !== null) actions.push({ action: 'update_state', key: '__stepper_' + id, value: to });
  for (const action of Array.isArray(callback) ? callback : callback ? [callback] : []) {
    actions.push(to === null ? { ...action } : { ...action,
      payload: { ...action.payload, stepIndex: to, stepTitle: title ?? '' } });
  }
  const fields = stepFields(validate);
  if (fields.length && (to === null || to > from)) return [{ action: 'validate', fields, onValid: actions }];
  return actions;
}

// A deferred step owns the rest of the sequence. Only its positive branch resumes it.
export function sequence<T extends { action: string; onSuccess?: T | T[]; onValid?: T | T[] }>(
  actions: T[],
): T[] {
  const index = actions.findIndex(step =>
    ['validate','confirm','share_link','call','open_directions','checkout','verify_identity','api_submit','api_call','media_pick','capture_camera'].includes(step.action));
  if (index < 0 || index === actions.length - 1) return actions;
  const step = actions[index];
  const branch = step.action === 'validate' ? 'onValid' : 'onSuccess';
  const existing = step[branch];
  const callbacks = existing ? (Array.isArray(existing) ? existing : [existing]) : [];
  return [...actions.slice(0, index), { ...step, [branch]: [...callbacks, ...actions.slice(index + 1)] }];
}

// Only lift direct children. Keep original references on screens without bars.
export function screenRegions<T extends {type:string; placement?:string; floating?:boolean}>(children:T[]) {
  const top:T[] = [], bottom:T[] = [];
  for (const node of children) {
    if (node.type === 'action_bar') (node.placement === 'top' ? top : bottom).push(node);
  }
  const floating = (node:T)=>node.type === 'button' && node.floating === true;
  bottom.unshift(...children.filter(floating));
  const body = top.length || bottom.length ? children.filter(n=>n.type !== 'action_bar' && !floating(n)) : children;
  return {top,body,bottom};
}

const stackAnchors = ['fill','top-start','top-center','top-end','center-start','center','center-end','bottom-start','bottom-center','bottom-end'];
export function validGradient(from:unknown, to:unknown) {
  return [from,to].every(value=>typeof value === 'string' && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(value));
}

export function layerAlignment(anchor='top-start') {
  const [vertical,horizontal='center']=(typeof anchor === 'string' ? anchor : 'top-start').split('-');
  return {
    justifyContent: vertical==='bottom' ? 'flex-end' : vertical==='center' ? 'center' : 'flex-start',
    alignItems: anchor==='fill' ? 'stretch' : horizontal==='end' ? 'flex-end' : horizontal==='center' ? 'center' : 'flex-start',
  } as const;
}

export type PanelAnchor = {x:number;y:number;width:number;height:number};
export function menuPlacement(anchor:PanelAnchor, width:number, height:number, rtl:boolean, inset=12) {
  const panelWidth=Math.max(0,Math.min(288,width-2*inset));
  const left=Math.max(inset,Math.min(width-panelWidth-inset,rtl?anchor.x:anchor.x+anchor.width-panelWidth));
  const below=height-inset-anchor.y-anchor.height-6;
  const above=anchor.y-inset-6;
  const up=below<240 && above>below;
  const maxHeight=Math.max(0,Math.min(420,height-2*inset,up?above:below));
  return {width:panelWidth,left,maxHeight,...(up?{bottom:Math.max(inset,height-anchor.y+6)}:{top:Math.max(inset,anchor.y+anchor.height+6)})};
}

export function imageRatio(value:unknown):number|undefined {
  if(typeof value!=='string' || !/^\d{1,5}(?:\.\d+)?:\d{1,5}(?:\.\d+)?$/.test(value)) return;
  const [w,h]=value.split(':').map(Number);
  const ratio=w/h;
  return ratio>=0.05 && ratio<=20 ? ratio : undefined;
}
