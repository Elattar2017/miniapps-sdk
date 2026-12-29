import assert from 'node:assert/strict';
import test from 'node:test';
import { check, changes, inventory } from '../coverage';
import {screenIssues} from '../../src/schema/screen-contract';
import { analyze, create, edit, operations, unwrap } from '../draft';
import { call } from '../tools';
import { surfaces, palette } from '../inventory';
import { starterScreen } from '../../../web-frontend/apps/web/src/lib/screen-starters';
import { validateScreen } from '../../cli/commands/validate';

test('the reviewed baseline covers the entire workspace and detects additions, removals and enhancements', () => {
  assert.ok(check(false).tools);
  const before = inventory();
  const after: Record<string, string> = {
    ...before,
    'portal/extra': 'covered',
    'components/input': 'changed',
  };
  delete after['host/InboxScreen'];
  assert.deepEqual(changes(before, after).sort(), ['components/input', 'host/InboxScreen', 'portal/extra']);
});

test('starter exports exactly match the portal and preserve the sample release guard', () => {
  for (const starter of ['blank', 'booking', 'support', 'catalog', 'directory', 'adaptive','address','inbox'] as const) {
    const output = create('home', starter);
    assert.deepEqual(output.draft.schemaJson, starterScreen('home', starter));
    assert.equal(output.saved, false);
    assert.deepEqual(
      output.preflight.errors,
      starter === 'blank' ? [] : ['Screen "home" Replace sample endpoints before release'],
    );
  }
});

test('every palette component can be inserted into a valid parent using real editor operations', async () => {
  for (const component of palette) {
    const info = (await call('describe_component', { type: component })) as {
      root: boolean;
      parents: string[];
    };
    const ops: unknown[] = [];
    if (!info.root) {
      const parent = info.parents[0];
      assert.ok(parent, component);
      ops.push({ op: 'insert', component: parent });
    }
    ops.push({ op: 'insert', component, parent: info.root ? '/body' : '/body/children/0' });
    const result = edit(create('start', 'blank').draft, operations.parse(ops));
    assert.ok(JSON.stringify(result.draft.schemaJson).includes('"type":"' + component + '"'), component);
    assert.ok(!JSON.stringify(result).includes('"_id"'));
  }
});

test('conditional slots, reserved nodes and descendant moves cannot replace content', () => {
  const start = create('home', 'blank').draft;
  const ops = [
    { op: 'insert', component: 'conditional' },
    { op: 'insert', component: 'card', parent: '/body/children/0', branch: 'then' },
  ];
  const result = edit(start, operations.parse(ops));
  const original = JSON.stringify(result.draft);
  const attempt = (step: object) => edit(result.draft, operations.parse([step]));
  assert.throws(() => attempt(ops[1]), /occupied/);
  assert.throws(
    () => attempt({ op: 'move', path: '/body/children/0', parent: '/body/children/0/then' }),
    /inside itself/,
  );
  assert.throws(
    () => attempt({ op: 'update', path: '/body/children/0', props: { then: {} } }),
    /tree operations/,
  );

  assert.throws(
    () => attempt({ op: 'insert', component: 'input', props: { secureEntry: true } }),
    /qualification/,
  );
  assert.equal(JSON.stringify(result.draft), original);
  const repaired = attempt({ op: 'insert', component: 'text', parent: '/body/children/0', branch: 'else' });
  assert.equal(repaired.preflight.valid, true);
});

test('screen validation covers nested branches, invalid callbacks and unresolved references', async () => {
  const screen = (body: unknown) => ({ id: 'sample', title: 'Example', schemaVersion: 2, body });
  const nested = screen({
    type: 'conditional',
    visible: '$state.show',
    then: { type: 'button', label: 'A', variant: 'bad-variant' },
  });
  assert.equal(validateScreen(nested, 'sample', ['sample']).valid, false);
  for (const draft of [
    nested,
    screen({ type: 'made_up' }),
    screen({ type: 'stepper', id: 'w', children: [] }),
    screen({ type: 'button', onPress: { action: 'run_action', ref: 'missing' } }),
    screen({ type: 'button', onPress: { action: 'confirm', onCancel: { action: 'invalid' } } }),
    screen({ type: 'comparison_list', dataSource: 'plans' }),
    screen({ type: 'input', id: 'pin', props: { secureEntry: true, value: 'synthetic' } }),
  ]) {
    assert.equal(analyze(draft).valid, false);
  }
  await assert.rejects(call('plan_actions', { steps: [{ action: 'navigate' }] }), /requires screen/);
  await assert.rejects(call('plan_actions', { steps: [{ action: 'api_call' }] }), /dataSource/);
  assert.ok(surfaces.validation.includes('required'));
});

test('tools reject signed data, unsafe input, excessive depth and unexpected effects', async () => {
  const screen = create('home', 'blank').draft;
  await assert.rejects(
    call('edit_screen', { screen: { ...screen, signature: 'signature' }, operations: [] }),
    /unsigned/,
  );
  await assert.rejects(call('edit_screen', JSON.parse('{"__proto__":{"unsafe":1}}')), /Reserved/);
  await assert.rejects(
    call('check_route', { method: 'GET', path: 'https://example.invalid', service: 'operator' }),
    /Invalid/,
  );
  await assert.rejects(call('publish', {}), /Unknown/);
  let nested: unknown = null;
  for (let i = 0; i < 55; i++) nested = [nested];
  await assert.rejects(call('validate_screen', { screen: nested }), /deeply/);
  await assert.rejects(call('validate_screen', { screen: { token: 'x'.repeat(513000) } }), /512 KB/);
});

test('revision previews preserve the create-only and stale-revision rules', async () => {
  const screen = create('home', 'blank').draft;
  const revision = 'a'.repeat(64);
  const mode = 'replace';
  const existing = [{ screenId: 'home', revision }];
  for (const expectedRevision of [undefined, 'b'.repeat(64), revision]) {
    const r = (await call('prepare_screen_save', { screen, existing, mode, expectedRevision })) as {
      conflict: boolean;
      saved: boolean;
    };
    assert.equal(r.conflict, expectedRevision !== revision);
    assert.equal(r.saved, false);
  }
  await assert.rejects(
    call('prepare_screen_save', { screen, existing, mode: 'create', expectedRevision: revision }),
    /cannot carry/,
  );
});

