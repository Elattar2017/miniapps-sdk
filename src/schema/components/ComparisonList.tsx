import React, { useEffect, useMemo, useState } from 'react';
import { SDKFlatList, SDKText, SDKTextInput, SDKTouchableOpacity, SDKView } from '../../adapters';
import type { SchemaComponentProps } from '../../types';
import { choices, filterChoices, resultCount, toggleChoice, type Choice } from '../comparison';

export function ComparisonList(props: SchemaComponentProps) {
  const { context, node } = props;
  const identity = [context.tenantId, context.moduleId, context.user?.id, context.screenId, node.id, node.dataSource];
  return <ComparisonSession key={JSON.stringify(identity)} {...props} />;
}

function ComparisonSession({ node, context }: SchemaComponentProps) {
  const source = node.dataSource?.replace(/^\$data\./, '') ?? '';
  const raw = context.data[source];
  const rows = useMemo(() => choices(raw), [raw]);
  const [query, search] = useState('');
  const [category, filter] = useState('');
  const [ids, select] = useState<string[]>([]);
  const [comparing, compare] = useState(false);
  const colors = context.designTokens.colors;
  const ink = colors.text ?? '#172033';
  const primary = colors.primary ?? '#244ac8';
  const ar = context.locale?.startsWith('ar') ?? false;
  const all = ar ? 'الكل' : 'All';
  const searchLabel = node.placeholder ?? (ar ? 'بحث' : 'Search');
  const visible = useMemo(() => filterChoices(rows ?? [], query, category), [rows, query, category]);
  useEffect(() => {
    if (!rows) return;
    const available = new Set(rows.map(row => row.id));
    if (ids.some(id => !available.has(id))) {
      select(ids.filter(id => available.has(id)));
      compare(false);
    }
    if (category && !rows.some(row => row.category === category)) filter('');
  }, [rows, ids, category]);
  if (!rows) return <SDKText accessibilityRole="alert" style={{ color: ink }}>
    {raw == null ? '' : ar ? 'تحقق من البيانات والمعرفات' : 'Check the list data and unique IDs.'}
  </SDKText>;
  const selected = rows.filter(row => ids.includes(row.id));
  const selectedIds = selected.map(row => row.id);
  const reviewing = comparing && selected.length === 2;
  const categories = Array.from(new Set(rows.map(r => r.category).filter(Boolean)));
  const render = ({ item }: { item: Choice }) => {
    const checked = selectedIds.includes(item.id);
    const disabled = !checked && selectedIds.length === 2;
    return <SDKTouchableOpacity accessibilityRole="checkbox" accessibilityState={{ checked, disabled: disabled || reviewing }}
      accessibilityLabel={[item.title,item.detail,item.price].join(', ')}
      disabled={disabled || reviewing} onPress={() => select(toggleChoice(selectedIds, item.id))}
      style={{ padding: 14, marginVertical: 4, borderWidth: checked ? 2 : 1, borderRadius: 10,
        borderColor: checked ? primary : colors.border ?? '#cbd5e1', opacity: disabled ? 0.6 : 1 }}>
      <SDKText style={{ fontSize: 17, color: ink, fontWeight: '600' }}>{checked ? '✓ ' : ''}{item.title}</SDKText>
      <SDKText style={{ color: ink }}>{item.detail}</SDKText>
      <SDKText style={{ color: primary, fontWeight: '600' }}>{item.price}</SDKText>
    </SDKTouchableOpacity>;
  };
  return <SDKView style={{ flex: 1, padding: 12 }}>
    {!reviewing && <>
      <SDKTextInput value={query} placeholder={searchLabel} accessibilityLabel={searchLabel}
        onChangeText={search} style={{ color: ink, borderWidth: 1, borderRadius: 8,
          borderColor: colors.border ?? '#cbd5e1', padding: 12, minHeight: 48 }} />
      <SDKView style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {['', ...categories].map(name => <SDKTouchableOpacity key={name} accessibilityRole="button"
          accessibilityLabel={name || all} accessibilityState={{ selected: category === name }}
          onPress={() => filter(name)} style={{ padding: 12, minHeight: 44 }}>
          <SDKText style={{ color: category === name ? primary : ink }}>{name || all}</SDKText>
        </SDKTouchableOpacity>)}
      </SDKView>
      <SDKText accessibilityLiveRegion="polite" style={{ color: ink }}>
        {visible.length ? resultCount(visible.length, ar) : node.emptyMessage ?? (ar ? 'لا توجد نتائج' : 'No matches')}
      </SDKText>
    </>}
    {!reviewing && selected.length > 0 && <SDKView style={{ flexDirection: 'row' }}>
      {selected.map(item => <SDKTouchableOpacity key={item.id} accessibilityRole="button"
        accessibilityLabel={(ar ? 'إزالة ' : 'Remove ') + item.title}
        onPress={() => select(toggleChoice(selectedIds, item.id))}
        style={{ padding: 10, flexShrink: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center' }}>
        <SDKText numberOfLines={1} style={{ color: primary, flexShrink: 1 }}>{item.title}</SDKText>
        <SDKText style={{ color: primary }}> ×</SDKText>
      </SDKTouchableOpacity>)}
    </SDKView>}
    <SDKFlatList<Choice> key={JSON.stringify([query, category, reviewing])}
      style={{ flex: 1 }} data={reviewing ? selected : visible} keyExtractor={item => item.id}
      initialNumToRender={8} maxToRenderPerBatch={8} windowSize={5} extraData={ids} renderItem={render} />
    <SDKTouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: selected.length !== 2 }}
      disabled={selected.length !== 2} onPress={() => compare(!reviewing)}
      style={{ backgroundColor: primary, padding: 14, marginTop: 8, borderRadius: 10, opacity: selected.length === 2 ? 1 : 0.6 }}>
      <SDKText style={{ color: '#fff', textAlign: 'center', fontWeight: '600' }}>
        {reviewing ? ar ? 'العودة' : 'Back to results' : (node.label ?? (ar ? 'مقارنة' : 'Compare')) + ' (' + selected.length + '/2)'}
      </SDKText>
    </SDKTouchableOpacity>
  </SDKView>;
}
