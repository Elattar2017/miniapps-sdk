/**
 * ScreenRenderer api_submit Test Suite
 * Tests screen loading, action dispatch, navigation, intent bridge, data bus events,
 * module state isolation, and state persistence.
 */

import React from 'react';
import { create, act, ReactTestRenderer } from 'react-test-renderer';

jest.mock('react-native');

// ---------------------------------------------------------------------------
// Mock kernel and SDK contexts
// ---------------------------------------------------------------------------

jest.mock('../../src/kernel/KernelContext', () => {
  const actual = jest.requireActual('../../src/kernel/KernelContext');
  return {
    ...actual,
    useKernel: jest.fn(),
    useSDKServices: jest.fn(),
  };
});

jest.mock('../../src/components/SDKProvider', () => ({
  useSDK: jest.fn(),
}));

// Mock adapters
jest.mock('../../src/adapters', () => ({
  SDKView: 'SDKView',
  SDKText: 'SDKText',
  SDKActivityIndicator: 'SDKActivityIndicator',
  SDKTouchableOpacity: 'SDKTouchableOpacity',
  SDKScrollView: 'SDKScrollView',
  SDKKeyboardAvoidingView: 'SDKKeyboardAvoidingView',
  getSafeAreaInsets: () => ({top:44,bottom:34,left:3,right:5}),
  getDefaultSafeAreaInsets: () => ({ top: 44, bottom: 34, left: 0, right: 0 }),
}));

// Mock ModuleContext to avoid logger side effects
jest.mock('../../src/modules/ModuleContext', () => {
  return {
    ModuleContext: jest.fn().mockImplementation(() => {
      const store = new Map<string, unknown>();
      return {
        setState: jest.fn((key: string, value: unknown) => store.set(key, value)),
        getState: jest.fn((key: string) => store.get(key)),
        getAllKeys: jest.fn(() => Array.from(store.keys())),
        clearState: jest.fn(() => store.clear()),
        createStateProxy: jest.fn(() => ({})),
      };
    }),
  };
});

// Mock StorageAdapter
jest.mock('../../src/adapters/StorageAdapter', () => ({
  createStorageAdapter: jest.fn(() => ({
    getString: jest.fn().mockReturnValue(undefined),
    setString: jest.fn(),
    getNumber: jest.fn(),
    setNumber: jest.fn(),
    getBoolean: jest.fn(),
    setBoolean: jest.fn(),
    delete: jest.fn(),
    contains: jest.fn(),
    getAllKeys: jest.fn().mockReturnValue([]),
    clearAll: jest.fn(),
    query: jest.fn(),
    execute: jest.fn(),
  })),
}));

import { useKernel, useSDKServices } from '../../src/kernel/KernelContext';
import { useSDK } from '../../src/components/SDKProvider';
import { ScreenRenderer } from '../../src/components/ScreenRenderer';

// ---------------------------------------------------------------------------
// Shared mocks
// ---------------------------------------------------------------------------

let mockNavigator: any;
let mockIntentBridge: any;
let mockDataBus: any;
let mockPolicyEngine: any;
let mockModuleRegistry: any;
let mockModuleLoader: any;
let mockSchemaInterpreter: any;
let mockExpressionEngine: any;
let mockApiProxy: any;