test('directory and new field modes are checked even when capability declarations are stripped', async () => {
  const draft = create('home','directory').draft.schemaJson;
  const screen = {...draft, dataSources:{items:{api:'/items',method:'GET'}}};
  assert.equal(analyze(screen).valid,true);
  const missing = {...screen,requiredCapabilities:[]};
  assert.equal(analyze(missing).valid,false);
  const host = await call('check_host',{screen:missing,supported:['fields.v2']}) as {compatible:boolean};
  assert.equal(host.compatible,false);
  const result = edit(create('home','blank').draft,operations.parse([
    {op:'insert',component:'input',props:{id:'note',multiline:true,maxLength:200}},
    {op:'insert',component:'radio_group'},
    {op:'insert',component:'switch'},
    {op:'insert',component:'select',props:{id:'topics',multiple:true,selectionLimit:2}},
  ]));
  assert.equal(result.preflight.valid,true,JSON.stringify(result.preflight.errors));
  assert.deepEqual(new Set(result.draft.schemaJson.requiredCapabilities as string[]),new Set(['fields.v2','choices.v1','textArea.v1','multiSelect.v1']));
  const bad = {...screen,body:{type:'collection_view',dataSource:'missing'}};
  assert.equal(analyze(bad).valid,false);
});

test('form authoring requires a field, submit action and compatible host', async () => {
  const blank = create('home','blank').draft;
  const form = edit(blank, operations.parse([{op:'insert',component:'form'}]));
  assert.equal(form.preflight.valid,false);
  const edited = edit(form.draft,operations.parse([
    {op:'update',path:'/body/children/0',props:{label:'Save',onPress:{action:'show_toast',message:'Saved'}}},
    {op:'insert',component:'input',parent:'/body/children/0',props:{id:'name',label:'Name'}},
  ]));
  assert.equal(edited.preflight.valid,true,JSON.stringify(edited.preflight.errors));
  assert.deepEqual(edited.draft.schemaJson.requiredCapabilities,['form.v1','fields.v2']);
  const old = await call('check_host',{screen:edited.draft,supported:['fields.v2']}) as {compatible:boolean};
  assert.equal(old.compatible,false);
  const nested = {...edited.draft.schemaJson,body:{type:'form',label:'Save',onPress:{action:'go_back'},
    children:[edited.draft.schemaJson.body]}};
  assert.ok(analyze(nested).errors.some(error=>error.includes('cannot nest forms')));
  const repeat = (type:string) => analyze({...edited.draft.schemaJson,body:{
    type:'form',label:'Save',onPress:{action:'go_back'},children:[
      {type:'input',id:'name'},{type:'repeater',dataSource:'$state.rows',template:{type,id:'row',value:'Item'}},
    ],
  }});
  assert.ok(repeat('input').errors.some(error=>error.includes('cannot repeat form field IDs')));
  assert.ok(!repeat('text').errors.some(error=>error.includes('cannot repeat form field IDs')));
});

test('AI authors a toolbar and pinned action and reports older hosts and duplicate edges',async()=>{
  const result = edit(create('home','blank').draft,operations.parse([
    {op:'section',name:'Top toolbar'},
    {op:'insert',component:'action_bar'},
    {op:'update',path:'/body/children/1/children/0',props:{label:'Save',onPress:{action:'show_toast',message:'Saved'}}},
  ]));
  assert.equal(result.preflight.valid,true,JSON.stringify(result.preflight.errors));
  assert.deepEqual(result.draft.schemaJson.requiredCapabilities,['actionBar.v1']);
  const old = await call('check_host',{screen:result.draft,supported:['fields.v2']}) as {compatible:boolean};
  assert.equal(old.compatible,false);
  const duplicate=edit(result.draft,operations.parse([{op:'insert',component:'action_bar'}]));
  assert.ok(duplicate.preflight.errors.some(error=>error.includes('duplicates the bottom')));
  const search=await call('find_features',{surface:'components',query:'sticky'}) as {items:{name:string}[]};
  assert.ok(search.items.some(item=>item.name==='action_bar'));
});

test('data regions restrict retries to GET, require the feature and explain stale or offline states',async()=>{
  const good={...create('items','directory').draft.schemaJson,dataSources:{items:{method:'GET',api:'/items'}}};
  assert.equal(analyze(good).valid,true);
  const write={...good,dataSources:{items:{method:'POST',api:'/items'}}};
  assert.ok(analyze(write).errors.some(error=>error.includes('GET source')));
  const host=await call('check_host',{screen:{...good,requiredCapabilities:[]},supported:['collection.v1']}) as {compatible:boolean};
  assert.equal(host.compatible,false);
  const search=await call('find_features',{surface:'components',query:'offline'}) as {items:{name:string}[]};
  assert.ok(search.items.some(i=>i.name==='data_region'));
  const offline=await call('simulate_request',{region:'offline'}) as {showContent:boolean;action:string};
  assert.equal(offline.showContent,false);
  assert.equal(offline.action,'Retry');
  const stale=await call('simulate_request',{region:'staleOffline',locale:'ar'}) as {showContent:boolean;message:string};
  assert.equal(stale.showContent,true);
  assert.match(stale.message,/آخر بيانات/);
  await assert.rejects(call('simulate_request',{region:'ready',method:'POST'}),/GET/);
});

test('AI composes layered offers and guards against hidden actions and unsupported hosts',async()=>{
  const offer=edit(create('offers','blank','Offers').draft,operations.parse([{op:'section',name:'Offer banner'}]));
  assert.equal(offer.preflight.valid,true,JSON.stringify(offer.preflight.errors));
  assert.deepEqual(offer.draft.schemaJson.requiredCapabilities,['stack.v1']);
  const old=await call('check_host',{screen:{...offer.draft.schemaJson,requiredCapabilities:[]},supported:[]}) as {compatible:boolean};
  assert.equal(old.compatible,false);
  const hidden=edit(offer.draft,operations.parse([{op:'update',path:'/body/children/0/children/3',props:{decorative:true}}]));
  assert.ok(hidden.preflight.errors.some(e=>e.includes('decorative layer')));
  const info=await call('describe_component',{type:'stack_layer'}) as {parents:string[];root:boolean};
  assert.deepEqual(info.parents,['stack']);
  assert.equal(info.root,false);
  const search=await call('find_features',{surface:'components',query:'overlay layer'}) as {items:{name:string}[]};
  assert.ok(search.items.some(i=>i.name==='stack_layer'));
});

