import React from 'react';
import { SDKText, SDKTextInput, SDKTouchableOpacity, SDKView } from '../../adapters';
import type { SchemaComponentProps } from '../../types';
import { useFormControl } from '../form-scope';
import { useLocationPicker } from '../location-picker';
import { emitChange } from './field-change';

export function LocationPicker({ node, context }: SchemaComponentProps) {
  const ref = useFormControl(node.id);
  const m = useLocationPicker(node, context, !!node.disabled && node.disabled !== 'false', (event, value) =>
    emitChange(context, node[event], value)
  );
  const { primary, text, border } = context.designTokens.colors;
  const frame = {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: border ?? '#CBD5E1',
    padding: 12,
  };
  const button = (title: string, press: () => void, detail?: string, selected?: boolean) => (
    <SDKTouchableOpacity
      key={title + detail}
      disabled={m.locked}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled: m.locked }}
      accessibilityLabel={detail ? title + ', ' + detail : title}
      onPress={press}
      style={{ ...frame, justifyContent: 'center', borderColor: selected ? primary : frame.borderColor }}
    >
      <SDKText style={{ color: primary, fontWeight: '600' }}>
        {selected ? '✓ ' : ''}
        {title}
      </SDKText>
      {!!detail && <SDKText style={{ color: text }}>{detail}</SDKText>}
    </SDKTouchableOpacity>
  );
  const error = context.validationErrors?.[node.id ?? '']?.join(' ');
  return (
    <SDKView style={{ ...node.style, gap: 8, opacity: m.locked ? 0.55 : 1 }}>
      <SDKText style={{ fontSize: 17, fontWeight: '600', color: text }}>
        {node.label ?? 'Choose a location'}
      </SDKText>
      {!!m.selected && (
        <SDKText accessibilityLiveRegion="polite" style={{ color: text }}>
          Selected · {m.selected}
        </SDKText>
      )}
      {!m.busy && !m.draft && (
        <>
          {!!context.mapProvider && button('Open map', () => m.request('map'))}
          {m.current && button('Use current location', () => m.request('current'))}
          {m.manual && button('Enter coordinates', m.enter)}
        </>
      )}
      {m.busy && <SDKText accessibilityLiveRegion="polite">Locating…</SDKText>}
      {m.draft && (
        <>
          {['Latitude', 'Longitude'].map((label, i) => (
            <SDKTextInput
              key={label}
              accessibilityLabel={label}
              placeholder={label}
              style={{ ...frame, color: text }}
              value={m.draft?.[i]}
              editable={!m.locked}
              onChangeText={(v: string) => m.edit(i, v)}
            />
          ))}
          {button('Confirm location', m.confirm)}
        </>
      )}
      {(m.busy || m.draft) && button('Cancel', m.cancel)}
      {!!m.message && (
        <SDKText accessibilityRole="alert" style={{ color: text }}>
          {m.message}
        </SDKText>
      )}
      <SDKTextInput
        ref={ref}
        accessibilityLabel="Search branches or addresses"
        placeholder="Search branches or addresses"
        style={{ ...frame, color: text }}
        editable={!m.locked}
        value={m.query}
        onChangeText={m.search}
      />
      {m.rows.map((p) => (
        <React.Fragment key={p.id}>
          {button(p.name, () => m.choose(p.id), p.address, p.id === m.value)}
        </React.Fragment>
      ))}
      {!m.rows.length && <SDKText style={{ color: text }}>No matching branches</SDKText>}
      {m.more && button('Show more', m.expand)}
      {!!m.selected && button('Clear selection', () => m.choose(''))}
      {!!error && <SDKText accessibilityRole="alert">{error}</SDKText>}
    </SDKView>
  );
}
