import React from 'react';
import {act,create,ReactTestRenderer} from 'react-test-renderer';
import {AccessibilityInfo} from 'react-native';
import {QuantitySelector} from '../../../src/schema/components/QuantitySelector';
import {submissionErrors} from '../../../src/schema/field-model';
import type {RenderContext,SchemaNode} from '../../../src/types';

jest.mock('react-native',()=>({Platform:{OS:'ios'},AccessibilityInfo:{announceForAccessibility:jest.fn()}}));
jest.mock('../../../src/adapters',()=>({
  SDKView:'View',SDKText:'Text',SDKTouchableOpacity:'Button',SDKTextInput:'Input'
}));

test('rapid taps respect the limit before rerender, stock changes announce and block stale submissions',()=>{
  const state={count:0,available:6};
  const node:SchemaNode={type:'quantity_selector',id:'units',bind:'$state.count',label:'Units',minValue:0,
    maxValue:10,increment:2,stockBinding:'$state.available',onChange:{action:'update_state',key:'last'}};
  const context={state,data:{},designTokens:{colors:{}},onStateChange:jest.fn(),onAction:jest.fn()} as unknown as RenderContext;
  let tree!:ReactTestRenderer;
  const render=()=><QuantitySelector node={node} context={context}/>;
  act(()=>{tree=create(render());});
  const button=(verb:string)=>tree.root.findByProps({accessibilityLabel:verb+' Units'}).props;
  const input=()=>tree.root.findByType('Input' as any).props;
  expect(button('Decrease').disabled).toBe(true);
  const increase=button('Increase').onPress;
  act(()=>{for(let n=0;n<100;n++) increase();});
  expect((context.onStateChange as jest.Mock).mock.calls).toEqual([['count',2],['count',4],['count',6]]);
  expect(context.onAction).toHaveBeenLastCalledWith(expect.objectContaining({payload:{value:6}}));
  state.count=6;
  act(()=>tree.update(render()));
  expect(button('Increase').disabled).toBe(true);
  state.available=3;
  act(()=>tree.update(render()));
  expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(expect.stringContaining('Maximum 2'));
  expect(input().value).toBe('6');
  expect(submissionErrors(node,{units:'$state.count'},state).units).toBeDefined();
  act(()=>button('Decrease').onPress());
  expect(context.onStateChange).toHaveBeenLastCalledWith('count',2);
  state.count=2;
  act(()=>tree.update(render()));
  expect(submissionErrors(node,{units:'$state.count'},state)).toEqual({});
  act(()=>input().onChangeText('١'));
  expect(context.onStateChange).toHaveBeenLastCalledWith('count',null);
  act(()=>input().onChangeText('٢'));
  expect(context.onStateChange).toHaveBeenLastCalledWith('count',2);
  act(()=>tree.unmount());
});