test('adaptive directory has editor parity and rejects older hosts even without declarations',async()=>{
  const draft=create('items','directory').draft;
  const result=edit(draft,operations.parse([{op:'update',path:'/body/children/0/children/0',
    props:{displayMode:'adaptive',splitView:false,detailActionLabel:'Open'}}]));
  const screen={...result.draft.schemaJson,dataSources:{items:{method:'GET',api:'/items'}}};
  assert.ok((result.draft.schemaJson.requiredCapabilities as string[]).includes('listDetail.v1'));
  assert.equal(analyze(screen).valid,true);
  const host=await call('check_host',{screen:{...screen,requiredCapabilities:[]},supported:['collection.v1','dataRegion.v1']}) as {compatible:boolean};
  assert.equal(host.compatible,false);
  const resultSet=await call('find_features',{surface:'components',query:'adaptive list'}) as {items:{name:string}[]};
  assert.ok(resultSet.items.some(i=>i.name==='collection_view'));
});

test('AI can discover, insert and validate a named floating icon action',async()=>{
  const output=edit(create('actions','blank').draft,operations.parse([{op:'section',name:'Floating action'}]));
  assert.equal(output.preflight.valid,true);
  assert.deepEqual(output.draft.schemaJson.requiredCapabilities,['buttonIcon.v1']);
  const supported=await call('check_host',{screen:{...output.draft.schemaJson,requiredCapabilities:[]},supported:[]}) as {compatible:boolean};
  assert.equal(supported.compatible,false);
  const search=await call('find_features',{surface:'components',query:'floating action button'}) as {items:{name:string}[]};
  assert.ok(search.items.some(i=>i.name==='button'));
  const missing=edit(output.draft,operations.parse([{op:'update',path:'/body/children/0',props:{label:' '}}]));
  assert.ok(missing.preflight.errors.some(e=>e.includes('accessible label')));
});

test('AI authors named menu and dialog choices and detects unlabelled or unsupported actions',async()=>{
  const output=edit(create('choices','blank').draft,operations.parse(['Action menu','Action dialog'].map(name=>({op:'section',name}))));
  assert.equal(output.preflight.valid,true,JSON.stringify(output.preflight.errors));
  assert.deepEqual(output.draft.schemaJson.requiredCapabilities,['actionPanel.v1']);
  const old=await call('check_host',{screen:{...output.draft.schemaJson,requiredCapabilities:[]},supported:[]}) as {compatible:boolean};
  assert.equal(old.compatible,false);
  for(const query of ['action menu','action dialog']){
    const search=await call('find_features',{surface:'components',query}) as {items:{name:string}[]};
    assert.ok(search.items.some(i=>i.name==='bottom_sheet'));
  }
  const bad=edit(output.draft,operations.parse([{op:'update',path:'/body/children/0/children/0',props:{label:' '}}]));
  assert.ok(bad.preflight.errors.some(e=>e.includes('visible action label')));
});

test('AI authors Undo, discovers snackbars and blocks older hosts and write retries',async()=>{
  const output=edit(create('saved','blank').draft,operations.parse([{op:'section',name:'Remove with Undo'}]));
  assert.equal(output.preflight.valid,true,JSON.stringify(output.preflight.errors));
  assert.ok((output.draft.schemaJson.requiredCapabilities as string[]).includes('feedback.v1'));
  const old=await call('check_host',{screen:{...output.draft.schemaJson,requiredCapabilities:[]},supported:['branches.v2']}) as {compatible:boolean};
  assert.equal(old.compatible,false);
  const search=await call('find_features',{surface:'actions',query:'snackbar'}) as {items:{name:string}[]};
  assert.deepEqual(search.items.map(i=>i.name).sort(),['show_toast','update_state']);
  const info=await call('describe_action',{action:'update_state'}) as {feedbackExample:{undoMessage:string}};
  assert.ok(info.feedbackExample.undoMessage);
  const screen={...create('saved','blank').draft.schemaJson,requiredCapabilities:['feedback.v1'],
    body:{type:'inline_banner',value:'Offline',dataSource:'items'},dataSources:{items:{method:'POST',api:'/items'}}};
  assert.ok(analyze(screen).errors.some(e=>e.includes('configured GET')));
});

test('AI can find a local period selector, insert it and detect disabled defaults and missing host support',async()=>{
  const result=edit(create('periods','blank').draft,operations.parse([{op:'section',name:'Period selector'}]));
  assert.equal(result.preflight.valid,true,JSON.stringify(result.preflight.errors));
  assert.deepEqual(new Set(result.draft.schemaJson.requiredCapabilities as string[]),new Set(['fields.v2','segments.v1']));
  const search=await call('find_features',{surface:'components',query:'time period'}) as {items:{name:string}[]};
  assert.ok(search.items.some(i=>i.name==='segmented_control'));
  const old=await call('check_host',{screen:{...result.draft.schemaJson,requiredCapabilities:[]},supported:['fields.v2','choices.v1']}) as {compatible:boolean};
  assert.equal(old.compatible,false);
  const blocked=edit(result.draft,operations.parse([{op:'update',path:'/body/children/0',props:{
    options:[{label:'Week',value:'week',disabled:true},{label:'Month',value:'month'}]}}]));
  assert.ok(blocked.preflight.errors.some(e=>e.includes('enabled segment')));
});

test('AI authors a highlights pager, rejects extra template pages and checks host support',async()=>{
  const out=edit(create('highlights','blank').draft,operations.parse([{op:'section',name:'Highlights carousel'}]));
  assert.equal(out.preflight.valid,true,JSON.stringify(out.preflight.errors));
  assert.deepEqual(out.draft.schemaJson.requiredCapabilities,['carousel.v1']);
  const result=await call('find_features',{surface:'components',query:'pager'}) as {items:{name:string}[]};
  assert.ok(result.items.some(i=>i.name==='carousel'));
  const old=await call('check_host',{screen:{...out.draft.schemaJson,requiredCapabilities:[]},supported:[]}) as {compatible:boolean};
  assert.equal(old.compatible,false);
  const bad=edit(out.draft,operations.parse([{op:'update',path:'/body/children/0',props:{dataSource:'items'}}]));
  assert.ok(bad.preflight.errors.some(m=>m.includes('one page template')));
});

