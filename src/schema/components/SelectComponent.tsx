import {useFormControl} from '../form-scope';
/**
 * SelectComponent - Dropdown select input with options list
 * @module schema/components/SelectComponent
 *
 * Uses inline dropdown (normal flow) to avoid React Native clipping
 * issues with overflow/zIndex inside borderRadius containers.
 */

import { emitChange } from './field-change';
import { fieldModel, multipleChoices } from '../field-model';
import React, { useCallback, useState } from 'react';
import { SDKView, SDKTextInput, SDKText, SDKTouchableOpacity, SDKScrollView } from '../../adapters';
import { i18n } from '../../i18n';
import type { SchemaComponentProps } from '../../types';

export const SelectComponent: React.FC<SchemaComponentProps> = props =>
  props.node.multiple ? <MultipleSelect {...props}/> : <SingleSelect {...props}/>;

function MultipleSelect({node,context}:SchemaComponentProps) {
  const formRef = useFormControl(node.id);
  const [query,search]=useState('');
  const key=fieldModel(node).key ?? '';
  const ar=context.locale?.startsWith('ar');
  const {text:color}=context.designTokens.colors;
  const disabled=!!node.disabled && node.disabled!=='false';
  const raw=node.optionsSource ? context.data[node.optionsSource.replace(/^\$data\./,'')] : node.options;
  const m=multipleChoices(raw,context.state[key],query,node.selectionLimit);
  const errors=context.validationErrors?.[node.id ?? ''] ?? context.validationErrors?.[key];
  function change(next:string[]) {
    if (!disabled && key) {
      context.onStateChange(key,next);
      emitChange(context,node.onChange,next);
    }
  }
  if (raw==null) return null;
  if (!m) return <SDKText accessibilityRole="alert">{ar?'تحقق من الخيارات':'Check option labels and IDs'}</SDKText>;
  return <SDKView>
    <SDKText style={{color}}>{node.label}</SDKText>
    <SDKTextInput ref={formRef} style={{color,minHeight:48}} accessibilityLabel={node.label} editable={!disabled}
      placeholder={node.placeholder || (ar?'بحث':'Search')} value={query} onChangeText={search}/>
    {m.selected.length>0 && <SDKTouchableOpacity disabled={disabled} accessibilityRole="button"
      style={{minHeight:48,justifyContent:'center'}} onPress={()=>change([])}>
      <SDKText style={{color}}>{ar?'مسح':'Clear'} ({m.selected.length})</SDKText>
    </SDKTouchableOpacity>}
    <SDKScrollView nestedScrollEnabled style={{maxHeight:240}}>
      {m.matches.map(opt=>{
        const checked=m.selected.includes(opt.value), inactive=disabled||m.blocked(opt);
        return <SDKTouchableOpacity accessibilityRole="checkbox" accessibilityLabel={opt.label}
          accessibilityState={{checked,disabled:inactive}} disabled={inactive} key={opt.value}
          onPress={()=>{if(!inactive) change(m.toggle(opt.value));}}
          style={{minHeight:48,justifyContent:'center',opacity:inactive?0.5:1}}>
          <SDKText style={{color}}>{checked?'☑ ':'☐ '}{opt.label}</SDKText>
        </SDKTouchableOpacity>;
      })}
      {!m.matches.length && <SDKText style={{color}}>{ar?'لا توجد نتائج':'No matches'}</SDKText>}
    </SDKScrollView>
    {!!errors?.length && <SDKText accessibilityRole="alert">{errors.join(' ')}</SDKText>}
  </SDKView>;
}

