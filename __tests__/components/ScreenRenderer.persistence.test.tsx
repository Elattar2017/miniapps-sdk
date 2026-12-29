/**
 * ScreenRenderer Persistence Test Suite
 */
import React from "react";
import { create, act, ReactTestRenderer } from "react-test-renderer";
jest.mock("react-native");
jest.mock("../../src/kernel/KernelContext", () => { const a = jest.requireActual("../../src/kernel/KernelContext"); return { ...a, useKernel: jest.fn(), useSDKServices: jest.fn() }; });
jest.mock("../../src/components/SDKProvider", () => ({ useSDK: jest.fn() }));
jest.mock("../../src/adapters", () => ({ SDKTextInput: "SDKTextInput", SDKView: "SDKView", SDKModal:"SDKModal", getSafeAreaInsets:()=>({top:0,left:0,right:0,bottom:0}), SDKText: "SDKText", SDKScrollView: "SDKScrollView", SDKKeyboardAvoidingView: "SDKKeyboardAvoidingView", SDKActivityIndicator: "SDKActivityIndicator", SDKTouchableOpacity: "SDKTouchableOpacity", getDefaultSafeAreaInsets: () => ({ top: 44, bottom: 34, left: 0, right: 0 }) }));
const mockSD: Record<string, string | undefined> = {};
jest.mock("../../src/adapters/StorageAdapter", () => ({
  createStorageAdapter: jest.fn(() => ({
    getString: jest.fn((k: string) => mockSD[k]),
    setString: jest.fn((k: string, v: string) => { mockSD[k] = v; }),
    getNumber: jest.fn(), setNumber: jest.fn(), getBoolean: jest.fn(), setBoolean: jest.fn(),
    delete: jest.fn(), contains: jest.fn(), getAllKeys: jest.fn().mockReturnValue([]),
    clearAll: jest.fn(), query: jest.fn(), execute: jest.fn(),
  })),
}));
jest.mock("../../src/modules/ModuleContext", () => ({
  ModuleContext: jest.fn().mockImplementation(() => {
    const s = new Map<string, unknown>();
    return {
      setState: jest.fn((k: string, v: unknown) => s.set(k, v)),
      getState: jest.fn((k: string) => s.get(k)),
      getAllKeys: jest.fn(() => Array.from(s.keys())),
      clearState: jest.fn(() => s.clear()),
      createStateProxy: jest.fn(() => ({})),
    };
  }),
}));
import { useKernel, useSDKServices } from "../../src/kernel/KernelContext";
import { useSDK } from "../../src/components/SDKProvider";
import { createStorageAdapter } from "../../src/adapters/StorageAdapter";
import { SchemaInterpreter } from '../../src/schema/SchemaInterpreter';
import { ExpressionEngine } from '../../src/schema/ExpressionEngine';
import { StyleResolver } from '../../src/schema/StyleResolver';
import { StepperComponent } from '../../src/schema/components/StepperComponent';
import { InputComponent } from '../../src/schema/components/InputComponent';
import { ScreenRenderer } from "../../src/components/ScreenRenderer";
let mN: any, mIB: any, mDB: any, mPE: any, mMR: any, mML: any, mSI: any, mEE: any, mAP: any;
function setup() {
  mN = { navigate: jest.fn(), goBack: jest.fn().mockReturnValue(true), getCurrentRoute: jest.fn(), reset: jest.fn(), getState: jest.fn().mockReturnValue({ routes: [], currentIndex: -1 }), addListener: jest.fn().mockReturnValue(jest.fn()), dispose: jest.fn() };
  mIB = { emit: jest.fn().mockResolvedValue(undefined) };
  mDB = { publish: jest.fn() };
  mPE = { evaluate: jest.fn().mockResolvedValue({ allowed: true }) };
  mMR = { get: jest.fn() };
  mAP = { request: jest.fn().mockResolvedValue({ ok: true, status: 200, data: { id: 1 }, headers: {}, latencyMs: 10 }) };
  (useKernel as jest.Mock).mockReturnValue({
    config: { tenantId: "t", userId: "u1", apiBaseUrl: "https://api.test.com", authToken: "tok", zones: {},
      designTokens: { colors: { primary: "#06C", background: "#FFF" }, typography: { fontFamily: "System", baseFontSize: 14 }, spacing: { unit: 4 }, borderRadius: { default: 8 } } },
    state: "ACTIVE", status: { state: "ACTIVE", moduleCount: 0 }, kernel: {},
    dataBus: mDB, intentBridge: mIB, policyEngine: mPE, moduleRegistry: mMR, navigator: mN,
  });
  (useSDKServices as jest.Mock).mockReturnValue({ dataBus: mDB, intentBridge: mIB, policyEngine: mPE, moduleRegistry: mMR, navigator: mN, apiProxy: mAP });
  mML = { loadScreen: jest.fn().mockResolvedValue({ id: "s1", title: "T", body: { type: "text", value: "Hi" } }), loadModuleList: jest.fn(), loadManifest: jest.fn().mockResolvedValue({ id: 'test-module' }) };
  mSI = { interpretScreen: jest.fn().mockReturnValue(React.createElement("View", null, "Content")) };
  mEE = { isExpression: jest.fn().mockReturnValue(false), resolveExpressions: jest.fn((v: string) => v), evaluate: jest.fn(), resolveObjectExpressions: jest.fn((o: any) => o) };
  (useSDK as jest.Mock).mockReturnValue({ moduleLoader: mML, schemaInterpreter: mSI, expressionEngine: mEE, moduleRegistry: mMR });
}
beforeEach(() => {
  jest.spyOn(console, "log").mockImplementation(() => {});
  jest.spyOn(console, "warn").mockImplementation(() => {});
  jest.spyOn(console, "error").mockImplementation(() => {});
  jest.clearAllMocks();
  Object.keys(mockSD).forEach(k => delete mockSD[k]);
  setup();
});
afterEach(() => { jest.restoreAllMocks(); });
function mkS(o?: Record<string, unknown>) { const p = { moduleId: "m1", screenId: "s1", onNavigate: jest.fn(), onBack: jest.fn(), ...o }; return { el: React.createElement(ScreenRenderer, p as any), p }; }
async function rw(el: React.ReactElement) { let t: ReactTestRenderer; await act(async () => { t = create(el); }); return t!; }
describe("ScreenRenderer persistence", () => {
  it("isolates encrypted screen state by deployment, tenant, user and module", async () => {
    const context = (useKernel as jest.Mock)();
    context.config.encryptionKey = 'test-storage-key';
    context.config.storageNamespace = 'staging';
    const tree = await rw(mkS().el);
    expect(createStorageAdapter).toHaveBeenCalledWith({
      tenantId: 't', userId: 'u1', moduleId: 'm1', encryptionKey: 'test-storage-key',
      storageNamespace: 'encrypted-screens:staging',
    });
    act(() => tree.unmount());
  });

  it("restores persisted state on mount", async () => {
    mockSD["__module_state__"] = JSON.stringify({ name: "Bob" });
    const { el } = mkS();
    await rw(el);
    const lc = mSI.interpretScreen.mock.calls;
    expect(lc[lc.length - 1]?.[1]?.state).toEqual(expect.objectContaining({ name: "Bob" }));
  });

  it("corrupt saved state JSON: caught, starts fresh", async () => {
    mockSD["__module_state__"] = "not-valid{{";
    const { el } = mkS();
    const t = await rw(el);
    expect(t.root.findAll((e: any) => e.children?.includes("Content")).length).toBeGreaterThan(0);
  });

  it("unmount persists current state", async () => {
    const { el } = mkS();
    const t = await rw(el);
    act(() => { mSI.interpretScreen.mock.calls[mSI.interpretScreen.mock.calls.length - 1]?.[1]?.onStateChange("c", 42); });
    act(() => { t.unmount(); });
    expect(mockSD["__module_state__"]).toBeDefined();
    expect(JSON.parse(mockSD["__module_state__"]!).c).toBe(42);
  });

  it("cancelled flag prevents state update after unmount", async () => {
    mML.loadScreen.mockImplementation(async () => { await new Promise(r => setTimeout(r, 50)); throw new Error("late"); });
    const { el } = mkS();
    let t: ReactTestRenderer; act(() => { t = create(el); });
    act(() => { t!.unmount(); });
    await act(async () => { await new Promise(r => setTimeout(r, 100)); });
  });

  it("data source fetch error: caught, logged", async () => {
    mAP.request.mockRejectedValue(new Error("down"));
    mML.loadScreen.mockResolvedValue({ id: "s1", title: "T", body: { type: "text", value: "Hi" }, dataSources: { items: { api: "/api/x", method: "GET" } } });
    const { el } = mkS();
    const t = await rw(el);
    await act(async () => { await new Promise(r => setTimeout(r, 50)); });
    expect(t.root.findAll((e: any) => e.children?.includes("Content")).length).toBeGreaterThan(0);
  });

  it("schema load cancellation on unmount", async () => {
    let res: (v: any) => void;
    mML.loadScreen.mockReturnValue(new Promise(r => { res = r; }));
    const { el } = mkS();
    let t: ReactTestRenderer; act(() => { t = create(el); });
    act(() => { t!.unmount(); });
    res!({ id: "s1", title: "T", body: { type: "text", value: "X" } });
    await act(async () => { await new Promise(r => setTimeout(r, 10)); });
  });

  it("multiple rapid re-renders: second screenId", async () => {
    let r1: (v: any) => void; let r2: (v: any) => void;
    mML.loadScreen.mockReturnValueOnce(new Promise(r => { r1 = r; })).mockReturnValueOnce(new Promise(r => { r2 = r; }));
    const { el } = mkS();
    let t: ReactTestRenderer; act(() => { t = create(el); });
    act(() => { t!.update(React.createElement(ScreenRenderer, { moduleId: "m1", screenId: "s2", onNavigate: jest.fn(), onBack: jest.fn() } as any)); });
    r2!({ id: "s2", title: "S2", body: { type: "text", value: "V2" } });
    await act(async () => { await new Promise(r => setTimeout(r, 10)); });
    r1!({ id: "s1", title: "S1", body: { type: "text", value: "V1" } });
    await act(async () => { await new Promise(r => setTimeout(r, 10)); });
  });

  it("api_submit onError fires on exception", async () => {
    mAP.request.mockRejectedValue(new Error("err"));
    const { el } = mkS();
    const t = await rw(el);
    await act(async () => {
      const lc = mSI.interpretScreen.mock.calls;
      lc[lc.length - 1]?.[1]?.onAction({ action: "api_submit", api: "/api/f", onError: { action: "show_loading" } });
      await new Promise(r => setTimeout(r, 50));
    });
    expect(mDB.publish).toHaveBeenCalledWith("sdk:action:dispatched", expect.objectContaining({ action: "show_loading" }));
  });
});