test('AI inserts an offline gallery and checks viewer capability, labels and discoverability',async()=>{
  const out=edit(create('photos','blank').draft,operations.parse([{op:'section',name:'Image gallery'}]));
  assert.equal(out.preflight.valid,true,JSON.stringify(out.preflight.errors));
  assert.deepEqual(new Set(out.draft.schemaJson.requiredCapabilities as string[]),new Set(['imageViewer.v1','carousel.v1']));
  const results=await call('find_features',{surface:'components',query:'image gallery'}) as {items:{name:string}[]};
  assert.deepEqual(results.items.map(i=>i.name).sort(),['carousel','image']);
  const old=await call('check_host',{screen:{...out.draft.schemaJson,requiredCapabilities:[]},supported:['carousel.v1']}) as {compatible:boolean};
  assert.equal(old.compatible,false);
  const bad=edit(out.draft,operations.parse([{op:'update',path:'/body/children/0/children/0',props:{alt:''}}]));
  assert.ok(bad.preflight.errors.some(e=>e.includes('alt text')));
});

test('AI finds both identity components and validates the named avatar presets',async()=>{
  const out=edit(create('people','blank').draft,operations.parse(['Avatar','Identity row'].map(name=>({op:'section',name}))));
  assert.equal(out.preflight.valid,true,JSON.stringify(out.preflight.errors));
  assert.deepEqual(out.draft.schemaJson.requiredCapabilities,['avatar.v1']);
  const results=await call('find_features',{surface:'components',query:'identity row'}) as {items:{name:string}[]};
  assert.deepEqual(results.items.map(i=>i.name).sort(),['image','row']);
  const old=await call('check_host',{screen:{...out.draft.schemaJson,requiredCapabilities:[]},supported:[]}) as {compatible:boolean};
  assert.equal(old.compatible,false);
  const bad=edit(out.draft,operations.parse([{op:'update',path:'/body/children/1/children/0',props:{alt:''}}]));
  assert.ok(bad.preflight.errors.some(e=>e.includes('full name')));
});

test('AI can create, discover and validate all formatted fields',async()=>{
  const names=['Number field','Currency field','Phone field'];
  const out=edit(create('order','blank').draft,operations.parse(names.map(name=>({op:'section',name}))));
  assert.equal(out.preflight.valid,true,JSON.stringify(out.preflight.errors));
  assert.deepEqual(new Set(out.draft.schemaJson.requiredCapabilities as string[]),new Set(['formattedInput.v1','fields.v2']));
  for(const name of names){
    const results=await call('find_features',{surface:'components',query:name.toLowerCase()}) as {items:{name:string}[]};
    assert.ok(results.items.some(item=>item.name==='input'));
  }
  const info=await call('describe_component',{type:'input'}) as {usage:string};
  assert.match(info.usage,/minorUnits/);
  const old=await call('check_host',{screen:{...out.draft.schemaJson,requiredCapabilities:[]},supported:['fields.v2']}) as {compatible:boolean};
  assert.equal(old.compatible,false);
  const bad=edit(out.draft,operations.parse([{op:'update',path:'/body/children/1',props:{currencyCode:'',fractionDigits:15}}]));
  assert.ok(bad.preflight.errors.some(e=>e.includes('currencyCode')));
  assert.ok(bad.preflight.errors.some(e=>e.includes('fractionDigits')));
});

test('AI creates quantity controls, checks host compatibility and rejects invalid increments',async()=>{
  const out=edit(create('cart','blank').draft,operations.parse([{op:'insert',component:'quantity_selector',
    props:{id:'units',increment:2,stockBinding:'$data.product.stock'}}]));
  assert.equal(out.preflight.valid,true,JSON.stringify(out.preflight.errors));
  assert.deepEqual(new Set(out.draft.schemaJson.requiredCapabilities as string[]),new Set(['quantity.v1','fields.v2']));
  const search=await call('find_features',{surface:'components',query:'stock'}) as {items:{name:string}[]};
  assert.ok(search.items.some(i=>i.name==='quantity_selector'));
  const info=await call('describe_component',{type:'quantity_selector'}) as {usage:string};
  assert.match(info.usage,/stockBinding/);
  const old=await call('check_host',{screen:{...out.draft.schemaJson,requiredCapabilities:[]},supported:['fields.v2']}) as {compatible:boolean};
  assert.equal(old.compatible,false);
  const bad=edit(out.draft,operations.parse([{op:'update',path:'/body/children/0',props:{increment:-1}}]));
  assert.ok(bad.preflight.errors.some(m=>m.includes('increment')));
});

test('AI creates sliders with separate live and commit actions and validates range endpoints',async()=>{
  const out=edit(create('filters','blank').draft,operations.parse([
    {op:'insert',component:'slider',props:{id:'discount',onChange:{action:'update_state',key:'preview',value:'$event.value'}}},
    {op:'insert',component:'range_selector',props:{id:'price',unit:'EGP',startValue:10,endValue:90,
      onCommit:{action:'update_state',key:'applied',value:'$event.value'}}}]));
  assert.equal(out.preflight.valid,true,JSON.stringify(out.preflight.errors));
  assert.deepEqual(new Set(out.draft.schemaJson.requiredCapabilities as string[]),new Set(['fields.v2','slider.v1']));
  const found=await call('find_features',{surface:'components',query:'slider'}) as {items:{name:string}[]};
  for(const type of ['slider','range_selector']){
    assert.ok(found.items.some(i=>i.name===type));
    const info=await call('describe_component',{type}) as {usage:string};
    assert.match(info.usage,/onCommit/);
  }
  assert.ok(surfaces.events.includes('onCommit'));
  const old=await call('check_host',{screen:{...out.draft.schemaJson,requiredCapabilities:[]},supported:['fields.v2']}) as {compatible:boolean};
  assert.equal(old.compatible,false);
  const bad=edit(out.draft,operations.parse([{op:'update',path:'/body/children/1',props:{startValue:95}}]));
  assert.ok(bad.preflight.errors.some(m=>m.includes('in order')));
});