function setupMocks() {
  mockNavigator = {
    navigate: jest.fn(),
    goBack: jest.fn().mockReturnValue(true),
    getCurrentRoute: jest.fn(),
    reset: jest.fn(),
    getState: jest.fn().mockReturnValue({ routes: [], currentIndex: -1 }),
    addListener: jest.fn().mockReturnValue(jest.fn()),
    dispose: jest.fn(),
  };
  mockIntentBridge = { emit: jest.fn().mockResolvedValue(undefined) };
  mockDataBus = { publish: jest.fn() };
  mockPolicyEngine = { evaluate: jest.fn().mockResolvedValue({ allowed: true }) };
  mockModuleRegistry = { get: jest.fn() };
  mockApiProxy = {
    request: jest.fn().mockResolvedValue({
      ok: true, status: 200, data: { id: 1, message: 'success' }, headers: {}, latencyMs: 50,
    }),
  };

  (useKernel as jest.Mock).mockReturnValue({
    config: {
      tenantId: 'test',
      userId: 'u1',
      apiBaseUrl: 'https://api.test.com',
      authToken: 'test-token',
      zones: {},
      designTokens: {
        colors: { primary: '#0066CC', background: '#FFFFFF' },
        typography: { fontFamily: 'System', baseFontSize: 14 },
        spacing: { unit: 4 },
        borderRadius: { default: 8 },
      },
    },
    state: 'ACTIVE',
    status: { state: 'ACTIVE', moduleCount: 0 },
    kernel: {},
    dataBus: mockDataBus,
    intentBridge: mockIntentBridge,
    policyEngine: mockPolicyEngine,
    moduleRegistry: mockModuleRegistry,
    navigator: mockNavigator,
  });

  (useSDKServices as jest.Mock).mockReturnValue({
    dataBus: mockDataBus,
    intentBridge: mockIntentBridge,
    policyEngine: mockPolicyEngine,
    moduleRegistry: mockModuleRegistry,
    navigator: mockNavigator,
    apiProxy: mockApiProxy,
  });

  mockModuleLoader = {
    loadScreen: jest.fn(),
    loadModuleList: jest.fn(),
    loadManifest: jest.fn().mockResolvedValue({ id: 'test-module' }),
  };
  mockSchemaInterpreter = {
    interpretScreen: jest.fn().mockReturnValue(React.createElement('View', null, 'Screen Content')),
  };
  mockExpressionEngine = {
    isExpression: jest.fn().mockReturnValue(false),
    resolveExpressions: jest.fn((v: string) => v),
    evaluate: jest.fn(),
    resolveObjectExpressions: jest.fn((obj: any, _ctx: any) => {
      const result: any = {};
      for (const [key, value] of Object.entries(obj)) { result[key] = value; }
      return result;
    }),
  };

  (useSDK as jest.Mock).mockReturnValue({
    moduleLoader: mockModuleLoader,
    schemaInterpreter: mockSchemaInterpreter,
    expressionEngine: mockExpressionEngine,
    moduleRegistry: mockModuleRegistry,
  });

  // Default: loadScreen resolves with a test schema
  mockModuleLoader.loadScreen.mockResolvedValue({
    id: 'screen1',
    title: 'Test Screen',
    body: { type: 'text', value: 'Hello' },
  });
}

// Suppress console output during tests
beforeEach(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.clearAllMocks();
  setupMocks();
});