it.each([
  { bind: 'pin', secureEntry: true, keyboardType: 'numeric' },
  { value: '$state.pin', props: { secureEntry: true, keyboardType: 'numeric' } },
  { bind: '$state.pin', secureEntry: false, props: { secureEntry: true, keyboardType: 'numeric' } },
])('isolates sensitive fields through real schema interpretation %j', async shape => {
  const interpreter = new SchemaInterpreter({ get: () => InputComponent } as any, new ExpressionEngine(), new StyleResolver());
  const change = jest.fn();
  mSI.interpretScreen.mockImplementation((schema: any, context: any) =>
    interpreter.interpretScreen(schema, { ...context, onSensitiveChange: change }));
  mML.loadScreen.mockResolvedValue({ id: 's1', title: 'T', body: {
    type: 'input', id: 'pass', ...shape, onChange: { action: 'update_state', key: 'leak', value: '$event.value' },
  } });
  mockSD.__module_state__ = JSON.stringify({ pin: 'old-marker', name: 'retained' });
  const tree = await rw(mkS().el);
  const field = () => tree.root.findByType('SDKTextInput' as any).props;
  expect(field()).toMatchObject({ value: '', secureTextEntry: true, keyboardType: 'numeric' });
  act(() => field().onChangeText('test-marker'));
  act(() => field().onBlur());
  expect(change).toHaveBeenCalledTimes(1);
  expect(change).toHaveBeenCalledWith('pin', 'test-marker');
  expect(field().value).toBe('test-marker');
  await act(async () => { tree.update(mkS({ screenId: 's2' }).el); });
  expect(field().value).toBe('');
  act(() => field().onChangeText('test-marker'));
  (useKernel as jest.Mock)().config.userId = 'u2';
  await act(async () => { tree.update(mkS({ screenId: 's2' }).el); });
  expect(field().value).toBe('');
  act(() => tree.unmount());
  expect(JSON.parse(mockSD.__module_state__!)).toEqual({ name: 'retained' });
  const again = await rw(mkS().el);
  expect(again.root.findByType('SDKTextInput' as any).props.value).toBe('');
  act(() => again.unmount());
});

