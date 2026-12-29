import React from 'react';
import {act,create,ReactTestRenderer} from 'react-test-renderer';
import {StackComponent, StackLayerComponent} from '../../../src/schema/components/StackComponent';
import type {RenderContext} from '../../../src/types';

jest.mock('../../../src/adapters',()=>({SDKView:'View'}));
jest.mock('react-native-svg',()=>({Svg:'Svg',Defs:'Defs',LinearGradient:'Gradient',Stop:'Stop',Rect:'Rect'}),{virtual:true});

test.each([false,true])('sets logical layout direction and keeps paint and reading order (RTL %s)',rtl=>{
  const context={isRTL:rtl,designTokens:{colors:{}}} as RenderContext;
  let tree!:ReactTestRenderer;
  act(()=>{tree=create(
    <StackComponent context={context} node={{type:'stack',stackHeight:210,stackRadius:14}}>
      <StackLayerComponent context={context} node={{type:'stack_layer',anchor:'top-end',inset:16}}>Offer</StackLayerComponent>
      <StackLayerComponent context={context} node={{type:'stack_layer',anchor:'bottom-start',inset:20}}>Action</StackLayerComponent>
      <StackLayerComponent context={context} node={{type:'stack_layer',anchor:'fill',decorative:true,
        gradientFrom:'#12345600',gradientTo:'#123456FF'}}/>
    </StackComponent>
  );});
  const views=tree.root.findAllByType('View' as any);
  expect(views[0].props.style).toMatchObject({height:210,borderRadius:14,direction:rtl?'rtl':'ltr'});
  const [tag,button,decoration]=tree.root.findAllByType(StackLayerComponent).map(layer=>layer.findAllByType('View' as any)[0]);
  expect(tag.props.style).toMatchObject({alignItems:'flex-end',justifyContent:'flex-start',left:16,right:16});
  expect(button.props.style).toMatchObject({alignItems:'flex-start',justifyContent:'flex-end',bottom:20});
  expect(button.props.pointerEvents).toBe('box-none');
  expect(decoration.props).toMatchObject({pointerEvents:'none',accessibilityElementsHidden:true,importantForAccessibility:'no-hide-descendants'});
  expect(tree.root.findAllByType('Stop' as any).map(stop=>stop.props.stopOpacity)).toEqual([0,1]);
  act(()=>tree.unmount());
});