afterEach(() => {
  jest.restoreAllMocks();
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function createScreenRenderer(overrides?: Record<string, unknown>) {
  const defaultProps = {
    moduleId: 'mod1',
    screenId: 'screen1',
    onNavigate: jest.fn(),
    onBack: jest.fn(),
    ...overrides,
  };
  return { element: React.createElement(ScreenRenderer, defaultProps as any), props: defaultProps };
}

async function renderAndWait(element: React.ReactElement): Promise<ReactTestRenderer> {
  let tree: ReactTestRenderer;
  await act(async () => {
    tree = create(element);
  });
  return tree!;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('ScreenRenderer api_submit', () => {
  it('api_submit action resolves bodyTemplate and calls apiProxy.request', async () => {
    const { element } = createScreenRenderer();
    const tree = await renderAndWait(element);

    act(() => {
      mockSchemaInterpreter.interpretScreen.mock.calls[0]?.[1]?.onStateChange('email', 'test@example.com');
    });

    await act(async () => {
      const lastCall = mockSchemaInterpreter.interpretScreen.mock.calls;
      lastCall[lastCall.length - 1]?.[1]?.onAction({
        action: 'api_submit',
        api: '/api/submit',
        method: 'POST',
        bodyTemplate: { email: '$state.email' },
      });
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    expect(mockExpressionEngine.resolveObjectExpressions).toHaveBeenCalledWith(
      { email: '$state.email' },
      expect.objectContaining({
        state: expect.objectContaining({ email: 'test@example.com' }),
      }),
    );
    expect(mockApiProxy.request).toHaveBeenCalledWith('/api/submit', {
      moduleId: 'mod1',
      method: 'POST',
      body: expect.any(Object),
    });
  });

  it('api_submit with onSuccess action fires on success', async () => {
    const { element } = createScreenRenderer();
    const tree = await renderAndWait(element);
    await act(async () => {
      mockSchemaInterpreter.interpretScreen.mock.calls[0]?.[1]?.onAction({
        action: 'api_submit', api: '/api/submit',
        onSuccess: { action: 'navigate', screen: 'success_screen' },
      });
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(mockNavigator.navigate).toHaveBeenCalledWith({
      moduleId: 'mod1', screenId: 'success_screen',
    });
  });

  it('holds repeated submissions across a 503 until the user checks the service', async () => {
    mockApiProxy.request.mockResolvedValue({ ok: false, status: 503 });
    const tree = await renderAndWait(createScreenRenderer().element);
    const submit = () => mockSchemaInterpreter.interpretScreen.mock.calls[0][1].onAction({
      action: 'api_submit', api: '/booking',
      onSuccess: { action: 'navigate', screen: 'done' },
      onError: { action: 'navigate', screen: 'failed' },
    });
    await act(async () => { submit(); submit(); });
    await act(async () => { submit(); });
    expect(mockApiProxy.request).toHaveBeenCalledTimes(1);
    expect(mockNavigator.navigate).toHaveBeenCalledTimes(1);
    expect(mockNavigator.navigate).toHaveBeenCalledWith({ moduleId: 'mod1', screenId: 'failed' });
    expect(JSON.stringify(tree.toJSON())).toContain('Check the service');
  });

  it('api_submit with onError action fires on failure', async () => {
    mockApiProxy.request.mockResolvedValue({
      ok: false, status: 400, data: { error: 'Bad request' }, headers: {}, latencyMs: 30,
    });
    const { element } = createScreenRenderer();
    const tree = await renderAndWait(element);
    await act(async () => {
      mockSchemaInterpreter.interpretScreen.mock.calls[0]?.[1]?.onAction({
        action: 'api_submit', api: '/api/submit',
        onError: { action: 'navigate', screen: 'error_screen' },
      });
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(mockNavigator.navigate).toHaveBeenCalledWith({
      moduleId: 'mod1', screenId: 'error_screen',
    });
  });

  it('api_submit without bodyTemplate sends empty body', async () => {
    const { element } = createScreenRenderer();
    const tree = await renderAndWait(element);
    await act(async () => {
      mockSchemaInterpreter.interpretScreen.mock.calls[0]?.[1]?.onAction({
        action: 'api_submit', api: '/api/submit', method: 'POST',
      });
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(mockApiProxy.request).toHaveBeenCalledWith('/api/submit', {
      moduleId: 'mod1',
      method: 'POST', body: {},
    });
  });

  it('api_submit publishes DataBus event sdk:api:submit', async () => {
    const { element } = createScreenRenderer();
    const tree = await renderAndWait(element);
    await act(async () => {
      mockSchemaInterpreter.interpretScreen.mock.calls[0]?.[1]?.onAction({
        action: 'api_submit', api: '/api/submit', method: 'PUT',
      });
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(mockDataBus.publish).toHaveBeenCalledWith('sdk:api:submit', {
      moduleId: 'mod1', screenId: 'screen1', api: '/api/submit', method: 'PUT',
    });
  });

  it('api_submit method defaults to POST when not specified', async () => {
    const { element } = createScreenRenderer();
    const tree = await renderAndWait(element);
    await act(async () => {
      mockSchemaInterpreter.interpretScreen.mock.calls[0]?.[1]?.onAction({
        action: 'api_submit', api: '/api/submit',
      });
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(mockApiProxy.request).toHaveBeenCalledWith('/api/submit', {
      moduleId: 'mod1',
      method: 'POST', body: {},
    });
  });

  it('api_submit sets screenLoading during request', async () => {
    let resolveRequest: (value: any) => void;
    const requestPromise = new Promise((resolve) => { resolveRequest = resolve; });
    mockApiProxy.request.mockReturnValue(requestPromise);
    const { element } = createScreenRenderer();
    const tree = await renderAndWait(element);
    act(() => {
      mockSchemaInterpreter.interpretScreen.mock.calls[0]?.[1]?.onAction({
        action: 'api_submit', api: '/api/submit',
      });
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    const overlays = tree.root.findAll((el: any) => el.props?.style?.position === 'absolute' && el.props?.style?.backgroundColor === 'rgba(255,255,255,0.7)');
    expect(overlays.length).toBeGreaterThan(0);
    await act(async () => {
      resolveRequest!({ ok: true, status: 200, data: {}, headers: {}, latencyMs: 10 });
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    const overlaysAfter = tree.root.findAll((el: any) => el.props?.style?.position === 'absolute' && el.props?.style?.backgroundColor === 'rgba(255,255,255,0.7)');
    expect(overlaysAfter).toHaveLength(0);
  });

  it('api_submit stores response in data when dataSource is specified', async () => {
    const responseData = { id: 99, name: 'Created' };
    mockApiProxy.request.mockResolvedValue({
      ok: true, status: 201, data: responseData, headers: {}, latencyMs: 40,
    });
    const { element } = createScreenRenderer();
    const tree = await renderAndWait(element);
    await act(async () => {
      mockSchemaInterpreter.interpretScreen.mock.calls[0]?.[1]?.onAction({
        action: 'api_submit', api: '/api/create', dataSource: 'createdItem',
      });
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    const lastCallArgs = mockSchemaInterpreter.interpretScreen.mock.calls;
    const lastContext = lastCallArgs[lastCallArgs.length - 1]?.[1];
    expect(lastContext?.data).toEqual(expect.objectContaining({
      createdItem: responseData,
    }));
  });

  it('api_submit without api path logs warning and does nothing', async () => {
    const { element } = createScreenRenderer();
    const tree = await renderAndWait(element);
    act(() => {
      mockSchemaInterpreter.interpretScreen.mock.calls[0]?.[1]?.onAction({
        action: 'api_submit',
      });
    });
    expect(mockApiProxy.request).not.toHaveBeenCalled();
  });

  it('api_submit calls onError when request throws an exception', async () => {
    mockApiProxy.request.mockRejectedValue(new Error('Network failure'));
    const { element } = createScreenRenderer();
    const tree = await renderAndWait(element);
    await act(async () => {
      mockSchemaInterpreter.interpretScreen.mock.calls[0]?.[1]?.onAction({
        action: 'api_submit', api: '/api/submit',
        onError: { action: 'show_loading' },
      });
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(mockDataBus.publish).toHaveBeenCalledWith('sdk:action:dispatched', {
      moduleId: 'mod1', screenId: 'screen1', action: 'show_loading',
    });
  });

  it('fetchDataSources passes body for POST data sources via fallback fetch', async () => {
    const mockFetch = jest.fn().mockResolvedValue({
      ok: true, json: () => Promise.resolve({ result: 'ok' }),
    });
    globalThis.fetch = mockFetch as any;
    (useSDKServices as jest.Mock).mockReturnValue({
      dataBus: mockDataBus, intentBridge: mockIntentBridge,
      policyEngine: mockPolicyEngine, moduleRegistry: mockModuleRegistry,
      navigator: mockNavigator, apiProxy: undefined,
    });
    mockModuleLoader.loadScreen.mockResolvedValue({
      id: 'screen1', title: 'Test', body: { type: 'text', value: 'Hello' },
      dataSources: { submit: { api: '/api/submit', method: 'POST', body: { name: 'test', value: 42 } } },
    });
    const { element } = createScreenRenderer();
    await renderAndWait(element);
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 50)); });
    expect(mockFetch).toHaveBeenCalledWith(
      'https://api.test.com/api/submit',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ name: 'test', value: 42 }),
        headers: expect.objectContaining({ 'Content-Type': 'application/json' }),
      }),
    );
    delete (globalThis as any).fetch;
  });

  it('fetchDataSources passes body via apiProxy when body is in DataSourceConfig', async () => {
    mockModuleLoader.loadScreen.mockResolvedValue({
      id: 'screen1', title: 'Test', body: { type: 'text', value: 'Hello' },
      dataSources: { submit: { api: '/api/submit', method: 'POST', body: { key: 'value' } } },
    });
    const { element } = createScreenRenderer();
    await renderAndWait(element);
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 50)); });
    expect(mockApiProxy.request).toHaveBeenCalledWith('/api/submit', expect.objectContaining({
      method: 'POST', body: { key: 'value' },
    }));
  });
});

describe('pinned action layout',()=>{
  it.each([true,false])('reserves space after tabs and counts the lower inset once with footer %s',async footer=>{
    const tabs={type:'bottom_tab_navigator'};
    const fab={type:'button',floating:true,icon:'add',iconOnly:true,label:'Add'};
    const children=[fab,tabs,...(footer?[{type:'action_bar',placement:'bottom'}]:[])];
    mockModuleLoader.loadScreen.mockResolvedValue({id:'screen1',title:'Tabs',body:{type:'column',children}});
    mockSchemaInterpreter.interpret=jest.fn(node=>React.createElement('Action',{edge:node.placement}));
    const tree=await renderAndWait(createScreenRenderer().element);
    const region=tree.root.findByType('SDKKeyboardAvoidingView' as any);
    const wrapper=region.findByProps({pointerEvents:'box-none'});
    expect(wrapper.props.style).toMatchObject({paddingLeft:19,paddingRight:21,paddingBottom:footer?8:46});
    expect(region.children.indexOf(wrapper)).toBe(1);
    expect(mockSchemaInterpreter.interpretScreen.mock.calls.at(-1)[0].body.children).toEqual([tabs]);
    act(()=>tree.unmount());
  });
  it.each(['text','collection_view'])('keeps bars inside keyboard avoidance and outside the %s body',async type=>{
    const content={type,value:'Body'};
    const bar=(placement:string)=>({type:'action_bar',placement,children:[{type:'text',value:placement}]});
    const children=[bar('bottom'),content,bar('top')];
    mockModuleLoader.loadScreen.mockResolvedValue({id:'screen1',title:'Layout',body:{type:'column',children}});
    mockSchemaInterpreter.interpret=jest.fn(node=>React.createElement('Bar',{key:node.placement,edge:node.placement}));
    const tree=await renderAndWait(createScreenRenderer().element);
    const region=tree.root.findByType('SDKKeyboardAvoidingView' as any);
    expect(region.children.map((n:any)=>n.props.edge ?? n.type)).toEqual([
      'top',type==='text'?'SDKScrollView':'SDKView','bottom',
    ]);
    const [schema,context]=mockSchemaInterpreter.interpretScreen.mock.calls.at(-1);
    expect(schema.body.children).toEqual([content]);
    expect(context.topBarVisible && context.bottomBarVisible).toBe(true);
    expect(children).toHaveLength(3);
    act(()=>tree.unmount());
  });
});

it('validates formatted inputs and submits exact money, phone and number values',async()=>{
  const {saveInput}=require('../../src/schema/field-model');
  const engine=new (require('../../src/schema/ExpressionEngine').ExpressionEngine)();
  mockExpressionEngine.resolveObjectExpressions.mockImplementation(engine.resolveObjectExpressions.bind(engine));
  const fields=[
    {type:'input',id:'amount',inputFormat:'currency',currencyCode:'EGP',fractionDigits:2},
    {type:'input',id:'phone',inputFormat:'phone'},
    {type:'input',id:'quantity',inputFormat:'number',minValue:0},
  ];
  mockModuleLoader.loadScreen.mockResolvedValue({id:'screen1',schemaVersion:2,requiredCapabilities:['fields.v2','formattedInput.v1'],
    body:{type:'column',children:fields},validation:{amount:[{rule:'min',value:10}]}});
  const tree=await renderAndWait(createScreenRenderer().element);
  const context=()=>mockSchemaInterpreter.interpretScreen.mock.calls.slice(-1)[0][1];
  const submit={action:'api_submit',api:'/order',bodyTemplate:{amount:'$state.amount',phone:'$state.phone',quantity:'$state.quantity'}};
  const validate={action:'validate',onValid:submit};
  act(()=>context().onStateChange('amount',saveInput(fields[0],'١٢٫','ar')));
  await act(async()=>{context().onAction(validate);context().onAction(submit);});
  expect(mockApiProxy.request).not.toHaveBeenCalled();
  expect(context().validationErrors.amount).toBeDefined();
  act(()=>context().onStateChange('amount',saveInput(fields[0],'٩٫٩٩','ar')));
  await act(async()=>{context().onAction(validate);});
  expect(mockApiProxy.request).not.toHaveBeenCalled();
  act(()=>fields.forEach((field,index)=>context().onStateChange(field.id,saveInput(field,['١٢٫٣٤','+٢٠ ٠١٢٣٤٥٦٧٨٩','٠٢٫٥'][index],'ar'))));
  await act(async()=>{context().onAction(validate);});
  expect(mockApiProxy.request).toHaveBeenCalledWith('/order',expect.objectContaining({body:{
    amount:{currency:'EGP',minorUnits:'1234',scale:2},phone:'+200123456789',quantity:'2.5'}}));
  act(()=>tree.unmount());
});

it('restricts named text links to active manifest screens and honors a host veto',async()=>{
  const kernel=(useKernel as jest.Mock).getMockImplementation()();
  kernel.config.allowTextLink=jest.fn(({targetScreenId})=>targetScreenId!=='private');
  mockModuleLoader.loadManifest.mockResolvedValue({screens:['screen1','info','private']});
  mockModuleLoader.loadScreen.mockResolvedValue({id:'screen1',title:'Help',body:{type:'text',value:'Help'},actions:{
    allowed:[{action:'navigate',screen:'info'}],denied:[{action:'navigate',screen:'private'}],
    missing:[{action:'navigate',screen:'missing'}],external:[{action:'navigate',screen:'https://example.invalid'}],
    other:[{action:'emit_intent',intent:'open_url'}],multi:[{action:'navigate',screen:'info'},{action:'go_back'}],
  }});
  const tree=await renderAndWait(createScreenRenderer().element);
  const ctx=mockSchemaInterpreter.interpretScreen.mock.calls.slice(-1)[0][1];
  expect(ctx.resolveTextLink('allowed')).toBe('info');
  for(const key of ['denied','missing','external','other','multi','unknown']) expect(ctx.resolveTextLink(key)).toBeUndefined();
  kernel.config.allowTextLink=()=>{throw new Error('policy unavailable');};
  expect(ctx.resolveTextLink('allowed')).toBeUndefined();
  expect(mockNavigator.navigate).not.toHaveBeenCalled();
  expect(mockIntentBridge.emit).not.toHaveBeenCalled();
  act(()=>tree.unmount());
});

it('submits a confirmed receipt without saving it in the module draft',async()=>{
  const engine=new (require('../../src/schema/ExpressionEngine').ExpressionEngine)();
  mockExpressionEngine.resolveObjectExpressions.mockImplementation(engine.resolveObjectExpressions.bind(engine));
  mockModuleLoader.loadScreen.mockResolvedValue({id:'screen1',schemaVersion:2,requiredCapabilities:['fields.v2','signatureCapture.v1'],
    body:{type:'signature_capture',id:'signature',consentId:'delivery_v1',consentText:'Received.'}});
  const tree=await renderAndWait(createScreenRenderer().element);
  const context=()=>mockSchemaInterpreter.interpretScreen.mock.calls.slice(-1)[0][1];
  const submit={action:'api_submit',api:'/delivery',bodyTemplate:{receipt:'$state.signature'}};
  await act(async()=>{context().onAction(submit)});
  expect(mockApiProxy.request).not.toHaveBeenCalled();
  const receipt={attachmentId:'att_signed',method:'drawn',consentId:'delivery_v1'};
  act(()=>{context().onStateChange('memo','keep');context().onStateChange('signature',receipt)});
  await act(async()=>{context().onAction(submit)});
  expect(mockApiProxy.request).toHaveBeenCalledWith('/delivery',expect.objectContaining({body:{receipt}}));
  act(()=>tree.unmount());
  const storage=require('../../src/adapters/StorageAdapter').createStorageAdapter.mock.results[0].value;
  expect(storage.setString).toHaveBeenCalledWith('__module_state__',JSON.stringify({memo:'keep'}));
  expect(JSON.stringify(storage.setString.mock.calls)).not.toContain('att_signed');
});

describe('host verification',()=>{
  const challenge={action:'verify_identity',challengeMethod:'biometric',
    onSuccess:{action:'navigate',screen:'yes'},onError:{action:'navigate',screen:'error'},
    onCancel:{action:'navigate',screen:'cancel'}};
  function configure(verifyIdentity:jest.Mock,userId='u1'){
    const kernel=(useKernel as jest.Mock)();
    (useKernel as jest.Mock).mockReturnValue({...kernel,config:{...kernel.config,userId,verifyIdentity}});
  }
  const run=()=>mockSchemaInterpreter.interpretScreen.mock.calls.slice(-1)[0][1].onAction([
    {...challenge,payload:{ignored:'private-input'}},{action:'go_back'}]);

  it.each([
    ['verified','yes'],['cancelled','cancel'],['expired','error'],['denied','error'],['failed','error'],
  ])('routes %s with only the public status',async(status,screen)=>{
    const handler=jest.fn(async()=>status);
    configure(handler);
    const tree=await renderAndWait(createScreenRenderer().element);
    await act(async()=>run());
    expect(handler).toHaveBeenCalledWith({moduleId:'mod1',screenId:'screen1',tenantId:'test',userId:'u1',
      method:'biometric',signal:expect.anything()});
    expect(mockNavigator.navigate).toHaveBeenCalledWith(expect.objectContaining({screenId:screen,params:{verificationStatus:status}}));
    expect(mockNavigator.goBack).toHaveBeenCalledTimes(status==='verified'?1:0);
    expect(JSON.stringify(mockDataBus.publish.mock.calls)).not.toContain('private-input');
    act(()=>tree.unmount());
  });

  it('ignores repeated taps and late verification from an earlier account',async()=>{
    let resolve!:(value:string)=>void;
    const handler=jest.fn(()=>new Promise<string>(done=>{resolve=done}));
    configure(handler);
    const tree=await renderAndWait(createScreenRenderer().element);
    act(()=>{run();run()});
    expect(handler).toHaveBeenCalledTimes(1);
    configure(handler,'u2');
    await act(async()=>tree.update(createScreenRenderer().element));
    expect((handler.mock.calls as any)[0][0].signal.aborted).toBe(true);
    await act(async()=>resolve('verified'));
    expect(mockNavigator.navigate).not.toHaveBeenCalled();
    act(()=>tree.unmount());
  });

  it('drops malformed provider results and thrown details before callback dispatch or logging',async()=>{
    const handler=jest.fn().mockResolvedValueOnce({status:'verified',extra:'private-data'}).mockRejectedValueOnce(Error('private-data'));
    configure(handler);
    const tree=await renderAndWait(createScreenRenderer().element);
    await act(async()=>run());
    await act(async()=>run());
    expect(mockNavigator.navigate).toHaveBeenCalledTimes(2);
    for(const [route] of mockNavigator.navigate.mock.calls)
      expect(route).toEqual(expect.objectContaining({screenId:'error',params:{verificationStatus:'failed'}}));
    for(const fn of [console.warn,console.log,console.error,mockDataBus.publish])
      expect(JSON.stringify((fn as jest.Mock).mock.calls)).not.toContain('private-data');
    act(()=>tree.unmount());
  });
});

it('reconciles on foreground and cold start without replaying checkout or the success continuation',async()=>{
  const {AppState}=require('react-native');
  let transition!:(state:string)=>void;
  jest.spyOn(AppState,'addEventListener').mockImplementation((...args:unknown[])=>{
    transition=args[1] as typeof transition;
    return {remove:jest.fn()};
  });
  const saved=new Map<string,string>();
  const store={persistent:true,getString:(key:string)=>saved.get(key),setString:(key:string,value:string)=>saved.set(key,value),delete:(key:string)=>saved.delete(key)};
  const factory=require('../../src/adapters/StorageAdapter').createStorageAdapter;
  factory.mockReturnValueOnce(store).mockReturnValueOnce(store);
  let finish!:()=>void;
  const checkout={
    prepare:jest.fn(async()=>'txn_order1'),
    present:jest.fn(({reference})=>{
      expect(saved.get('__checkout__:screen1')).toBe(reference);
      return new Promise<void>(resolve=>{finish=resolve});
    }),
    reconcile:jest.fn(async()=>'success'),
  };
  const kernel=(useKernel as jest.Mock)();
  (useKernel as jest.Mock).mockReturnValue({...kernel,config:{...kernel.config,checkout}});
  mockModuleLoader.loadScreen.mockResolvedValue({id:'screen1',schemaVersion:2,requiredCapabilities:['checkout.v1'],
    body:{type:'payment_result',label:'Payment'}});
  const tree=await renderAndWait(createScreenRenderer().element);
  const context=()=>mockSchemaInterpreter.interpretScreen.mock.calls.slice(-1)[0][1];
  const pay=()=>context().onAction([{action:'checkout',payload:{ignored:'private'}},{action:'navigate',screen:'done'}]);
  await act(async()=>{pay();pay()});
  expect(context().paymentStatus).toBe('pending');
  expect([...saved.values()]).toEqual(['txn_order1']);
  expect(checkout.present.mock.calls[0][0]).toEqual({reference:'txn_order1',signal:expect.anything(),tenantId:'test',userId:'u1',moduleId:'mod1',screenId:'screen1'});
  act(()=>transition('background'));
  expect(checkout.present.mock.calls[0][0].signal.aborted).toBe(true);
  await act(async()=>transition('active'));
  await act(async()=>{finish();finish()});
  expect(context().paymentStatus).toBe('success');
  expect(mockNavigator.navigate).toHaveBeenCalledWith(expect.objectContaining({screenId:'done',params:{paymentStatus:'success'}}));
  act(()=>tree.unmount());
  const restored=await renderAndWait(createScreenRenderer().element);
  expect(context().paymentStatus).toBe('success');
  await act(async()=>pay());
  expect(checkout.reconcile).toHaveBeenCalledTimes(3);
  expect(checkout.prepare).toHaveBeenCalledTimes(1);
  expect(checkout.present).toHaveBeenCalledTimes(1);
  expect(mockNavigator.navigate).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(mockDataBus.publish.mock.calls)).not.toContain('txn_order1');
  act(()=>restored.unmount());
});

it('disables checkout when the device has only volatile storage',async()=>{
  const checkout={prepare:jest.fn(),present:jest.fn(),reconcile:jest.fn()};
  const kernel=(useKernel as jest.Mock)();
  (useKernel as jest.Mock).mockReturnValue({...kernel,config:{...kernel.config,checkout}});
  mockModuleLoader.loadScreen.mockResolvedValue({id:'screen1',schemaVersion:2,requiredCapabilities:['checkout.v1'],
    body:{type:'payment_result'}});
  const tree=await renderAndWait(createScreenRenderer().element);
  const context=mockSchemaInterpreter.interpretScreen.mock.calls.slice(-1)[0][1];
  expect(context.paymentStatus).toBe('unavailable');
  act(()=>context.onAction({action:'checkout'}));
  expect(checkout.prepare).not.toHaveBeenCalled();
  act(()=>tree.unmount());
});

it('imports a notification inbox without push, keeps unread on failure and accepts only the matching service result',async()=>{
  const {rowAction,inboxDestination}=require('../../src/schema/collection');
  const {screenIssues}=require('../../src/schema/screen-contract');
  const screen=JSON.parse(JSON.stringify(require('../fixtures/inbox.json')));
  screen.dataSources.notifications.api='/notices';
  const list=screen.body.children[0].children[0];
  list.onPress.api='/notices/read';
  screen.actions={inbox_orders:[{action:'navigate',screen:'orders'}],inbox_old:[{action:'navigate',screen:'missing'}]};
  expect(screenIssues(screen)).toEqual([]);
  mockModuleLoader.loadScreen.mockResolvedValue(screen);
  mockModuleLoader.loadManifest.mockResolvedValue({screens:['inbox','orders']});
  const item={id:'notice_1',title:'Order',body:'Shipped',read:false,destination:'orders'};
  mockApiProxy.request.mockResolvedValueOnce({ok:true,status:200,data:[item]})
    .mockResolvedValueOnce({ok:false,status:422})
    .mockResolvedValueOnce({ok:true,status:200,data:[{...item,id:'other',read:true}]})
    .mockResolvedValueOnce({ok:true,status:200,data:[{...item,read:true}]});
  const tree=await renderAndWait(createScreenRenderer().element);
  const context=()=>mockSchemaInterpreter.interpretScreen.mock.calls.slice(-1)[0][1];
  expect(inboxDestination('orders',context().resolveTextLink)).toBe('orders');
  expect(inboxDestination('old',context().resolveTextLink)).toBeUndefined();
  expect(inboxDestination('https://external.invalid',context().resolveTextLink)).toBeUndefined();
  const mark=()=>context().onAction(rowAction(list.onPress,item));
  for(const read of [false,false,true]){
    await act(async()=>mark());
    expect(context().data.notifications).toEqual([{...item,read}]);
  }
  expect(mockApiProxy.request).toHaveBeenLastCalledWith('/notices/read',expect.objectContaining({method:'POST',body:{id:'notice_1'}}));
  expect(mockNavigator.navigate).not.toHaveBeenCalled();
  act(()=>tree.unmount());
});

describe('host handoff actions',()=>{
  const share={action:'share_link',link:'https://example.org/help'};
  const dispatch=(target:Record<string,unknown>)=>mockSchemaInterpreter.interpretScreen.mock.calls.slice(-1)[0][1].onAction([
    {...target,payload:{ignored:true},onCancel:{action:'navigate',screen:'cancel'},onError:{action:'navigate',screen:'error'}},
    {action:'navigate',screen:'next'},
  ]);
  function configure(handoff?:jest.Mock){
    const kernel=(useKernel as jest.Mock)();
    (useKernel as jest.Mock).mockReturnValue({...kernel,config:{...kernel.config,handoff}});
  }
  it.each([
    ['opened','next'],['cancelled','cancel'],['unavailable','error'],['denied','error'],
    ['copied',''],['unconfirmed',''],['unexpected','error'],
  ])('only confirmed opening resumes a sequence (%s)',async(status,screen)=>{
    const handler=jest.fn(async()=>status);
    configure(handler);
    const tree=await renderAndWait(createScreenRenderer().element);
    await act(async()=>dispatch(share));
    expect(handler).toHaveBeenCalledWith({...share,tenantId:'test',userId:'u1',moduleId:'mod1',screenId:'screen1',signal:expect.anything()});
    expect(mockNavigator.navigate).toHaveBeenCalledTimes(screen?1:0);
    if(screen)expect(mockNavigator.navigate).toHaveBeenCalledWith(expect.objectContaining({screenId:screen,params:{handoffStatus:status==='unexpected'?'unavailable':status}}));
    expect(JSON.stringify(mockDataBus.publish.mock.calls)).not.toContain('example.org');
    act(()=>tree.unmount());
  });
  it('blocks invalid destinations and routes a missing handler to unavailable',async()=>{
    const handler=jest.fn();
    configure(handler);
    const tree=await renderAndWait(createScreenRenderer().element);
    for(const target of [{action:'call',phoneNumber:'*123#'},{action:'open_directions',latitude:91,longitude:3},
      {action:'open_directions',latitude:0,longitude:NaN},{action:'share_link',link:'https://user@host.example'}]){
      await act(async()=>dispatch(target));
      expect(mockNavigator.navigate).toHaveBeenLastCalledWith(expect.objectContaining({screenId:'error',params:{handoffStatus:'invalid'}}));
    }
    expect(handler).not.toHaveBeenCalled();
    configure();
    await act(async()=>tree.update(createScreenRenderer().element));
    await act(async()=>dispatch(share));
    expect(mockNavigator.navigate).toHaveBeenLastCalledWith(expect.objectContaining({screenId:'error',params:{handoffStatus:'unavailable'}}));
    act(()=>tree.unmount());
  });
  it('ignores double taps and a late result after unmount',async()=>{
    let finish!:(outcome:string)=>void;
    const handler=jest.fn(()=>new Promise(resolve=>{finish=resolve}));
    configure(handler);
    const tree=await renderAndWait(createScreenRenderer().element);
    act(()=>{dispatch(share);dispatch(share)});
    expect(handler).toHaveBeenCalledTimes(1);
    act(()=>tree.unmount());
    expect((handler.mock.calls as any)[0][0].signal.aborted).toBe(true);
    await act(async()=>finish('opened'));
    expect(mockNavigator.navigate).not.toHaveBeenCalled();
  });
});
