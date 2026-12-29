import React from 'react';
import {act,create,ReactTestRenderer} from 'react-test-renderer';
import {I18nManager} from 'react-native';
import {Carousel} from '../../../src/schema/components/Carousel';
import type {RenderContext} from '../../../src/types';

jest.mock('react-native',()=>({I18nManager:{isRTL:false}}));
jest.mock('../../../src/adapters',()=>({
  SDKView:'View',SDKScrollView:'Scroll',SDKText:'Text',SDKTouchableOpacity:'Button',SDKFlatList:'List',
}));

test.each([[false,false],[true,false],[true,true],[false,true]])('manual paging, rotation and shrink (RTL %s, device RTL %s)',(rtl,device)=>{
  Object.assign(I18nManager,{isRTL:device});
  const scrollToOffset=jest.fn(),onAction=jest.fn(),onStateChange=jest.fn();
  const node={type:'carousel',label:'Plans',id:'plans',dataSource:'items',bind:'$state.position',
    onChange:{action:'update_state' as const,key:'selected',value:'$event.value'}};
  const render=(position:number,count=4)=><Carousel node={node}
    context={{state:{position},data:{items:['A','B','C','D'].slice(0,count)},onAction,onStateChange,
      isRTL:rtl,designTokens:{colors:{}}} as unknown as RenderContext}
    renderPage={item=>String(item)}/>;
  let tree!:ReactTestRenderer;
  act(()=>{tree=create(render(0),{createNodeMock:()=>({scrollToOffset})});});
  const size=(width:number)=>act(()=>tree.root.findAllByType('View' as any)[1].props.onLayout({nativeEvent:{layout:{width}}}));
  size(300);
  const list=()=>tree.root.findByType('List' as any).props;
  expect(list().inverted).toBe(rtl!==device);
  expect(list().pagingEnabled).toBe(true);
  const end={nativeEvent:{contentOffset:{x:device?0:900}}};
  act(()=>{list().onScrollBeginDrag();list().onMomentumScrollEnd(end);list().onMomentumScrollEnd(end);});
  expect(onStateChange).toHaveBeenCalledWith('position',3);
  expect(onAction).toHaveBeenCalledWith({...node.onChange,payload:{value:3}});
  act(()=>tree.update(render(3)));
  size(480);
  expect(scrollToOffset).toHaveBeenLastCalledWith({offset:1440,animated:false});
  act(()=>tree.update(render(3,2)));
  expect(onStateChange).toHaveBeenLastCalledWith('position',1);
  expect(scrollToOffset).toHaveBeenLastCalledWith({offset:480,animated:false});
  expect(onAction).toHaveBeenCalledTimes(1);
  act(()=>tree.update(render(1,1)));
  expect(tree.root.findAllByType('Button' as any)).toHaveLength(0);
  expect(onStateChange).toHaveBeenLastCalledWith('position',0);
  expect(onAction).toHaveBeenCalledTimes(1);
  act(()=>tree.unmount());
});
