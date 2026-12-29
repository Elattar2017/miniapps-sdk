import React from 'react';
import {SDKView} from '../../adapters';
import type {SchemaComponentProps} from '../../types';
import {useFormScope,FormScope} from '../form-scope';
import {ButtonComponent} from './ButtonComponent';

export function FormComponent({node,context,children}:SchemaComponentProps) {
  const form = useFormScope(node.children,context.validationErrors);
  function submit() {
    if(context.submitBlocked) return;
    const fields=form.fields();
    if(fields.length) context.onAction({action:'validate',fields,onValid:node.onPress});
  }
  return <FormScope.Provider value={form.controls}>
    <SDKView style={{gap:node.gap ?? 12}}>
      {children}
      <ButtonComponent node={{type:'button', label:node.label,variant:'primary',fullWidth:true,
        disabled:context.submitBlocked?'true':undefined, onPress:{action:'validate'}}}
        context={{...context,onAction:submit}}/>
    </SDKView>
  </FormScope.Provider>;
}