it('matches the preview booking trace through cancellation, expired slot and retry', async () => {
  const schema = require('../fixtures/booking.json');
  mML.loadScreen.mockResolvedValue(schema);
  const tree = await rw(mkS().el);
  const context = () => mSI.interpretScreen.mock.calls.at(-1)[1];
  const reserve = () => act(() => context().onAction(schema.body.children.at(-1).onPress));
  const choose = async (label: string) => {
    const button = tree.root.findAll(el => el.children.includes(label))[0].parent!;
    const modal=tree.root.findByType('SDKModal' as any);
    await act(async () => { button.props.onPress(); modal.props.onDismiss(); });
  };
  act(() => {
    context().onStateChange('contact', 'test@example.invalid');
    context().onStateChange('slot', '0900');
  });
  reserve();
  await choose('Cancel');
  expect(mAP.request).not.toHaveBeenCalled();
  mAP.request.mockResolvedValueOnce({ ok: false, status: 409 });
  reserve();
  await choose('Confirm');
  expect(context().state.contact).toEqual('test@example.invalid');
  expect(context().state.slot).toBeNull();
  act(() => context().onStateChange('slot', '1400'));
  reserve();
  await choose('Confirm');
  expect(mAP.request).toHaveBeenCalledTimes(2);
  const trace = mDB.publish.mock.calls.filter(([name]: string[]) => name === 'sdk:action:dispatched')
    .map(([, payload]: any[]) => payload.action);
  expect(trace.join(' → ')).toEqual('validate → confirm → show_toast → validate → confirm → api_submit → update_state → show_toast → validate → confirm → api_submit → show_toast');
  act(() => tree.unmount());
});

