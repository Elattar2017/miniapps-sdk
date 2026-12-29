import React from 'react';
import {SDKView,SDKText,SDKTouchableOpacity} from '../../adapters';
import {i18n} from '../../i18n';
import type {SchemaComponentProps} from '../../types';
import {useAttachment} from '../attachment';
import {useFormControl} from '../form-scope';
import {emitChange} from './field-change';

export function FileUploadComponent({node,context}:SchemaComponentProps){
  const ref=useFormControl(node.id);
  const label=node.label ?? i18n.t('fileUpload.label');
  const disabled=!!node.disabled && node.disabled!=='false';
  const upload=useAttachment(node,context,disabled,(event,value)=>emitChange(context,node[event],value));
  const {primary,text}=context.designTokens.colors;
  const error=context.validationErrors?.[node.id ?? '']?.join(' ');
  const button=(title:string,press:()=>void,blocked:boolean,first:boolean)=>
    <SDKTouchableOpacity ref={first?ref:undefined} accessibilityRole="button" accessibilityLabel={title}
      accessibilityState={{disabled:blocked}} disabled={blocked} onPress={press}
      style={{minHeight:48,justifyContent:'center',alignItems:'center',borderWidth:1,borderStyle:'dashed',
        borderColor:primary,borderRadius:10,opacity:blocked?0.5:1}}>
      <SDKText style={{color:primary,fontWeight:'600'}}>{title}</SDKText>
    </SDKTouchableOpacity>;
  return <SDKView style={{...node.style,gap:6}} accessibilityLabel={'File upload: '+label}>
    <SDKText style={{color:text}}>{upload.hint}</SDKText>
    {!!upload.status && <SDKText accessibilityLiveRegion="polite" style={{color:text}}>{upload.status}</SDKText>}
    {!upload.busy && !upload.done && button(upload.retry?'Retry':label,upload.start,disabled||!upload.available,true)}
    {(upload.busy||upload.done||upload.retry) && button(upload.busy?'Cancel':'Remove',upload.clear,
      disabled&&!upload.busy,upload.busy||upload.done)}
    {!!error && <SDKText accessibilityRole="alert">{error}</SDKText>}
  </SDKView>;
}
