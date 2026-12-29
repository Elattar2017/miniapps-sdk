import React from 'react';
import {act,create,ReactTestRenderer} from 'react-test-renderer';
import {CollectionView} from '../../../src/schema/components/CollectionView';
import type {RenderContext} from '../../../src/types';

jest.mock('../../../src/adapters',()=>({
  SDKView:'View', SDKScrollView:'Scroll', SDKTouchableOpacity:'Button', SDKText:'Text',
  SDKTextInput:'Input', SDKFlatList:'List', SDKModal:'Modal',
  getSafeAreaInsets:()=>({top:0,bottom:0,left:0,right:0}),
}));

test('detail follows the ID through resize and refresh without remounting the list or dispatching actions',()=>{
  const onAction=jest.fn(), reloadSource=jest.fn();
  const items=[{id:12,title:'Book'},{id:24,title:'Paper'}];
  const render=(rows=items,splitView=true)=><CollectionView
    context={{onAction,reloadSource,data:{items:rows},designTokens:{colors:{}}} as unknown as RenderContext}
    node={{type:'collection_view',dataSource:'items',displayMode:'adaptive',splitView,
      onPress:{action:'show_toast',message:'$item.id'}}}/>;
  let tree!:ReactTestRenderer;
  act(()=>{tree=create(render());});
  const list=()=>tree.root.findByType('List' as any);
  const modal=()=>tree.root.findAllByType('Modal' as any);
  const resize=(width:number)=>act(()=>tree.root.findAllByType('View' as any)[0].props.onLayout({nativeEvent:{layout:{width}}}));
  const original=list();
  act(()=>original.props.renderItem({item:original.props.data[1]}).props.onPress());
  for(const width of [600,599,800,390]){
    resize(width);
    expect(modal()).toHaveLength(width<600?1:0);
    expect(list()).toBe(original);
    expect(list().props.extraData).toBe('24');
  }
  act(()=>tree.update(render([{id:24,title:'Updated'},items[0]],false)));
  resize(900);
  expect(modal()).toHaveLength(1);
  expect(tree.root.findByProps({accessibilityRole:'header'}).props.children).toBe('Updated');
  expect(onAction).not.toHaveBeenCalled();
  expect(reloadSource).not.toHaveBeenCalled();
  act(()=>modal()[0].findAllByType('Button' as any)[1].props.onPress());
  expect(onAction).toHaveBeenCalledWith({action:'show_toast',message:'24'});
  act(()=>modal()[0].props.onRequestClose());
  expect(modal()).toHaveLength(0);
  expect(list()).toBe(original);
  expect(list().props.extraData).toBe('24');
  act(()=>list().props.renderItem({item:list().props.data[0]}).props.onPress());
  expect(modal()).toHaveLength(1);
  act(()=>tree.update(render([items[0]],false)));
  expect(modal()).toHaveLength(0);
  act(()=>tree.update(render(items,false)));
  expect(modal()).toHaveLength(0);
  act(()=>tree.unmount());
});

test('inbox groups unread rows first and limits recovery and navigation to approved actions',()=>{
  const onAction=jest.fn(),reloadSource=jest.fn();
  const items=[
    {id:'read',title:'Read notice',body:'First',read:true},
    {id:'order',title:'Shipment',body:'Sent',read:false,destination:'orders'},
    {id:'missing',title:'Expired',body:'Ended',read:false,destination:'expired'},
  ];
  const context={onAction,reloadSource,data:{items},designTokens:{colors:{}},
    resolveTextLink:(name:string)=>name==='inbox_orders'?'orders':undefined} as unknown as RenderContext;
  let tree!:ReactTestRenderer;
  act(()=>{tree=create(<CollectionView context={context} node={{type:'collection_view',dataSource:'items',
    displayMode:'inbox',onPress:{action:'api_submit',api:'/read',bodyTemplate:{id:'$item.id'}}}}/>);});
  const list=tree.root.findByType('List' as any).props;
  expect(list.data.map((row:any)=>row.id)).toEqual(['order','missing','read']);
  let rows!:ReactTestRenderer;
  act(()=>{rows=create(<>{list.data.map((item:any)=>React.cloneElement(list.renderItem({item}),{key:item.id}))}</>)});
  const press=(accessibilityLabel:string)=>act(()=>rows.root.findByProps({accessibilityLabel}).props.onPress());
  press('Refresh notifications · Expired');
  expect(reloadSource).toHaveBeenCalledWith('items');
  expect(onAction).not.toHaveBeenCalled();
  press('Mark as read · Shipment');
  expect(onAction).toHaveBeenCalledWith({action:'api_submit',api:'/read',bodyTemplate:{id:'order'}});
  press('Open · Shipment');
  expect(onAction).toHaveBeenLastCalledWith({action:'navigate',screen:'orders'});
  expect(rows.root.findAllByProps({accessibilityLabel:'Mark as read · Read notice'})).toHaveLength(0);
  act(()=>{tree.unmount();rows.unmount()});
});
