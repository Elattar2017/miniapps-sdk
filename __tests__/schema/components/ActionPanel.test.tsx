import React from 'react';
import {act,create,ReactTestRenderer} from 'react-test-renderer';
import {Platform,AccessibilityInfo} from 'react-native';
import {BottomSheetComponent} from '../../../src/schema/components/BottomSheetComponent';
import {ConfirmationDialog} from '../../../src/schema/components/ActionPanel';
import {ButtonComponent} from '../../../src/schema/components/ButtonComponent';
import type {RenderContext} from '../../../src/types';

jest.mock('react-native',()=>({
  Platform:{OS:'android'},Dimensions:{get:()=>({width:390,height:844})},
  findNodeHandle:(ref:{id:number})=>ref.id,AccessibilityInfo:{setAccessibilityFocus:jest.fn()},
}));
jest.mock('../../../src/adapters',()=>({
  SDKModal:'Modal',SDKView:'View',SDKTouchableOpacity:'Button',SDKText:'Text',SDKScrollView:'Scroll',
  getSafeAreaInsets:()=>({top:24,bottom:16,left:0,right:0}),
}));
const cancel={action:'show_toast' as const,message:'Cancelled'};
const save={action:'show_toast' as const,message:'Saved'};
test.each(['android','ios'])('Back and selection are exclusive and focus returns on %s',os=>{
  Object.assign(Platform,{OS:os});
  const onAction=jest.fn(),focus=jest.fn();
  const context={onAction,designTokens:{colors:{primary:'#123456'}}} as unknown as RenderContext;
  let tree!:ReactTestRenderer;
  act(()=>{tree=create(<BottomSheetComponent node={{type:'bottom_sheet',presentation:'menu',title:'Actions',onDismiss:cancel}} context={context}>
    <ButtonComponent node={{type:'button',label:'Save',onPress:save}} context={context}/>
  </BottomSheetComponent>,{createNodeMock:el=>el.type==='Button'?{
    id:7,focus,measureInWindow:(cb:Function)=>cb(300,750,72,48),
  }:{id:9}});});
  const open=()=>act(()=>tree.root.findByProps({accessibilityLabel:'Actions'}).props.onPress());
  open();
  const modal=tree.root.findByType('Modal' as any);
  expect(tree.root.findByType('Scroll' as any).props.style.bottom).toBe(100);
  const back=modal.props.onRequestClose, dismiss=modal.props.onDismiss;
  const select=tree.root.findByProps({accessibilityLabel:'Save'}).props.onPress;
  act(()=>{modal.props.onShow();back();back();select();dismiss();dismiss();});
  expect(onAction.mock.calls).toEqual([[cancel]]);
  expect(focus).toHaveBeenCalledTimes(1);
  expect(AccessibilityInfo.setAccessibilityFocus).toHaveBeenLastCalledWith(7);
  open();
  const choice=tree.root.findByProps({accessibilityLabel:'Save'}).props.onPress;
  const next=tree.root.findByType('Modal' as any).props;
  act(()=>{choice();next.onRequestClose();next.onDismiss();});
  expect(onAction.mock.calls).toEqual([[cancel],[save]]);
  act(()=>tree.unmount());
});

test('native confirmation Back cannot dispatch success after cancellation',()=>{
  const finish=jest.fn();
  let tree!:ReactTestRenderer;
  act(()=>{tree=create(<ConfirmationDialog ar={false} finish={finish} action={{action:'confirm',onSuccess:save,onCancel:cancel}}/>);});
  const modal=tree.root.findByType('Modal' as any).props;
  const press=tree.root.findAllByType('Button' as any)[1].props.onPress;
  act(()=>{modal.onRequestClose();press();modal.onDismiss();});
  expect(finish.mock.calls).toEqual([[cancel]]);
  act(()=>tree.unmount());
});