const SingleSelect: React.FC<SchemaComponentProps> = ({ node, context }) => {
  const formRef = useFormControl(node.id);
  const [isOpen, setIsOpen] = useState(false);

  const options = node.options ?? [];
  const placeholder = node.placeholder ?? i18n.t('select.placeholder');
  const isDisabled = Boolean(node.disabled) && node.disabled !== 'false';
  const { key } = fieldModel(node);
  const currentValue = context.state[key ?? ''] as string | undefined;

  const selectedOption = options.find((opt) => opt.value === currentValue);
  const displayText = selectedOption ? selectedOption.label : placeholder;

  const borderColor = context.designTokens.colors.border ?? '#E5E7EB';
  const textColor = context.designTokens.colors.text ?? '#111827';
  const textSecondaryColor = context.designTokens.colors.textSecondary ?? '#6B7280';
  const primaryColor = context.designTokens.colors.primary;
  const surfaceColor = context.designTokens.colors.surface ?? '#F9FAFB';

  const handleToggle = useCallback(() => {
    if (!isDisabled) {
      setIsOpen((prev) => !prev);
    }
  }, [isDisabled]);

  const handleSelect = useCallback(
    (value: string) => {
      if (key) context.onStateChange(key, value);
      emitChange(context, node.onChange, value);
      setIsOpen(false);
    },
    [key, node.onChange, context],
  );

  const triggerStyle: Record<string, unknown> = {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: isOpen ? primaryColor : borderColor,
    borderRadius: context.designTokens.borderRadius.default,
    backgroundColor: '#FFFFFF',
    opacity: isDisabled ? 0.5 : 1,
    ...(node.style ?? {}),
  };

  const trigger = React.createElement(
    SDKTouchableOpacity,
    {
      ref: formRef, onPress: handleToggle,
      disabled: isDisabled,
      activeOpacity: 0.7,
      style: triggerStyle,
      accessibilityRole: 'button' as const,
      accessibilityLabel: node.label ? [node.label, displayText].join(', ') : displayText,
      accessibilityState: { expanded: isOpen, disabled: isDisabled },
    },
    React.createElement(
      SDKText,
      {
        style: {
          fontSize: 14,
          color: selectedOption ? textColor : textSecondaryColor,
          flex: 1,
        },
      },
      displayText,
    ),
    React.createElement(
      SDKText,
      {
        style: {
          fontSize: 12,
          color: textSecondaryColor,
          marginLeft: 8,
        },
      },
      isOpen ? '\u25B2' : '\u25BC',
    ),
  );

  const children: React.ReactElement[] = [trigger];

  if (isOpen) {
    const optionElements = options.map((option, index) => {
      const isSelected = option.value === currentValue;
      const isOptionDisabled = option.disabled === true;

      return React.createElement(
        SDKTouchableOpacity,
        {
          key: `option-${index}`,
          onPress: () => {
            if (!isOptionDisabled) {
              handleSelect(option.value);
            }
          },
          disabled: isOptionDisabled,
          activeOpacity: 0.7,
          style: {
            paddingVertical: 10,
            paddingHorizontal: 16,
            backgroundColor: isSelected ? surfaceColor : '#FFFFFF',
            opacity: isOptionDisabled ? 0.5 : 1,
          },
          accessibilityRole: 'radio' as const,
          accessibilityState: { selected: isSelected, checked: isSelected, disabled: isOptionDisabled },
          accessibilityLabel: option.label,
        },
        React.createElement(
          SDKText,
          {
            style: {
              fontSize: 14,
              color: isSelected ? primaryColor : textColor,
              fontWeight: isSelected ? '600' : '400',
            },
          },
          option.label,
        ),
      );
    });

    // Inline dropdown (normal flow) — avoids RN clipping inside borderRadius parents
    const dropdown = React.createElement(
      SDKScrollView,
      {
        key: 'dropdown',
        style: {
          borderWidth: 1,
          borderColor,
          borderRadius: context.designTokens.borderRadius.default,
          marginTop: 4,
          maxHeight: 200,
          backgroundColor: '#FFFFFF',
        },
        accessibilityRole: 'list' as const,
      },
      ...optionElements,
    );

    children.push(dropdown);
  }

  return React.createElement(
    SDKView,
    {
      style: { flex: 1, minWidth: 100 },
    },
    node.label ? React.createElement(SDKText, { style: { color: textColor, marginBottom: 6 } }, node.label) : null,
    ...children,
    ...(context.validationErrors?.[node.id ?? key ?? ''] ?? []).map((error, i) =>
      React.createElement(SDKText, { key: i, accessibilityRole: 'alert', style: { color: '#B91C1C' } }, error)),
  );
};

SelectComponent.displayName = 'SelectComponent';
