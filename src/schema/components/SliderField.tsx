import React from 'react';
import {SDKView,SDKText,SDKTextInput,SDKSlider} from '../../adapters';
import {useFormControl,useSlider} from '../form-scope';
import type {SchemaComponentProps} from '../../types';
import {emitChange} from './field-change';

export function SliderField({node,context}:SchemaComponentProps){
  const ref=useFormControl(node.id);
  const colors=context.designTokens.colors;
  const control=useSlider(node,context.state,!!node.disabled && node.disabled!=='false',(key,value,commit)=>{
    if(!commit) context.onStateChange(key,value);
    if(value!==null) emitChange(context,commit?node.onCommit:node.onChange,value);
  },context.locale);
  if(!control) return null;
  const error=control.invalid?control.error:context.validationErrors?.[node.id ?? '']?.join(' ');
  return <SDKView style={{gap:8}}>
    {control.rows.map((row,index)=><SDKView key={index}>
      <SDKView style={{flexDirection:'row',alignItems:'center',gap:12}}>
        <SDKText style={{flex:1,fontWeight:'600',color:colors.text}}>{row.name}</SDKText>
        <SDKTextInput ref={index===0?ref:undefined} accessibilityLabel={row.name} value={row.text}
          keyboardType={row.min<0?'default':'decimal-pad'} editable={!control.locked}
          onChangeText={row.type} onBlur={control.finish} onSubmitEditing={control.finish}
          style={{minHeight:44,width:'36%',textAlign:'center',borderRadius:10,borderWidth:1,
            borderColor:colors.border ?? '#CBD5E1',color:colors.text}}/>
      </SDKView>
      <SDKSlider label={row.name} value={row.value} min={row.min} max={row.max} step={row.step}
        color={colors.primary ?? '#244AC8'} disabled={control.locked || row.min===row.max}
        onChange={row.slide} onCommit={control.finish}/>
    </SDKView>)}
    {!!error && <SDKText accessibilityRole="alert" style={{color:colors.error ?? '#B91C1C'}}>{error}</SDKText>}
  </SDKView>;
}
