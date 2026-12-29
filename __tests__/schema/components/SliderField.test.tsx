import React from 'react';
import {act,create,ReactTestRenderer} from 'react-test-renderer';
import {SliderField} from '../../../src/schema/components/SliderField';
import type {SchemaNode,RenderContext} from '../../../src/types';

jest.mock('react-native',()=>({I18nManager:{isRTL:false}}));
jest.mock('../../../src/adapters/RenderAdapter',()=>({SDKView:'View'}));
jest.mock('../../../src/adapters',()=>({
  ...jest.requireActual('../../../src/adapters/SliderAdapter'),
  SDKView:'View',SDKText:'Text',SDKTextInput:'Input'
}));

function setup(type:string){
  const node:SchemaNode={type,id:'price',label:'Price',minValue:0,maxValue:100,increment:0.5,
    onChange:{action:'update_state',key:'live'},onCommit:{action:'update_state',key:'done'}};
  const events:Record<string,unknown[]>={live:[],done:[]};
  const context={state:{},designTokens:{colors:{}},
    onAction:(a:any)=>events[a.key].push(a.payload.value),
    onStateChange:(key:string,value:unknown)=>{context.state[key]=value;tree.update(render());}
  } as unknown as RenderContext;
  let tree!:ReactTestRenderer;
  const render=()=><SliderField node={node} context={context}/>;
  act(()=>{tree=create(render());});
  const input=(index=0)=>tree.root.findAllByType('Input' as any)[index].props;
  const track=()=>tree.root.findAllByProps({accessibilityRole:'adjustable'})[0].props;
  return {events,context,track,input,dispose:()=>act(()=>tree.unmount())};
}

test('core adapter drag and typed entry commit once each without a native slider package',()=>{
  const {track,input,events,dispose}=setup('slider');
  act(()=>track().onLayout({nativeEvent:{layout:{width:224}}}));
  act(()=>track().onResponderGrant({nativeEvent:{locationX:62}}));
  act(()=>track().onResponderMove({nativeEvent:{locationX:112}}));
  expect(events.live).toEqual([25,50]);
  expect(events.done).toEqual([]);
  act(()=>track().onResponderRelease());
  expect(input().value).toBe('50');
  act(()=>track().onAccessibilityAction({nativeEvent:{actionName:'increment'}}));
  act(()=>input().onChangeText('٥٠'));
  act(()=>{input().onSubmitEditing();input().onBlur();});
  expect(events.done).toEqual([50,50.5,50]);
  dispose();
});

test('range edits reject crossing and commit an ordered numeric pair',()=>{
  const {input,events,context,dispose}=setup('range_selector');
  act(()=>input(1).onChangeText('49.5'));
  act(()=>input(1).onBlur());
  act(()=>input().onChangeText('50'));
  act(()=>input().onBlur());
  expect(context.state.price).toBeNull();
  expect(events.done).toEqual([[0,49.5]]);
  act(()=>input().onChangeText('24.5'));
  act(()=>input().onBlur());
  expect(events.done).toEqual([[0,49.5],[24.5,49.5]]);
  expect(context.state.price).toEqual([24.5,49.5]);
  dispose();
});