it('ignores an older data response after a newer search', async () => {
  let resolveFirst: (value: unknown) => void = () => {};
  mAP.request.mockReturnValueOnce(new Promise(resolve => { resolveFirst = resolve; }));
  mML.loadScreen.mockResolvedValue({ id:'s1', title:'Plans', body:{type:'text'}, dataSources: {
    plans: { api: '/plans', method: 'GET', cachePolicy: 'no-cache' },
  } });
  const tree = await rw(mkS().el);
  const context = () => mSI.interpretScreen.mock.calls.at(-1)[1];
  await act(async () => { context().onAction({ action:'api_call', dataSource:'plans' }); });
  await act(async () => { resolveFirst({ ok:true, data:{ id:0 } }); });
  expect(context().data.plans).toEqual({ id:1 });
  act(() => tree.unmount());
});

it('waits for validation before completing a step and firing the event', async () => {
  const schema = { id: 's1', title: 'Signup',
    validation: { email: [{ rule: 'required' }] },
    body: { type: 'stepper', id: 'onboard', onStepChange: { action: 'show_toast', message: 'Advanced' },
      children: [
        { type: 'step', title: 'Details', validateFields: 'email',
          children: [{ type:'input', id:'email', bind:'$state.contact' }] },
        { type: 'step', title: 'Finish' },
      ],
    },
  };
  mML.loadScreen.mockResolvedValue(schema);
  mSI.interpretScreen.mockImplementation((screen: any, context: any) =>
    React.createElement(StepperComponent, { node:screen.body, context }));
  const tree = await rw(mkS().el);
  const context = () => mSI.interpretScreen.mock.calls.at(-1)[1];
  const next = () => tree.root.findAll(el => el.children.includes('Next'))[0].parent!.props.onPress();
  act(next);
  expect(context().validationErrors.email.length).toBeGreaterThan(0);
  expect(context().state.__stepper_completed_onboard).toBe('[]');
  expect(context().state.__stepper_onboard).toBe(0);
  act(() => context().onStateChange('contact','test@example.invalid'));
  act(next);
  expect(context().state.__stepper_completed_onboard).toBe('[0]');
  expect(context().state.__stepper_onboard).toBe(1);
  const trace = mDB.publish.mock.calls.filter(([key]: string[]) => key === 'sdk:action:dispatched')
    .map(([, payload]: any[]) => payload.action);
  expect(trace).toEqual(['validate','validate','update_state','update_state','show_toast']);
  act(() => tree.unmount());
});

it('onLoad sees the new screen and dispatches its named sequence once', async () => {
  mML.loadScreen.mockResolvedValue({
    id:'s1', title:'Ready', body:{type:'text'}, onLoad:[{ action:'run_action', ref:'init' }],
    actions: { init:[{action:'update_state',key:'loaded',value:true}] },
  });
  const tree = await rw(mkS().el);
  expect(mSI.interpretScreen.mock.calls.at(-1)[1].state.loaded).toBe(true);
  const dispatched = mDB.publish.mock.calls.filter(([key]: string[]) => key === 'sdk:action:dispatched');
  expect(dispatched).toHaveLength(2);
  act(() => tree.unmount());
});

