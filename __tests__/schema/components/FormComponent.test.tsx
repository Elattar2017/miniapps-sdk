import React from 'react';
import {act,create,ReactTestRenderer} from 'react-test-renderer';
import {FormComponent} from '../../../src/schema/components/FormComponent';
import {InputComponent} from '../../../src/schema/components/InputComponent';
import {mergeFieldErrors} from '../../../src/schema/form-scope';
import type {RenderContext} from '../../../src/types';

jest.mock('../../../src/adapters',()=>({
  SDKView:'View',SDKText:'Text',SDKTouchableOpacity:'Button',SDKTextInput:'Input',
}));

test('form validates mounted fields in document order and keeps its continuation behind validation',()=>{
  const focus=jest.fn();
  const onAction=jest.fn();
  const context={user:{id:'one'},state:{},designTokens:{colors:{}},onAction} as unknown as RenderContext;
  const inputs=['first','hidden','last'].map(id=>({type:'input',id,label:id}));
  const onPress={action:'api_submit' as const,api:'/test'};
  const node={type:'form',label:'Send',children:inputs,onPress};
  const render=(ctx:RenderContext)=><FormComponent context={ctx} node={node}>
    {inputs.filter(i=>i.id!=='hidden').map(i=><InputComponent key={i.id} node={i} context={ctx}/>)}
  </FormComponent>;
  let view!:ReactTestRenderer;
  act(()=>{view=create(render(context),{createNodeMock:element=>({focus:()=>focus(element.props.accessibilityLabel)})});});
  const press=()=>view.root.findByType('Button' as any).props.onPress();
  act(press);
  expect(onAction).toHaveBeenCalledWith({action:'validate',fields:['first','last'],onValid:onPress});
  act(()=>view.update(render({...context,validationErrors:{last:['Missing'],first:['Required']}})));
  expect(focus).toHaveBeenCalledWith('first');
  act(()=>view.update(render({...context,submitBlocked:true})));
  act(press);
  expect(onAction).toHaveBeenCalledTimes(1);
  act(()=>view.unmount());
});

test('validating one group clears its previous errors and preserves the other group',()=>{
  const previous={first:['invalid'],second:['invalid']};
  expect(mergeFieldErrors(previous,['second'],{})).toEqual({first:['invalid']});
  expect(mergeFieldErrors(previous,undefined,{})).toEqual({});
});

test('address suggestions filter locally, accept manual text offline and emit the selected city once',()=>{
  const context={user:{id:'one'},state:{city:'ca'},data:{},designTokens:{colors:{}},
    onAction:jest.fn(),onStateChange:jest.fn()} as unknown as RenderContext;
  const node={type:'input',id:'city',label:'City',suggestionsSource:'cities',onChange:{action:'go_back' as const}};
  let view!:ReactTestRenderer;
  const render=()=> <InputComponent node={node} context={context}/>;
  act(()=>{view=create(render())});
  expect(JSON.stringify(view.toJSON())).toContain('Continue typing');
  act(()=>view.root.findByType('Input' as any).props.onChangeText('Unknown City'));
  expect(context.onStateChange).toHaveBeenCalledWith('city','Unknown City');
  context.data={cities:['Cairo','cairo',null,{name:'Invalid'},'Giza']};
  act(()=>view.update(render()));
  const options=view.root.findAllByType('Button' as any);
  expect(options).toHaveLength(1);
  act(()=>options[0].props.onPress());
  expect(context.onStateChange).toHaveBeenLastCalledWith('city','Cairo');
  expect(context.onAction).toHaveBeenCalledTimes(2);
  expect(context.onAction).toHaveBeenLastCalledWith(expect.objectContaining({payload:{value:'Cairo'}}));
  act(()=>view.unmount());
});
