import React from 'react';
import {act,create,ReactTestRenderer} from 'react-test-renderer';
import {Carousel} from '../../../src/schema/components/Carousel';
import {ImageComponent} from '../../../src/schema/components/ImageComponent';
import type {RenderContext} from '../../../src/types';

jest.mock('react-native',()=>({
  Platform:{OS:'android'},I18nManager:{isRTL:false},findNodeHandle:()=>7,
  AccessibilityInfo:{setAccessibilityFocus:jest.fn()},
}));
jest.mock('../../../src/adapters',()=>({
  SDKView:'View',SDKText:'Text',SDKImage:'Image',SDKTouchableOpacity:'Button',
  SDKModal:'Modal',SDKScrollView:'Scroll',getSafeAreaInsets:()=>({top:0,bottom:0,left:0,right:0}),
  // Force every virtual cell to render to test the image limit independently of FlatList.
  SDKFlatList:({data,renderItem}:any)=>data.map((item:unknown,index:number)=>
    React.createElement(React.Fragment,{key:index},renderItem({item,index}))),
}));

test('only adjacent photos mount, failure stays local and native Back refocuses the opener',()=>{
  const focus=jest.fn();
  const items=Array.from({length:500},(_,i)=>'https://example.com/'+i+'.png');
  const renderPage=jest.fn((item:unknown,i:number)=><ImageComponent context={context}
    node={{type:'image',source:String(item),alt:'Photo '+i,fallbackSource:'https://example.com/backup.png'}}/>);
  const context={state:{gallery:250},data:{items},designTokens:{colors:{}},onStateChange:jest.fn()} as unknown as RenderContext;
  let tree!:ReactTestRenderer;
  act(()=>{tree=create(<Carousel context={context} renderPage={renderPage}
    node={{type:'carousel',gallery:true,id:'gallery',label:'Photos',dataSource:'items'}}/>,
    {createNodeMock:el=>el.type==='Button'?{focus}:null});});
  act(()=>tree.root.findAllByType('View' as any)[1].props.onLayout({nativeEvent:{layout:{width:320}}}));
  const images=()=>tree.root.findAllByType('Image' as any);
  expect(images()).toHaveLength(6);
  expect(new Set(images().map(el=>el.props.source.uri))).toEqual(new Set(items.slice(249,252)));
  const target=()=>tree.root.findByProps({accessibilityLabel:'View Photo 250'});
  act(()=>target().findByType('Image' as any).props.onError());
  expect(target().findByType('Image' as any).props.source.uri).toContain('backup.png');
  act(()=>target().props.onPress());
  const modal=()=>tree.root.findAllByType('Modal' as any).find(el=>el.props.visible)!;
  act(()=>modal().findByProps({accessibilityLiveRegion:'polite'}).parent!.findAllByType('Button' as any)[1].props.onPress());
  expect(modal().findByProps({accessibilityLiveRegion:'polite'}).children.join('')).toBe('2×');
  act(()=>modal().props.onRequestClose());
  expect(focus).toHaveBeenCalledTimes(1);
  expect(modal()).toBeUndefined();
  expect(images().filter(el=>el.props.source.uri.includes('backup'))).toHaveLength(1);
  act(()=>tree.unmount());
});

test('fallback exhaustion is cleared when an image is reused for another record',()=>{
  const context={onAction:jest.fn()} as unknown as RenderContext;
  const render=(source:string)=><ImageComponent context={context} node={{type:'image',source,alt:source,
    aspectRatio:'3:2',fallbackSource:'backup',onError:{action:'show_toast',message:'Unavailable'}}}/>;
  let tree!:ReactTestRenderer;
  act(()=>{tree=create(render('first'));});
  const image=()=>tree.root.findByType('Image' as any);
  expect(image().props.style.aspectRatio).toBe(1.5);
  act(()=>image().props.onError());
  expect(image().props.source.uri).toBe('backup');
  act(()=>image().props.onError());
  expect(tree.root.findByProps({accessibilityLabel:'Image unavailable · first'})).toBeTruthy();
  expect(context.onAction).toHaveBeenCalledTimes(1);
  act(()=>tree.update(render('next')));
  expect(image().props.source.uri).toBe('next');
  act(()=>tree.unmount());
});

test('avatar retries a shared URL on record change and labels missing photos with the current name',()=>{
  const context={} as RenderContext;
  const render=(alt:string,source?:string)=><ImageComponent context={context}
    node={{type:'image',avatar:true,avatarFallback:'initials',alt,source}}/>;
  const url='https://example.com/latest.png';
  let tree!:ReactTestRenderer;
  act(()=>{tree=create(render('Nour',url));});
  const image=()=>tree.root.findByType('Image' as any);
  const fallback=(name:string)=>tree.root.findByProps({accessibilityLabel:name}).findByType('Text' as any).props.children;
  const lateError=image().props.onError;
  act(()=>lateError());
  expect(fallback('Nour')).toBe('N');
  act(()=>tree.update(render('Mona Ali',url)));
  act(()=>lateError());
  expect(image().props.accessibilityLabel).toBe('Mona Ali');
  expect(image().props.style.borderRadius).toBe(24);
  act(()=>image().props.onError());
  expect(fallback('Mona Ali')).toBe('MA');
  act(()=>tree.update(render('ليلى')));
  expect(fallback('ليلى')).toBe('ل');
  act(()=>tree.unmount());
});
