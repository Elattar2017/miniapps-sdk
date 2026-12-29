import React from 'react';
import {act,create,ReactTestRenderer} from 'react-test-renderer';
import {CollectionView} from '../../../src/schema/components/CollectionView';
import {ChoiceField} from '../../../src/schema/components/ChoiceField';
import {SelectComponent} from '../../../src/schema/components/SelectComponent';
import {ValidationEngine} from '../../../src/schema/ValidationEngine';
import {InputComponent} from '../../../src/schema/components/InputComponent';
import {collectionRows} from '../../../src/schema/collection';
import type {RenderContext} from '../../../src/types';

jest.mock('../../../src/adapters',()=>({
  SDKView:'View',SDKText:'Text',SDKFlatList:'List',SDKTouchableOpacity:'Button',
  SDKSwitch:'Switch',SDKTextInput:'Input',SDKScrollView:'Scroll'
}));

function context() {
  return {user:{id:'demo'},data:{},state:{},designTokens:{colors:{}},onAction:jest.fn(),onStateChange:jest.fn()} as unknown as RenderContext;
}

test('collection maps source fields, searches 1,000 items and dispatches the stable ID',()=>{
  const ctx=context();
  ctx.data.items=Array.from({length:1000},(_,i)=>({code:i,name:'Service '+i}));
  const node={type:'collection_view',dataSource:'items',idField:'code',titleField:'name',displayMode:'grid',
    onPress:{action:'update_state' as const,key:'chosen',value:'$item.id'}};
  let view!:ReactTestRenderer;
  act(()=>{view=create(<CollectionView node={node} context={ctx}/>);});
  const list=()=>view.root.findByType('List' as any).props;
  expect(list().numColumns).toBe(2);
  expect(list().data).toHaveLength(1000);
  expect(list().initialNumToRender).toBe(8);
  act(()=>view.root.findByType('Input' as any).props.onChangeText('999'));
  expect(list().data).toHaveLength(1);
  const row=()=>list().renderItem({item:list().data[0]}).props;
  act(()=>row().onPress());
  expect(ctx.onAction).toHaveBeenCalledWith({...node.onPress,value:'999'});
  expect(row().accessibilityState.selected).toBe(true);
  expect(collectionRows([{code:1,name:'A'},{code:'1',name:'B'}],node)).toBeUndefined();
  act(()=>view.unmount());
});

test('radio respects disabled choices and switch emits actual booleans',()=>{
  const ctx=context();
  let view!:ReactTestRenderer;
  const base={label:'Choice',id:'field',bind:'answer',onChange:{action:'update_state' as const,key:'last'}};
  act(()=>{view=create(<ChoiceField context={ctx} node={{...base,type:'radio_group',options:[
    {label:'One',value:'a',disabled:true},{label:'Two',value:'b'}]}}/>);});
  const buttons=view.root.findAllByType('Button' as any);
  act(()=>buttons[0].props.onPress());
  expect(ctx.onStateChange).not.toHaveBeenCalled();
  act(()=>buttons[1].props.onPress());
  expect(ctx.onStateChange).toHaveBeenCalledWith('answer','b');
  act(()=>view.update(<ChoiceField context={ctx} node={{...base,type:'switch'}}/>));
  act(()=>view.root.findByType('Switch' as any).props.onValueChange(true));
  expect(ctx.onStateChange).toHaveBeenCalledWith('answer',true);
  expect(ctx.onAction).toHaveBeenLastCalledWith({...base.onChange,payload:{value:true}});
  act(()=>view.unmount());
});

test('multiline input preserves Arabic and English line breaks and the native limit',()=>{
  const ctx=context();
  let view!:ReactTestRenderer;
  act(()=>{view=create(<InputComponent context={ctx} node={{type:'input',id:'details',multiline:true,maxLength:120}}/>);});
  const field=view.root.findByType('Input' as any);
  expect(field.props).toMatchObject({multiline:true,maxLength:120});
  act(()=>field.props.onChangeText('مرحبا\nHello'));
  expect(ctx.onStateChange).toHaveBeenCalledWith('details','مرحبا\nHello');
  act(()=>view.unmount());
});

test('multiple mode searches source labels and emits arrays of stable values',()=>{
  const ctx=context();
  ctx.data.topics=[{label:'A',value:'x'},{label:'B',value:'y'},{label:'C',value:'z'}];
  ctx.state.topics=['x'];
  const node={type:'select',id:'topics',multiple:true,optionsSource:'topics',selectionLimit:2};
  let view!:ReactTestRenderer;
  act(()=>{view=create(<SelectComponent context={ctx} node={node}/>);});
  act(()=>view.root.findByType('Input' as any).props.onChangeText('B'));
  const choices=()=>view.root.findAllByType('Button' as any).filter(b=>b.props.accessibilityRole==='checkbox');
  expect(choices()).toHaveLength(1);
  act(()=>choices()[0].props.onPress());
  expect(ctx.onStateChange).toHaveBeenCalledWith('topics',['x','y']);
  ctx.state.topics=['x','y'];
  act(()=>view.update(<SelectComponent context={ctx} node={node}/>));
  act(()=>view.root.findByType('Input' as any).props.onChangeText(''));
  expect(choices()[2].props.disabled).toBe(true);
  expect(new ValidationEngine().validate([],[{rule:'required'}]).valid).toBe(false);
  act(()=>view.unmount());
});