test('AI authors a rating input and a read-only score with matching zero semantics',async()=>{
  const names=['Rating input','Rating display'];
  const out=edit(create('feedback','blank').draft,operations.parse(names.map(name=>({op:'section',name}))));
  assert.equal(out.preflight.valid,true,JSON.stringify(out.preflight.errors));
  assert.deepEqual(new Set(out.draft.schemaJson.requiredCapabilities as string[]),new Set(['fields.v2','choices.v1']));
  const search=await call('find_features',{surface:'components',query:'rating'}) as {items:{name:string}[]};
  for(const type of ['radio_group','text']) assert.ok(search.items.some(item=>item.name===type));
  const info=await call('describe_component',{type:'radio_group'}) as {usage:string};
  assert.match(info.usage,/allowClear/);
  const bad=edit(out.draft,operations.parse([{op:'update',path:'/body/children/0',props:{options:[{label:'Only',value:'1'}]}}]));
  assert.ok(bad.preflight.errors.some(e=>e.includes('ordered rating')));
  const {resolveExpressions}=await import('../../../web-frontend/apps/web/src/lib/preview-expression-engine');
  const {ExpressionEngine}=await import('../../src/schema/ExpressionEngine');
  const engine=new ExpressionEngine();
  const body=out.draft.schemaJson.body as {children:{value:string}[]};
  const expression=body.children[1].value;
  for(const rating of [undefined,null,'',0,'0','5']){
    const expected=rating==null || rating===''?'Not rated':String(rating)+' / 5';
    assert.equal(resolveExpressions(expression,{state:{rating}}),expected);
    assert.equal(engine.resolveExpressions(expression,{state:{rating}}),expected);
  }
});

test('AI builds both event sections and preserves the native timeline fixture and host checks',async()=>{
  const source={events:{api:'/orders/events',method:'GET',cachePolicy:'no-cache'}};
  const found=await call('find_features',{surface:'components',query:'timeline'}) as {items:{name:string}[]};
  for(const type of ['repeater','conditional','collection_view']) assert.ok(found.items.some(i=>i.name===type));
  for(const name of ['Timeline and status tracker','Event history']){
    const out=edit(create('orders','blank').draft,operations.parse([
      {op:'configure',settings:{dataSources:source}},{op:'section',name}]));
    assert.equal(out.preflight.valid,true,JSON.stringify(out.preflight.errors));
    const short=name.startsWith('Timeline');
    assert.deepEqual(new Set(out.draft.schemaJson.requiredCapabilities as string[]),new Set(['dataRegion.v1',short?'branches.v2':'collection.v1']));
    const old=await call('check_host',{screen:{...out.draft.schemaJson,requiredCapabilities:[]},supported:['dataRegion.v1']}) as {compatible:boolean};
    assert.equal(old.compatible,false);
    if(short){
      const body=out.draft.schemaJson.body as {children:{children:unknown[]}[]};
      assert.deepEqual(body.children[0].children[0],require('../../__tests__/fixtures/timeline.json'));
    }
  }
});

test('AI builds receipts from a GET source, preserves supplied total bindings and offers an inline action',async()=>{
  const found=await call('find_features',{surface:'components',query:'receipt'}) as {items:{name:string}[]};
  for(const type of ['data_region','repeater','row']){
    assert.ok(found.items.some(i=>i.name===type));
    const info=await call('describe_component',{type}) as {usage:string};
    assert.match(info.usage,/receipt/i);
  }
  const source={receipt:{api:'/cart/receipt',method:'GET',cachePolicy:'no-cache'}};
  for(const name of ['Receipt and price summary','Receipt with action']){
    const out=edit(create('summary','blank').draft,operations.parse([
      {op:'configure',settings:{dataSources:source}},{op:'section',name}]));
    assert.equal(out.preflight.valid,true,JSON.stringify(out.preflight.errors));
    assert.deepEqual(new Set(out.draft.schemaJson.requiredCapabilities as string[]),new Set(['dataRegion.v1','branches.v2']));
    const body=out.draft.schemaJson.body as {children:{children:unknown[]}[]};
    const fixture=structuredClone(require('../../__tests__/fixtures/receipt.json'));
    if(name==='Receipt with action') fixture.then.children.push({type:'button',label:'Done',variant:'primary',fullWidth:true,onPress:{action:'go_back'}});
    assert.deepEqual(body.children[0].children[0],fixture);
    const old=await call('check_host',{screen:{...out.draft.schemaJson,requiredCapabilities:[]},supported:['dataRegion.v1']}) as {compatible:boolean};
    assert.equal(old.compatible,false);
  }
  const missing=edit(create('summary','blank').draft,operations.parse([{op:'section',name:'Receipt and price summary'}]));
  assert.ok(missing.preflight.errors.some(e=>e.includes('GET source')));
});

test('AI discovers formatted text, validates named navigation and rejects executable markup',async()=>{
  const search=await call('find_features',{surface:'components',query:'formatted text'}) as {items:{name:string}[]};
  assert.ok(search.items.some(i=>i.name==='text'));
  const ops=[{op:'section',name:'Formatted text'},
    {op:'configure',settings:{actions:{openInfo:[{action:'navigate',screen:'info'}]}}},
    {op:'insert',component:'text',props:{value:'Details',blocks:[{kind:'paragraph',spans:[{text:'Details',link:'openInfo'}]}]}}];
  const screen=create('guide','blank').draft;
  const result=await call('edit_screen',{screen,operations:ops,screens:['guide','info']}) as ReturnType<typeof edit>;
  assert.equal(result.preflight.valid,true,JSON.stringify(result.preflight.errors));
  assert.deepEqual(result.draft.schemaJson.requiredCapabilities,['formattedText.v1']);
  const bad=edit(screen,operations.parse(ops),['guide']);
  assert.ok(bad.preflight.errors.some(e=>e.includes('allowed local screen')));
  const unsafe=edit(result.draft,operations.parse([{op:'update',path:'/body/children/1',
    props:{blocks:[{kind:'paragraph',spans:[{text:'<script>bad()</script>'}]}]}}]),['guide','info']);
  assert.ok(unsafe.preflight.errors.some(e=>e.includes('markup')));
  const old=await call('check_host',{screen:{...result.draft.schemaJson,requiredCapabilities:[]},supported:[]}) as {compatible:boolean};
  assert.equal(old.compatible,false);
});

