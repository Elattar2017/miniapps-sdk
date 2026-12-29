import React from 'react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { ComparisonList } from '../../../src/schema/components/ComparisonList';
import type { RenderContext } from '../../../src/types';

jest.mock('../../../src/adapters', () => ({
  SDKView:'View', SDKText:'Text', SDKTextInput:'Input', SDKTouchableOpacity:'Pressable', SDKFlatList:'FlatList',
}));

it('delegates 1,000 rows to FlatList with stable keys and retains comparison across filters', () => {
  const plans = Array.from({ length:1000 }, (_, i) => ({ id:i, title:'Plan ' + i, category:i%2 ? 'Home' : 'Mobile' }));
  const context = { data: { plans }, designTokens: { colors: {} } } as unknown as RenderContext;
  let view: ReactTestRenderer;
  act(() => { view = create(React.createElement(ComparisonList, { node: { type:'comparison_list', dataSource:'plans' }, context })); });
  const list = () => view!.root.findByType('FlatList' as any).props;
  expect(list().data).toHaveLength(1000);
  expect(list().initialNumToRender).toBe(8);
  expect(list().keyExtractor(list().data[0])).toBe('0');
  const tap = (i: number) => act(() => { list().renderItem({item:list().data[i]}).props.onPress(); });
  tap(0);
  act(() => view!.root.findByType('Input' as any).props.onChangeText('999'));
  expect(list().data).toHaveLength(1);
  tap(0);
  const compare = view!.root.findAllByType('Pressable' as any).at(-1)!;
  expect(compare.props.disabled).toBe(false);
  act(() => compare.props.onPress());
  expect(list().data.map(({id}: {id:string}) => id)).toEqual(['0','999']);
  act(() => view!.unmount());
});

it('exposes hidden choices for removal and drops stale IDs on a source refresh', () => {
  const plans = [{ id:'1', title:'One' }, { id:'2', title:'Two' }, { id:'3', title:'Three' }];
  const render = (data: typeof plans) => React.createElement(ComparisonList, {
    node: { type:'comparison_list', dataSource:'plans' },
    context: { data: {plans:data}, designTokens: {colors:{}} } as unknown as RenderContext,
  });
  let view: ReactTestRenderer;
  act(() => { view = create(render(plans)); });
  const list = () => view.root.findByType('FlatList' as any).props;
  const row = (index: number) => list().renderItem({item:list().data[index]}).props;
  const buttons = () => view.root.findAllByType('Pressable' as any);
  const compare = () => buttons().at(-1)!.props;
  act(() => row(0).onPress());
  act(() => row(1).onPress());
  act(() => compare().onPress());
  expect(row(0).accessibilityState).toEqual({checked:true, disabled:true});
  act(() => compare().onPress());
  act(() => view.root.findByType('Input' as any).props.onChangeText('Three'));
  expect(row(0).disabled).toBe(true);
  act(() => buttons().find(b => b.props.accessibilityLabel === 'Remove One')!.props.onPress());
  expect(row(0).disabled).toBe(false);
  act(() => row(0).onPress());
  expect(compare().disabled).toBe(false);
  act(() => view.update(render(plans.slice(2))));
  act(() => view.update(render(plans)));
  expect(compare().disabled).toBe(true);
  expect(buttons().some(b => b.props.accessibilityLabel === 'Remove Two')).toBe(false);
  act(() => view.unmount());
});

it('discards comparison IDs, query and filters on account or screen changes', () => {
  const plans = [{id:'1',title:'One',category:'Home'}, {id:'2',title:'Two',category:'Mobile'}];
  const render = (userId:string, screenId:string) => React.createElement(ComparisonList, {
    node:{type:'comparison_list', dataSource:'plans'},
    context:{data:{plans}, designTokens:{colors:{}}, user:{id:userId}, screenId} as unknown as RenderContext,
  });
  let view: ReactTestRenderer;
  act(() => { view = create(render('first','home')); });
  const list = () => view.root.findByType('FlatList' as any).props;
  const query = () => view.root.findByType('Input' as any).props;
  for (const identity of [['second','home'], ['second','another']]) {
    act(() => view.root.findByProps({accessibilityLabel:'Home'}).props.onPress());
    act(() => query().onChangeText('One'));
    act(() => list().renderItem({item:list().data[0]}).props.onPress());
    act(() => view.update(render(identity[0], identity[1])));
    expect(query().value).toBe('');
    expect(list().data).toHaveLength(2);
    expect(list().extraData).toEqual([]);
  }
  act(() => view.unmount());
});
