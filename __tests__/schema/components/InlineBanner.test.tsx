import React from 'react';
import {act,create,ReactTestRenderer} from 'react-test-renderer';
import {InlineBanner} from '../../../src/schema/components/InlineBanner';
import type {RenderContext} from '../../../src/types';

jest.mock('../../../src/adapters',()=>({SDKView:'View',SDKText:'Text',SDKTouchableOpacity:'Button'}));
test('a source failure stays visible during retry until the GET succeeds',()=>{
  const reloadSource=jest.fn();
  const render=(status:string)=><InlineBanner context={{sourceStatus:{items:status},reloadSource} as unknown as RenderContext}
    node={{type:'inline_banner',value:'Cannot connect',dataSource:'items'}}/>;
  let tree!:ReactTestRenderer;
  act(()=>{tree=create(render('Loading'));});
  expect(tree.toJSON()).toBeNull();
  act(()=>tree.update(render('Offline')));
  const retry=()=>tree.root.findByType('Button' as any);
  act(()=>retry().props.onPress());
  expect(reloadSource).toHaveBeenCalledWith('items');
  act(()=>tree.update(render('Loading')));
  expect(retry().props.disabled).toBe(true);
  act(()=>retry().props.onPress());
  expect(reloadSource).toHaveBeenCalledTimes(1);
  act(()=>tree.update(render('Could not load')));
  expect(retry().props.disabled).toBe(false);
  act(()=>tree.update(render('')));
  expect(tree.toJSON()).toBeNull();
  act(()=>tree.unmount());
});
