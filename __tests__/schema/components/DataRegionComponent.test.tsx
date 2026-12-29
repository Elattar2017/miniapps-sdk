import React from 'react';
import {act,create,ReactTestRenderer} from 'react-test-renderer';
import {DataRegionComponent} from '../../../src/schema/components/DataRegionComponent';
import type {RenderContext} from '../../../src/types';

jest.mock('../../../src/adapters',()=>({
  SDKView:'View',SDKText:'Text',SDKTouchableOpacity:'Button',SDKActivityIndicator:'Spinner',
}));

test('renders custom copy, retains loaded content across refresh and scopes retry',()=>{
  const release=jest.fn();
  const registerRegion=jest.fn(()=>release);
  const reloadSource=jest.fn();
  const render=(status:string)=>{
    const context={registerRegion,reloadSource,sourceStatus:{plans:status},designTokens:{colors:{}}} as unknown as RenderContext;
    return <DataRegionComponent context={context} node={{type:'data_region',dataSource:'$data.plans',
      loadingMessage:'Please wait',emptyMessage:'No plans',retryLabel:'Try again',offlineMessage:'Disconnected'}}>
      <React.Fragment>Saved plan</React.Fragment>
    </DataRegionComponent>;
  };
  let tree!:ReactTestRenderer;
  act(()=>{tree=create(render('Loading'));});
  const output=()=>JSON.stringify(tree.toJSON());
  expect(registerRegion).toHaveBeenCalledWith('plans');
  expect(output()).toContain('Please wait');
  expect(output()).not.toContain('Saved plan');
  act(()=>tree.update(render('Empty')));
  expect(output()).toContain('No plans');
  act(()=>tree.update(render('Refreshing')));
  expect(output()).toContain('Saved plan');
  expect(tree.root.findAllByType('Button' as any)).toHaveLength(0);
  act(()=>tree.update(render('Stale offline')));
  expect(output()).toContain('Disconnected');
  expect(output()).toContain('Saved plan');
  expect(output()).toContain('Try again');
  act(()=>tree.root.findByType('Button' as any).props.onPress());
  expect(reloadSource).toHaveBeenCalledWith('plans');
  act(()=>tree.unmount());
  expect(release).toHaveBeenCalledTimes(1);
});
