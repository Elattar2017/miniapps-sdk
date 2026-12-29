import React,{useEffect,useRef} from 'react';
import {AccessibilityInfo,Platform} from 'react-native';
import {SDKView,SDKText,SDKTextInput,SDKTouchableOpacity} from '../../adapters';
import type {SchemaComponentProps} from '../../types';
import {useFormControl,useQuantity} from '../form-scope';
import {emitChange} from './field-change';

export function QuantitySelector({node,context}:SchemaComponentProps){
  const ref=useFormControl(node.id);
  const q=useQuantity(node,context.state,context.data,!!node.disabled && node.disabled!=='false',(key,value)=>{
    context.onStateChange(key,value);
    if(value!==null) emitChange(context,node.onChange,value);
  },context.locale);
  const previous=useRef(q.hint);
  useEffect(()=>{
    if(Platform.OS==='ios' && previous.current!==q.hint)
      AccessibilityInfo.announceForAccessibility(q.label+', '+q.hint);
    previous.current=q.hint;
  },[q.hint,q.label]);
  const colors=context.designTokens.colors;
  const error=q.invalid?q.error:context.validationErrors?.[node.id ?? '']?.join(' ');
  const button=(direction:number,disabled:boolean,label:string)=>
    <SDKTouchableOpacity accessibilityRole="button" accessibilityLabel={label} disabled={disabled}
      accessibilityState={{disabled}} onPress={()=>q.move(direction)}
      style={{width:48,height:48,alignItems:'center',justifyContent:'center',opacity:disabled?0.4:1}}>
      <SDKText style={{fontSize:24,color:colors.primary ?? '#244AC8'}}>{direction<0?'−':'+'}</SDKText>
    </SDKTouchableOpacity>;
  return <SDKView style={{gap:6}}>
    <SDKText style={{color:colors.text,fontWeight:'600'}}>{q.label}</SDKText>
    <SDKView style={{flexDirection:'row',alignItems:'center',borderRadius:12,borderWidth:1,
      borderColor:error?colors.error ?? '#B91C1C':colors.border ?? '#CBD5E1',backgroundColor:colors.surface}}>
      {button(-1,q.minus,q.decrease)}
      <SDKTextInput ref={ref} value={q.text} editable={!q.locked} keyboardType="number-pad"
        accessibilityLabel={q.label} accessibilityHint={q.hint} onChangeText={q.type} onBlur={q.blur}
        style={{flex:1,minHeight:48,textAlign:'center',fontSize:18,color:colors.text}}/>
      {button(1,q.plus,q.increase)}
    </SDKView>
    <SDKText accessibilityLiveRegion="polite" style={{color:colors.textSecondary,fontSize:13}}>{q.hint}</SDKText>
    {!!error && <SDKText accessibilityRole="alert" style={{color:colors.error ?? '#B91C1C'}}>{error}</SDKText>}
  </SDKView>;
}