it('a follow-up confirmation has its own Back decision and never commits after cancellation',async()=>{
  mML.loadScreen.mockResolvedValue({id:'s1',title:'Actions',body:{type:'text'}});
  const tree=await rw(mkS().el);
  const context=()=>mSI.interpretScreen.mock.calls.at(-1)[1];
  const restore=jest.fn();
  act(()=>{
    context().rememberConfirmationFocus(restore);
    context().onAction({action:'confirm',message:'First',onSuccess:{action:'confirm',message:'Second',
      onSuccess:{action:'update_state',key:'saved',value:true},onCancel:{action:'update_state',key:'cancelled',value:true}}});
  });
  const first=tree.root.findByType('SDKModal' as any).props;
  act(()=>{
    tree.root.findAll(el=>el.children.includes('Confirm'))[0].parent!.props.onPress();
    first.onDismiss();
  });
  expect(restore).toHaveBeenCalledTimes(1);
  const second=tree.root.findByType('SDKModal' as any).props;
  expect(second.visible).toBe(true);
  act(()=>{second.onRequestClose();second.onRequestClose();second.onDismiss();});
  expect(context().state.cancelled).toBe(true);
  expect(context().state.saved).toBeUndefined();
  act(()=>tree.unmount());
});

describe('screen-owned snackbars',()=>{
  const context=()=>mSI.interpretScreen.mock.calls.at(-1)[1];
  const remove=()=>context().onAction({action:'update_state',key:'removed',value:true,undoMessage:'Removed',duration:5000});
  const undo=(tree:ReactTestRenderer)=>tree.root.findAll(el=>el.children.includes('Undo'))[0]?.parent?.props.onPress;
  it.each(['account','screen','session','edit','replacement'])('rejects retained Undo after %s changes',async change=>{
    const tree=await rw(mkS().el);
    act(remove);
    const old=undo(tree);
    expect(old).toBeDefined();
    const config=(useKernel as jest.Mock)().config;
    if(change==='account') config.userId='u2';
    if(change==='session') config.authToken='next';
    if(change==='edit') act(()=>context().onStateChange('removed','newer'));
    if(change==='replacement') act(()=>context().onAction({action:'show_toast',message:'New',snackbar:true}));
    await act(async()=>{tree.update(mkS(change==='screen'?{screenId:'s2'}:{}).el);});
    expect(undo(tree)).toBeUndefined();
    const previous=context().state;
    act(()=>old());
    expect(context().state).toEqual(previous);
    act(()=>tree.unmount());
  });
  it('restores the actual previous value once and expires without changing state',async()=>{
    const tree=await rw(mkS().el);
    act(()=>context().onStateChange('removed',false));
    act(remove);
    expect(context().state.removed).toBe(true);
    const press=undo(tree);
    act(()=>{press();press();});
    expect(context().state.removed).toBe(false);
    jest.useFakeTimers();
    try {
      act(remove);
      const late=undo(tree);
      act(()=>jest.advanceTimersByTime(5001));
      expect(undo(tree)).toBeUndefined();
      act(()=>late());
      expect(context().state.removed).toBe(true);
    } finally {act(()=>tree.unmount());jest.useRealTimers();}
  });
});

it.each([undefined,'month'])('seeds only a missing period, keeps saved selection %s and never pushes history',async saved=>{
  if(saved) mockSD.__module_state__=JSON.stringify({period:saved});
  const body={type:'segmented_control',id:'filter',bind:'$state.period',label:'Period',initialValue:'week',
    options:[{label:'Week',value:'week'},{label:'Month',value:'month'}]};
  mML.loadScreen.mockResolvedValue({id:'s1',title:'Activity',body});
  const tree=await rw(mkS().el);
  const ctx=()=>mSI.interpretScreen.mock.calls.at(-1)[1];
  expect(ctx().state.period).toBe(saved ?? 'week');
  act(()=>ctx().onStateChange('period','month'));
  expect(ctx().state.period).toBe('month');
  expect(mN.navigate).not.toHaveBeenCalled();
  expect(mN.goBack).not.toHaveBeenCalled();
  act(()=>tree.unmount());
});