test('AI can author an attachment and checks support even without declared capabilities',async()=>{
  const found=await call('find_features',{surface:'components',query:'attachment'}) as {items:{name:string}[]};
  assert.ok(found.items.some(item=>item.name==='file_upload'));
  const result=edit(create('attachments','blank').draft,operations.parse([{op:'section',name:'Document attachment'}]));
  assert.ok(result.preflight.errors.some(e=>e.includes('attachments.v1')));
  const screen=result.draft.schemaJson;
  const supported=['attachments.v1','fields.v2'];
  const checked=await call('check_host',{screen,supported}) as {compatible:boolean;preflight:{valid:boolean}};
  assert.equal(checked.compatible,true);
  assert.equal(checked.preflight.valid,true,JSON.stringify(checked));
  const old=await call('check_host',{screen:{...screen,requiredCapabilities:[]},supported:['fields.v2']}) as {compatible:boolean};
  assert.equal(old.compatible,false);
  for(const props of [{accept:['image/*']},{maxSize:0},{accept:[]}]){
    const invalid=edit(result.draft,operations.parse([{op:'update',path:'/body/children/0',props}]));
    assert.ok(analyze(invalid.draft.schemaJson,undefined,supported).errors.some(e=>e.includes('MIME types')));
  }
});

test('AI discovers location picker, inserts branches and validates capabilities and pins',async()=>{
  const found=await call('find_features',{surface:'components',query:'map'}) as {items:{name:string}[]};
  assert.ok(found.items.some(item=>item.name==='location_picker'));
  const out=await call('edit_screen',{screen:create('delivery','blank').draft,
    operations:[{op:'section',name:'Branch finder'}]}) as ReturnType<typeof edit>;
  assert.equal(out.preflight.valid,true);
  assert.deepEqual(out.draft.schemaJson.requiredCapabilities,['locationPicker.v1','fields.v2']);
  const old=await call('check_host',{screen:{...out.draft.schemaJson,requiredCapabilities:[]},supported:['fields.v2']}) as {compatible:boolean};
  assert.equal(old.compatible,false);
  const pin={id:'branch',name:'Branch',address:'Sample',latitude:0,longitude:0};
  for(const props of [{places:[]},{places:[pin,pin]},{places:[{...pin,longitude:181}]},{useCurrentLocation:true}]){
    const edited=edit(out.draft,operations.parse([{op:'update',path:'/body/children/0',props}]));
    assert.equal(edited.preflight.valid,false);
  }
  const inserted=edit(create('finder','blank').draft,operations.parse([{op:'insert',component:'location_picker',
    props:{allowCoordinates:true,useCurrentLocation:true,places:[pin]}}]));
  assert.equal(inserted.preflight.valid,true,JSON.stringify(inserted.preflight.errors));
});

test('AI authors country-specific addresses and validates optional lookup sources',async()=>{
  const found=await call('find_features',{surface:'components',query:'address form'}) as {items:{name:string}[]};
  assert.ok(found.items.some(item=>item.name==='input'));
  const result=await call('create_screen',{screenId:'address',starter:'address'}) as ReturnType<typeof create>;
  const screen=JSON.parse(JSON.stringify(result.draft.schemaJson).replaceAll('/__sample__/','/approved/'));
  assert.equal(analyze(screen).valid,true);
  const branch=screen.body.children[2];
  const {ExpressionEngine}=require('../../src/schema/ExpressionEngine');
  const engine=new ExpressionEngine();
  for(const deliveryCountry of ['EG','US']){
    const state={deliveryCountry,egCity:'City A',usCity:'City B',deliveryInstructions:'Side door',egDistrict:'East',usZip:'01234'};
    const form=engine.evaluate(branch.condition,{state})?branch.then:branch.else;
    const body=engine.resolveObjectExpressions(form.onPress.bodyTemplate,{state});
    assert.equal(body.country,deliveryCountry);
    assert.equal(body.city,deliveryCountry==='EG'?'City A':'City B');
    assert.equal(body.instructions,'Side door');
    assert.equal(body.zip,deliveryCountry==='US'?'01234':undefined);
    assert.equal(body.district,deliveryCountry==='EG'?'East':undefined);
  }
  const us=branch.then.onPress.bodyTemplate;
  const eg=branch.else.onPress.bodyTemplate;
  assert.deepEqual(Object.keys(us).sort(),['country','street','unit','city','state','zip','instructions'].sort());
  assert.deepEqual(Object.keys(eg).sort(),['country','street','unit','city','governorate','district','instructions'].sort());
  assert.equal(us.instructions,eg.instructions);
  assert.equal(eg.city,'$state.egCity');
  assert.equal(us.city,'$state.usCity');
  const old=await call('check_host',{screen:{...screen,requiredCapabilities:[]},supported:screen.requiredCapabilities.filter((x:string)=>x!=='inputSuggestions.v1')}) as {compatible:boolean};
  assert.equal(old.compatible,false);
  screen.dataSources.egCities.method='POST';
  assert.ok(analyze(screen).errors.some(e=>e.includes('static GET')));
  screen.dataSources.egCities.method='GET';
  screen.dataSources.egCities.api='/cities?q=$state.egCity';
  assert.ok(analyze(screen).errors.some(e=>e.includes('static GET')));
  delete screen.dataSources.egCities;
  delete branch.else.children.find((node:{id:string})=>node.id==='egCity').suggestionsSource;
  assert.equal(analyze(screen).valid,true);
});

