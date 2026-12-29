import React from 'react';
import {act, create, ReactTestRenderer} from 'react-test-renderer';
import {ActionBarComponent} from '../../../src/schema/components/ActionBarComponent';
import {SafeAreaViewComponent} from '../../../src/schema/components/SafeAreaViewComponent';
import type {RenderContext} from '../../../src/types';

jest.mock('../../../src/adapters',()=>({
  SDKView:'View',SDKScrollView:'Scroll',
  getDefaultSafeAreaInsets:()=>({top:40,bottom:34,left:3,right:4}),
}));

function layout(headerVisible:boolean, placement:'top'|'bottom') {
  const context={headerVisible,designTokens:{colors:{}}} as RenderContext;
  let view!:ReactTestRenderer;
  act(()=>{view=create(<ActionBarComponent node={{type:'action_bar',placement,barPadding:10}} context={context}/>)});
  const props=view.root.findByType('Scroll' as any).props;
  act(()=>view.unmount());
  return props;
}
test('the pinned edge alone consumes its inset, accounting for the SDK header',()=>{
  expect(layout(false,'top').contentContainerStyle).toMatchObject({paddingTop:50,paddingBottom:10,paddingLeft:13,paddingRight:14});
  expect(layout(true,'top').contentContainerStyle.paddingTop).toBe(10);
  const footer=layout(false,'bottom');
  expect(footer.contentContainerStyle).toMatchObject({paddingTop:10,paddingBottom:44});
  expect(footer.keyboardShouldPersistTaps).toBe('handled');
  expect(footer.style.maxHeight).toBe('35%');
});
test('the screen body does not duplicate the bar insets',()=>{
  let view!:ReactTestRenderer;
  const body=(pinned:boolean)=><SafeAreaViewComponent node={{type:'safe_area_view'}}
    context={{topBarVisible:pinned,bottomBarVisible:pinned} as RenderContext}/>;
  act(()=>{view=create(body(true))});
  const style=()=>view.root.findByType('View' as any).props.style;
  expect(style().paddingTop).toBeUndefined();
  expect(style().paddingBottom).toBeUndefined();
  act(()=>view.update(body(false)));
  expect(style()).toMatchObject({paddingTop:40,paddingBottom:34});
  act(()=>view.unmount());
});
