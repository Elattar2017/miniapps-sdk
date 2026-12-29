import React,{useRef} from 'react';
import {I18nManager} from 'react-native';
import {SDKView} from './RenderAdapter';

export interface SliderAdapterProps {
  label:string; value:number; min:number; max:number; step:number;
  color:string; disabled:boolean; onChange:(value:number)=>void; onCommit:()=>void;
}

// Core responder and accessibility support. No native slider package is needed.
export function SDKSlider({label,value,min,max,step,color,disabled,onChange,onCommit}:SliderAdapterProps){
  const width=useRef(0);
  const percent=max===min?0:100*(value-min)/(max-min);
  function move(x:number){
    if(disabled || width.current<=24) return;
    const fraction=Math.max(0,Math.min(1,(x-12)/(width.current-24)));
    onChange(min+(max-min)*(I18nManager.isRTL?1-fraction:fraction));
  }
  return <SDKView accessible accessibilityRole="adjustable" accessibilityLabel={label}
    accessibilityValue={{min,max,now:value}} accessibilityState={{disabled}}
    accessibilityActions={[{name:'increment'},{name:'decrement'}]}
    onAccessibilityAction={event=>{
      const action=event.nativeEvent.actionName;
      if(disabled || (action!=='increment' && action!=='decrement')) return;
      onChange(value+(action==='increment'?step:-step));
      onCommit();
    }}
    onLayout={event=>{width.current=event.nativeEvent.layout.width;}}
    onStartShouldSetResponder={()=>!disabled}
    onResponderGrant={event=>move(event.nativeEvent.locationX)}
    onResponderMove={event=>move(event.nativeEvent.locationX)}
    onResponderRelease={onCommit} onResponderTerminate={onCommit}
    style={{height:48,justifyContent:'center',paddingHorizontal:12,opacity:disabled?0.5:1}}>
    <SDKView pointerEvents="none" style={{height:6,borderRadius:3,backgroundColor:'#CBD5E1'}}>
      <SDKView style={{height:6,width:percent+'%' as `${number}%`,backgroundColor:color,borderRadius:3}}/>
      <SDKView style={{position:'absolute',start:percent+'%' as `${number}%`,marginStart:-12,top:-9,
        width:24,height:24,borderRadius:12,backgroundColor:color,borderWidth:2,borderColor:'#FFFFFF'}}/>
    </SDKView>
  </SDKView>;
}