test('AI creates both display codes, checks host support and rejects unsafe pass bindings',async()=>{
  const found=await call('find_features',{surface:'components',query:'loyalty pass'}) as {items:{name:string}[]};
  assert.ok(found.items.some(item=>item.name==='code_display'));
  const start=create('membership','blank').draft;
  const section={op:'section',name:'Loyalty pass'};
  assert.ok(edit(start,operations.parse([section])).preflight.errors.some(e=>e.includes('no-cache GET')));
  const configure={op:'configure',settings:{dataSources:{pass:{api:'/membership/current',method:'GET',cachePolicy:'no-cache'}}}};
  const out=await call('edit_screen',{screen:start,operations:[configure,section]}) as ReturnType<typeof edit>;
  assert.equal(out.preflight.valid,true,JSON.stringify(out.preflight.errors));
  assert.deepEqual(out.draft.schemaJson.requiredCapabilities,['codeDisplay.v1']);
  const old=await call('check_host',{screen:{...out.draft.schemaJson,requiredCapabilities:[]},supported:[]}) as {compatible:boolean};
  assert.equal(old.compatible,false);
  const update=(props:Record<string,string>)=>edit(out.draft,operations.parse([{op:'update',path:'/body/children/0',props}]));
  assert.equal(update({codeFormat:'code-128'}).preflight.valid,true);
  assert.equal(update({fallbackField:'token'}).preflight.valid,false);
  assert.equal(update({expiryField:'constructor'}).preflight.valid,false);
  const invalid=JSON.parse(JSON.stringify(out.draft.schemaJson));
  invalid.body.children[0].codeFormat='unknown';
  invalid.dataSources.pass.cachePolicy='cache-first';
  const errors=analyze(invalid).errors;
  assert.ok(errors.some(e=>e.includes('no-cache GET')));
  assert.ok(errors.some(e=>e.includes('qr and code-128')));
});

test('AI authors captioned video and audio with explicit media host qualification',async()=>{
  const found=await call('find_features',{surface:'components',query:'audio player'}) as {items:{name:string}[]};
  assert.ok(found.items.some(item=>item.name==='media_player'));
  const out=edit(create('media','blank').draft,operations.parse([{op:'section',name:'Captioned video'},{op:'section',name:'Audio lesson'}]));
  assert.deepEqual(out.draft.schemaJson.requiredCapabilities,['mediaPlayer.v1']);
  assert.ok(out.preflight.errors.some(e=>e.includes('sample media')));
  const screen=JSON.parse(JSON.stringify(out.draft.schemaJson).replaceAll('media.example.invalid','example.org'));
  assert.equal(analyze(screen).valid,false);
  const supported=['mediaPlayer.v1'];
  assert.equal(analyze(screen,undefined,supported).valid,true);
  const check=await call('check_host',{screen:{...screen,requiredCapabilities:[]},supported:[]}) as {compatible:boolean};
  assert.equal(check.compatible,false);
  const [video,audio]=screen.body.children;
  delete video.transcript;
  assert.equal(analyze(screen,undefined,supported).valid,true);
  delete audio.transcript;
  video.source='http://example.org/clip';
  const errors=analyze(screen,undefined,supported).errors;
  assert.ok(errors.some(e=>e.includes('transcript')));
  assert.ok(errors.some(e=>e.includes('HTTPS')));
});

test('AI discovers and configures a private document reader independently of upload',async()=>{
  const found=await call('find_features',{surface:'components',query:'document viewer'}) as {items:{name:string}[]};
  assert.ok(found.items.some(item=>item.name==='document_viewer'));
  const ops=[{op:'configure',settings:{dataSources:{document:{api:'/current/statement',method:'GET',cachePolicy:'no-cache'}}}},
    {op:'section',name:'Statement reader'}];
  const out=await call('edit_screen',{screen:create('docs','blank').draft,operations:ops}) as ReturnType<typeof edit>;
  assert.deepEqual(out.draft.schemaJson.requiredCapabilities,['documentViewer.v1']);
  const screen=JSON.parse(JSON.stringify(out.draft.schemaJson));
  const supported=['documentViewer.v1'];
  assert.equal(analyze(screen,undefined,supported).valid,true);
  assert.equal(analyze(screen).valid,false);
  assert.equal(screen.body.children[0].allowShare,undefined);
  assert.equal(screen.body.children[0].allowDownload,undefined);
  const old=await call('check_host',{screen:{...screen,requiredCapabilities:[]},supported:['attachments.v1']}) as {compatible:boolean};
  assert.equal(old.compatible,false);
  screen.dataSources.document.cachePolicy='network-first';
  screen.body.children[0].source='file:///private';
  screen.body.children[0].allowShare='true';
  const errors=analyze(screen,undefined,supported).errors;
  assert.ok(errors.some(e=>e.includes('no-cache GET')));
  assert.ok(errors.some(e=>e.includes('host-approved')));
  assert.ok(errors.some(e=>e.includes('boolean share')));
});

test('AI configures consent capture and rejects embedded marks and unsupported hosts',async()=>{
  const found=await call('find_features',{surface:'components',query:'signature capture'}) as {items:{name:string}[]};
  assert.ok(found.items.some(item=>item.name==='signature_capture'));
  const out=await call('edit_screen',{screen:create('delivery','blank').draft,operations:[{op:'section',name:'Delivery signature'}]}) as ReturnType<typeof edit>;
  const screen=JSON.parse(JSON.stringify(out.draft.schemaJson));
  const supported=['signatureCapture.v1','fields.v2'];
  assert.deepEqual(screen.requiredCapabilities,supported);
  assert.equal(analyze(screen,undefined,supported).valid,true);
  assert.equal(analyze(screen).valid,false);
  const old=await call('check_host',{screen:{...screen,requiredCapabilities:[]},supported:['fields.v2','attachments.v1']}) as {compatible:boolean};
  assert.equal(old.compatible,false);
  Object.assign(screen.body.children[0],{consentText:'$state.text',strokes:[1]});
  const errors=analyze(screen,undefined,supported).errors;
  assert.ok(errors.some(e=>e.includes('literal consent')));
  assert.ok(screenIssues(screen,undefined,supported).some(e=>e.includes('embedded signature')));
  assert.equal(JSON.stringify(unwrap(screen)).includes('strokes'),false);
});

test('AI can discover and plan verification without collecting credentials',async()=>{
  const found=await call('find_features',{surface:'actions',query:'biometric'}) as {items:{name:string}[]};
  assert.ok(found.items.some(item=>item.name==='verify_identity'));
  const info=await call('describe_action',{action:'verify_identity'}) as {example:Record<string,unknown>};
  assert.deepEqual(info.example,{action:'verify_identity',challengeMethod:'one_time_code'});
  const result=await call('plan_actions',{steps:[info.example,{action:'go_back'}]}) as {continuation:unknown[]};
  assert.deepEqual(result.continuation,[{...info.example,onSuccess:[{action:'go_back'}]}]);
  await assert.rejects(call('plan_actions',{steps:[{...info.example,otp:'private'}]}),/credentials/);
  await assert.rejects(call('plan_actions',{steps:[{...info.example,challengeMethod:'custom'}]}),/verification method/);
  const out=edit(create('verify','blank').draft,operations.parse([{op:'section',name:'Verify identity'}]));
  const screen=out.draft.schemaJson;
  assert.equal(analyze(screen,undefined,['verification.v1']).valid,true);
  const old=await call('check_host',{screen:{...screen,requiredCapabilities:[]},supported:['actions.v2']}) as {compatible:boolean};
  assert.equal(old.compatible,false);
});

