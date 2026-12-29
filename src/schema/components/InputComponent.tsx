import {useFormControl,useInputEdit} from '../form-scope';
/**
 * InputComponent - Text input field with placeholder, value binding, and onChange handler
 * @module schema/components/InputComponent
 */

import React, { useCallback, useState } from 'react';
import { SDKView, SDKText, SDKTextInput, SDKTouchableOpacity } from '../../adapters';
import { ValidationEngine } from '../ValidationEngine';
import type { SchemaComponentProps } from '../../types';

import { emitChange } from './field-change';
import { fieldModel,inputDecimal,inputSuggestions } from '../field-model';

const validationEngine = new ValidationEngine();

export const InputComponent: React.FC<SchemaComponentProps> = props => {
  const { context, node } = props;
  const { key, secure } = fieldModel(node);
  const identity = [context.tenantId, context.moduleId, context.screenId, context.user.id, key, secure];
  return React.createElement(FieldInput, { ...props, key: JSON.stringify(identity) });
};

const FieldInput: React.FC<SchemaComponentProps> = ({ node, context }) => {
  // Most props pre-resolved by SchemaInterpreter
  const formRef = useFormControl(node.id);
  const placeholder = node.placeholder ?? (node.props?.placeholder as string | undefined) ?? '';
  const baseLabel = node.label ?? (node.props?.label as string | undefined);
  const label=node.inputFormat==='currency' ? [baseLabel,node.currencyCode].filter(Boolean).join(' · ') : baseLabel;
  const { key, formatted, keyboard: keyboardType, secure: secureEntry } = fieldModel(node);
  const [local, setLocal] = useState<string>();
  const saved=key ? context.state[key] : local;
  const edit=useInputEdit(node,key,saved,context.locale);
  const currentValue = formatted ? edit.text : secureEntry ? local ?? '' : String((key ? context.state[key] : local)
    ?? node.value ?? '');
  const fieldId = node.id ?? key;

  const [validationErrors, setValidationErrors] = useState<string[]>([]);

  const fieldRules = fieldId ? context.validationRules?.[fieldId] : undefined;
  const contextErrors = fieldId ? context.validationErrors?.[fieldId] : undefined;
  const activeErrors = edit.error ? [edit.error] : contextErrors ?? validationErrors;
  const hasErrors = activeErrors.length > 0;

  const handleChange = useCallback((text: string) => {
    if (secureEntry) {
      setLocal(text);
      if (key) context.onSensitiveChange?.(key, text);
      return; // Never forward secrets to arbitrary actions or general state.
    }
    if(formatted && key){
      const value=edit.change(text);
      context.onStateChange(key,value);
      setValidationErrors([]);
      if(value!==null) emitChange(context,node.onChange,value);
      return;
    }
    if (key) context.onStateChange(key, text);
    else setLocal(text);
    emitChange(context, node.onChange, text);
  }, [node.onChange, key, secureEntry, context,formatted,edit]);

  const handleBlur = useCallback(() => {
    const invalid=formatted && edit.blur();
    if (!invalid && fieldRules && fieldRules.length > 0) {
      const result = validationEngine.validate(formatted ? inputDecimal(node,saved) : currentValue, fieldRules);
      setValidationErrors(result.errors);
    }

    if (node.onBlur) {
      context.onAction(node.onBlur);
    }
  }, [node, context, fieldRules, currentValue,formatted,edit,saved]);

  const handleFocus = useCallback(() => {
    if (node.onFocus) {
      context.onAction(node.onFocus);
    }
  }, [node.onFocus, context]);

  const { colors } = context.designTokens;
  const containerStyle = node.style ?? {};
  const inputStyle = {
    ...(formatted ? {writingDirection:'ltr' as const} : {}),
    fontSize: 14,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: hasErrors ? (colors.error ?? '#DC2626') : (colors.border ?? '#D1D5DB'),
    borderRadius: 6,
    color: colors.text ?? '#111827',
    backgroundColor: colors.surface ?? '#FFFFFF',
    ...(containerStyle as Record<string, unknown>),
  };

  const elements: React.ReactElement[] = [];

  // Label
  if (label) {
    elements.push(
      React.createElement(
        SDKText,
        {
          key: 'label',
          style: {
            fontSize: 14,
            fontWeight: '500' as const,
            color: colors.textSecondary ?? '#374151',
            marginBottom: 4,
          },
          accessibilityRole: 'text' as const,
        },
        label,
      ),
    );
  }

  // Input
  elements.push(
    React.createElement(SDKTextInput, {
      key: 'input', ref: formRef,
      style: node.multiline && !secureEntry ? [inputStyle, { minHeight: 108, textAlignVertical: 'top' }] : inputStyle,
      multiline: !!node.multiline && !secureEntry,
      maxLength: node.maxLength,
      value: currentValue,
      placeholder,
      placeholderTextColor: colors.textSecondary ?? '#9CA3AF',
      keyboardType: keyboardType as 'default' | 'numeric' | 'email-address' | 'phone-pad' | 'decimal-pad',
      secureTextEntry: secureEntry,
      editable: !node.disabled || node.disabled === 'false',
      onChangeText: handleChange,
      onBlur: handleBlur,
      onFocus: handleFocus,
      accessibilityLabel: label ?? placeholder,
    }),
  );

  if(node.suggestionsSource && !secureEntry && !formatted && !node.multiline && (!node.disabled || node.disabled==='false')){
    const source=context.data[node.suggestionsSource];
    const matches=inputSuggestions(source,currentValue,node.maxLength);
    if(currentValue.trim().length>=2 && !Array.isArray(source))
      elements.push(<SDKText key="manual" style={{color:colors.textSecondary}}>Suggestions unavailable. Continue typing.</SDKText>);
    for(const text of matches) elements.push(
      <SDKTouchableOpacity key={'suggest-'+text} accessibilityRole="button" accessibilityLabel={'Use '+text}
        onPress={()=>{setValidationErrors([]);handleChange(text)}}
        style={{minHeight:48,justifyContent:'center',paddingHorizontal:12,borderBottomWidth:1,borderColor:colors.border}}>
        <SDKText style={{color:colors.primary}}>{text}</SDKText>
      </SDKTouchableOpacity>);
  }

  // Validation error messages
  if (hasErrors) {
    for (let i = 0; i < activeErrors.length; i++) {
      elements.push(
        React.createElement(
          SDKText,
          {
            key: `error-${i}`,
            style: {
              fontSize: 12,
              color: colors.error ?? '#DC2626',
              marginTop: 4,
            },
            accessibilityRole: 'alert' as const,
          },
          activeErrors[i],
        ),
      );
    }
  }

  // Extract layout-level styles for the outer wrapper; remaining styles apply to the input itself
  const outerStyle: Record<string, unknown> = { flex: 1, marginBottom: 12 };
  if (node.style) {
    for (const key of ['margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight',
      'marginHorizontal', 'marginVertical', 'alignSelf', 'width', 'minWidth', 'maxWidth', 'flex'] as const) {
      if ((node.style as Record<string, unknown>)[key] != null) {
        outerStyle[key] = (node.style as Record<string, unknown>)[key];
      }
    }
    // Developer-set margin overrides the default marginBottom: 12
    if ((node.style as Record<string, unknown>).margin != null ||
        (node.style as Record<string, unknown>).marginBottom != null ||
        (node.style as Record<string, unknown>).marginVertical != null) {
      delete outerStyle.marginBottom;
    }
  }

  return React.createElement(SDKView, { style: outerStyle }, ...elements);
};

InputComponent.displayName = 'InputComponent';
