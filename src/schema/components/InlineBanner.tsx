import React,{useEffect} from 'react';
import {SDKView,SDKText,SDKTouchableOpacity} from '../../adapters';
import type {SchemaComponentProps} from '../../types';
import {tones,useBanner} from '../feedback';

export function InlineBanner({node,context}:SchemaComponentProps) {
  const source=node.dataSource?.replace(/^\$data\./,'') ?? '';
  const {registerRegion,reloadSource,sourceStatus,isRTL}=context;
  useEffect(()=>source ? registerRegion?.(source) : undefined,[source,registerRegion]);
  const {visible,busy}=useBanner(source,sourceStatus?.[source]);
  if(!visible) return null;
  const tone=node.tone ?? (source?'error':'info');
  const {text,background,symbol}=tones[tone] ?? tones.info;
  return <SDKView style={{backgroundColor:background,borderRadius:14,padding:12,gap:10,
    flexDirection:'row',direction:isRTL?'rtl':'ltr',alignItems:'center',flexWrap:'wrap'}}>
    <SDKText accessible={false} style={{color:text,fontSize:20}}>{symbol}</SDKText>
    <SDKText accessibilityRole={tone==='error'?'alert':'text'} accessibilityLiveRegion="polite"
      style={{flex:1,minWidth:110,color:text,fontSize:15}}>{String(node.value ?? '')}</SDKText>
    {!!source && <SDKTouchableOpacity accessibilityRole="button" disabled={busy} accessibilityState={{disabled:busy,busy}}
      style={{minHeight:48,minWidth:48,justifyContent:'center'}} onPress={()=>{if(!busy) reloadSource?.(source);}}>
      <SDKText style={{color:text,fontWeight:'700'}}>{busy?(isRTL?'جارٍ المحاولة…':'Retrying…'):node.retryLabel || (isRTL?'إعادة المحاولة':'Retry')}</SDKText>
    </SDKTouchableOpacity>}
  </SDKView>;
}