test('AI checkout requires an approved host, never supplies payment inputs and gates continuation',async()=>{
  const found=await call('find_features',{surface:'components',query:'payment result'}) as {items:{name:string}[]};
  assert.ok(found.items.some(item=>item.name==='payment_result'));
  const info=await call('describe_action',{action:'checkout'}) as {example:Record<string,unknown>};
  assert.deepEqual(info.example,{action:'checkout'});
  const next={action:'navigate',screen:'orders'};
  const plan=await call('plan_actions',{steps:[info.example,next]}) as {continuation:unknown[]};
  assert.deepEqual(plan.continuation,[{action:'checkout',onSuccess:[next]}]);
  await assert.rejects(call('plan_actions',{steps:[{action:'checkout',amount:10}]}),/checkout callbacks/);
  await assert.rejects(call('plan_actions',{steps:[{action:'checkout',cardNumber:'private'}]}),/credentials/);
  const out=await call('edit_screen',{screen:create('pay','blank').draft,operations:[{op:'section',name:'Checkout and result'}]}) as ReturnType<typeof edit>;
  const screen=out.draft.schemaJson;
  assert.deepEqual(screen.requiredCapabilities,['checkout.v1']);
  assert.equal(analyze(screen,undefined,['checkout.v1']).valid,true);
  const old=await call('check_host',{screen:{...screen,requiredCapabilities:[]},supported:['verification.v1']}) as {compatible:boolean};
  assert.equal(old.compatible,false);
});

test('AI builds a host-scoped support conversation without embedded records',async()=>{
  const found=await call('find_features',{surface:'components',query:'chat'}) as {items:{name:string}[]};
  assert.ok(found.items.some(item=>item.name==='messages'));
  const out=await call('edit_screen',{screen:create('support','blank').draft,operations:[{op:'section',name:'Support conversation'}]}) as ReturnType<typeof edit>;
  const screen=JSON.parse(JSON.stringify(out.draft.schemaJson));
  const node=screen.body.children[0];
  assert.deepEqual(node,{type:'messages',label:'Support messages',threadId:'support'});
  assert.deepEqual(screen.requiredCapabilities,['messaging.v1']);
  assert.equal(analyze(screen,undefined,['messaging.v1']).valid,true);
  Object.assign(node,{allowAttachments:true});
  const old=await call('check_host',{screen:{...screen,requiredCapabilities:[]},supported:['messaging.v1']}) as {compatible:boolean};
  assert.equal(old.compatible,false);
  screen.requiredCapabilities.push('attachments.v1');
  assert.equal(analyze(screen,undefined,screen.requiredCapabilities).valid,true);
  node.threadId='$state.recipient';
  assert.equal(analyze(screen,undefined,screen.requiredCapabilities).valid,false);
});

test('AI discovers a permission-free inbox, validates service binding and models rejected reads',async()=>{
  const found=await call('find_features',{surface:'starters',query:'notification inbox'}) as {items:{name:string}[]};
  assert.ok(found.items.some(item=>item.name==='inbox'));
  const result=await call('create_screen',{screenId:'inbox',starter:'inbox'}) as ReturnType<typeof create>;
  const screen=JSON.parse(JSON.stringify(result.draft.schemaJson));
  assert.deepEqual(screen.requiredCapabilities,['dataRegion.v1','collection.v1','inbox.v1']);
  const old=await call('check_host',{screen:{...screen,requiredCapabilities:[]},supported:['dataRegion.v1','collection.v1']}) as {compatible:boolean};
  assert.equal(old.compatible,false);
  screen.dataSources.notifications.api='/customer/inbox';
  screen.body.children[0].children[0].onPress.api='/customer/read';
  assert.equal(analyze(screen).valid,true);
  for(const inbox of ['rejected','unconfirmed','read']){
    const preview=await call('simulate_request',{inbox}) as {callback:string;unread:number;executed:boolean};
    assert.equal(preview.executed,false);
    assert.equal(preview.unread,inbox==='read'?1:2);
    assert.equal(preview.callback,inbox==='read'?'onSuccess':'onError');
  }
});

test('AI discovers, validates and simulates external actions without executing them',async()=>{
  for(const [name,query] of [['call','telephone'],['share_link','share link'],['open_directions','maps']]){
    const found=await call('find_features',{surface:'actions',query}) as {items:{name:string}[]};
    assert.ok(found.items.some(row=>row.name===name));
    const {example}=await call('describe_action',{action:name}) as {example:Record<string,unknown>};
    const next={action:'go_back'};
    const planned=await call('plan_actions',{steps:[example,next]}) as {continuation:unknown[]};
    assert.deepEqual(planned.continuation,[{...example,onSuccess:[next]}]);
  }
  for(const step of [{action:'call',phoneNumber:'911'},{action:'share_link',link:'file:///private'},
    {action:'open_directions',latitude:30,longitude:190},{action:'call',phoneNumber:'+12025550123',url:'https://example.org'}])
    await assert.rejects(call('plan_actions',{steps:[step]}),/international phone|HTTPS|geographic bounds|destination and handoff/);
  for(const handoff of ['opened','cancelled','unavailable','copied','unconfirmed','denied','invalid']){
    const preview=await call('simulate_request',{handoff}) as {continues:boolean;executed:boolean};
    assert.equal(preview.continues,handoff==='opened');
    assert.equal(preview.executed,false);
  }
  const out=edit(create('contact','blank').draft,operations.parse([{op:'section',name:'Contact and directions'}]));
  const screen=out.draft.schemaJson;
  assert.deepEqual(screen.requiredCapabilities,['handoff.v1']);
  assert.equal(analyze(screen,undefined,['handoff.v1']).valid,true);
  const old=await call('check_host',{screen:{...screen,requiredCapabilities:[]},supported:['actions.v2']}) as {compatible:boolean};
  assert.equal(old.compatible,false);
});