test('segments write a single bound value, ignore repeated and disabled choices and reflow without navigation',()=>{
  const ctx=context();
  ctx.state={period:'week'};
  const node={type:'segmented_control',id:'filter',bind:'$state.period',label:'Period',
    options:[{label:'Week',value:'week'},{label:'Month',value:'month'},{label:'Year',value:'year',disabled:true}],
    onChange:{action:'update_state' as const,key:'selected',value:'$event.value'}};
  let tree!:ReactTestRenderer;
  act(()=>{tree=create(<ChoiceField node={node} context={ctx}/>);});
  const radios=()=>tree.root.findAllByProps({accessibilityRole:'radio'});
  const group=()=>tree.root.findByProps({accessibilityRole:'radiogroup'});
  expect(group().props.style.flexDirection).toBe('row');
  act(()=>{radios()[0].props.onPress();radios()[2].props.onPress();});
  expect(ctx.onAction).not.toHaveBeenCalled();
  act(()=>{radios()[1].props.onPress();radios()[1].props.onPress();});
  expect(ctx.onStateChange).toHaveBeenCalledTimes(1);
  expect(ctx.onStateChange).toHaveBeenCalledWith('period','month');
  expect(ctx.onAction).toHaveBeenCalledTimes(1);
  expect(ctx.onAction).toHaveBeenCalledWith({...node.onChange,payload:{value:'month'}});
  act(()=>tree.update(<ChoiceField node={node} context={{...ctx,state:{period:'month'},isRTL:true}}/>));
  expect(radios().map(r=>r.props.accessibilityState.checked)).toEqual([false,true,false]);
  act(()=>group().props.onLayout({nativeEvent:{layout:{width:160}}}));
  expect(group().props.style.flexDirection).toBe('column');
  expect(ctx.onAction).toHaveBeenCalledTimes(1);
  act(()=>tree.unmount());
});

test('rating recognizes saved numeric zero, announces its scale and clears to unanswered',()=>{
  const ctx=context();
  const node={type:'radio_group',rating:true,allowClear:true,showStars:true,label:'Service',id:'score',bind:'rating',
    onChange:{action:'update_state' as const,key:'lastScore'},
    options:[{value:'0',label:'Zero'},{value:'1',label:'Poor',disabled:true},{value:'2',label:'Good'}]};
  let tree!:ReactTestRenderer;
  const render=()=><ChoiceField node={node} context={ctx}/>;
  ctx.state.rating=0;
  act(()=>{tree=create(render());});
  const radio=(index:number)=>tree.root.findAllByProps({accessibilityRole:'radio'})[index].props;
  const clear=()=>tree.root.findByProps({accessibilityLabel:'Clear rating'}).props;
  expect(radio(0).accessibilityLabel).toBe('Service, 0 out of 2, Zero');
  expect(radio(0).accessibilityState.checked).toBe(true);
  expect(clear().disabled).toBe(false);
  act(()=>radio(1).onPress());
  expect(ctx.onStateChange).not.toHaveBeenCalled();
  const required=(value:unknown)=>new ValidationEngine().validate(value,[{rule:'required'}]).valid;
  expect(required(ctx.state.rating)).toBe(true);
  act(()=>clear().onPress());
  expect(ctx.onStateChange).toHaveBeenCalledWith('rating','');
  expect(ctx.onAction).toHaveBeenLastCalledWith({...node.onChange,payload:{value:''}});
  ctx.state.rating='';
  act(()=>tree.update(render()));
  expect(required(ctx.state.rating)).toBe(false);
  expect(clear().disabled).toBe(true);
  expect(radio(0).accessibilityState.checked).toBe(false);
  act(()=>radio(0).onPress());
  expect(ctx.onStateChange).toHaveBeenLastCalledWith('rating','0');
  expect(required('0')).toBe(true);
  act(()=>tree.unmount());
});

test('event history keeps source order and exposes read-only entries without selection',()=>{
  const ctx=context();
  ctx.data.events=[{id:'z',label:'Start',timestamp:'11:00',status:'Pending'},
    {id:'a',label:'Closure',timestamp:'11:30',status:'Cancelled',current:true}];
  let tree!:ReactTestRenderer;
  act(()=>{tree=create(<CollectionView context={ctx} node={{type:'collection_view',displayMode:'history',dataSource:'events'}}/>);});
  const list=tree.root.findByType('List' as any).props;
  expect(list.data.map((row:any)=>row.id)).toEqual(['z','a']);
  expect(list.data[1].price).toBe('Current · Cancelled');
  expect(list.renderItem({item:list.data[1]}).props.onPress).toBeUndefined();
  act(()=>tree.unmount());
});
