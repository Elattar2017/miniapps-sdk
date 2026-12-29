import {useFormControl} from '../form-scope';
import React from 'react';
import {SDKView, SDKText, SDKSwitch, SDKTouchableOpacity} from '../../adapters';
import type {SchemaComponentProps} from '../../types';
import {fieldModel,segmentList,ratingModel} from '../field-model';
import {emitChange} from './field-change';

export function ChoiceField({node,context}:SchemaComponentProps) {
  const formRef = useFormControl(node.id);
  const {key}=fieldModel(node);
  const value=context.state[key ?? ''];
  const disabled=!!node.disabled && node.disabled!=='false';
  const {text:color,primary}=context.designTokens.colors;
  const errors=context.validationErrors?.[node.id ?? ''] ?? context.validationErrors?.[key ?? ''];
  function change(next:boolean|string) {
    if (!key || disabled || (node.type!=='segmented_control' && next===value)) return;
    context.onStateChange(key,next);
    emitChange(context,node.onChange,next);
  }
  if(node.type==='radio_group' && node.rating){
    const model=ratingModel(node.options,value,context.locale);
    const focus=model.choices.find(o=>o.checked && !o.disabled) ?? model.choices.find(o=>!o.disabled);
    return <SDKView style={{gap:8}}>
      <SDKText style={{color,fontWeight:'600'}}>{node.label}</SDKText>
      <SDKView accessibilityRole="radiogroup" accessibilityLabel={node.label}
        style={{flexDirection:'row',flexWrap:'wrap',gap:4}}>
        {model.choices.map(option=>{
          const inactive=disabled || !!option.disabled;
          return <SDKTouchableOpacity key={option.value} ref={option===focus?formRef:undefined}
            accessibilityRole="radio" accessibilityLabel={node.label+', '+option.name}
            accessibilityState={{checked:option.checked,disabled:inactive}} disabled={inactive}
            onPress={()=>{if(!inactive && !option.checked) change(option.value);}}
            style={{minWidth:44,minHeight:48,flexGrow:1,alignItems:'center',justifyContent:'center',
              paddingVertical:4,borderRadius:12,borderWidth:2,opacity:inactive?0.5:1,
              borderColor:option.checked?'#1D4ED8':'#E2E8F0',backgroundColor:option.checked?'#DBEAFE':'#F8FAFC'}}>
            {!!node.showStars && <SDKText style={{fontSize:18,color:option.filled?'#92400E':'#475569'}}>
              {option.value==='0'?'–':option.filled?'★':'☆'}
            </SDKText>}
            <SDKText style={{color:'#172B45',fontWeight:option.checked?'700':'500'}}>{option.value}</SDKText>
          </SDKTouchableOpacity>;
        })}
      </SDKView>
      <SDKView style={{flexDirection:'row',alignItems:'center',gap:8}}>
        <SDKText style={{flex:1,color}}>{model.summary}</SDKText>
        {!!node.allowClear && <SDKTouchableOpacity accessibilityRole="button" accessibilityLabel={model.clear}
          disabled={disabled || !model.selected} accessibilityState={{disabled:disabled || !model.selected}}
          onPress={()=>{if(model.selected) change('');}} style={{minHeight:44,justifyContent:'center',opacity:disabled || !model.selected?0.5:1}}>
          <SDKText style={{color:primary ?? '#1D4ED8'}}>{model.clear}</SDKText>
        </SDKTouchableOpacity>}
      </SDKView>
      {!!errors?.length && <SDKText accessibilityRole="alert" style={{color:context.designTokens.colors.error ?? '#B91C1C'}}>{errors.join(' ')}</SDKText>}
    </SDKView>;
  }
  if(node.type==='segmented_control') return <Segments node={node} context={context} disabled={disabled}
    current={value} change={change} attach={formRef} errors={errors}/>;
  return <SDKView>
    {node.type==='switch' ? <SDKView style={{flexDirection:'row',alignItems:'center',minHeight:48}}>
      <SDKText style={{color,flex:1}}>{node.label}</SDKText>
      <SDKSwitch ref={formRef} accessibilityRole="switch" accessibilityLabel={node.label} disabled={disabled}
        value={value===true} accessibilityState={{checked:value===true,disabled}} onValueChange={change}/>
    </SDKView> : <>
      <SDKText style={{color,fontWeight:'600'}}>{node.label}</SDKText>
      {node.options?.map(option=>{
        const checked=value===option.value;
        const inactive=disabled||!!option.disabled;
        return <SDKTouchableOpacity ref={option===node.options?.find(o=>!o.disabled)?formRef:undefined} key={option.value} accessibilityRole="radio"
          accessibilityLabel={[node.label,option.label].join(', ')} disabled={inactive}
          accessibilityState={{checked,disabled:inactive}} onPress={()=>{if(!inactive) change(option.value)}}
          style={{minHeight:48,justifyContent:'center',opacity:inactive?0.5:1}}>
          <SDKText style={{color:checked?primary:color}}>{checked?'◉ ':'○ '}{option.label}</SDKText>
        </SDKTouchableOpacity>;
      })}
    </>}
    {!!errors?.length && <SDKText accessibilityRole="alert" style={{color}}>{errors.join(' ')}</SDKText>}
  </SDKView>;
}

function Segments({node,context,current,disabled,change,attach,errors}:SchemaComponentProps & {
  current:unknown;disabled:boolean;change:(value:string)=>void;
  attach:ReturnType<typeof useFormControl>;errors?:string[];
}) {
  const [width,setWidth]=React.useState(320);
  const [wrapped,setWrapped]=React.useState('');
  const options=node.options ?? [];
  const measurement=JSON.stringify([width,options.map(o=>o.label)]);
  const list=segmentList(options,width) || wrapped===measurement;
  const focus=options.find(o=>!o.disabled && o.value===current) ?? options.find(o=>!o.disabled);
  const selected=React.useRef(current);
  React.useLayoutEffect(()=>{selected.current=current;},[current]);
  const {text,primary}=context.designTokens.colors;
  return <SDKView style={{gap:8,direction:context.isRTL?'rtl':'ltr'}}>
    <SDKText style={{color:text,fontWeight:'600'}}>{node.label}</SDKText>
    <SDKView accessibilityRole="radiogroup" accessibilityLabel={node.label}
      onLayout={e=>setWidth(e.nativeEvent.layout.width)}
      style={{flexDirection:list?'column':'row',borderRadius:16,padding:4,gap:4,backgroundColor:'#E8EDF4'}}>
      {options.map(option=>{
        const checked=option.value===current;
        const inactive=disabled || !!option.disabled;
        return <SDKTouchableOpacity key={option.value} ref={option===focus?attach:undefined}
          accessibilityRole="radio" accessibilityLabel={node.label+', '+option.label}
          accessibilityState={{checked,disabled:inactive}} disabled={inactive}
          onPress={()=>{
            if(inactive || selected.current===option.value) return;
            selected.current=option.value;
            change(option.value);
          }}
          style={{...(list?{}:{flex:1}),minHeight:48,borderRadius:12,paddingHorizontal:8,paddingVertical:8,
            justifyContent:'center',alignItems:list?'flex-start':'center',opacity:inactive?0.55:1,
            backgroundColor:checked?'#FFFFFF':'transparent',borderWidth:2,borderColor:checked?(primary ?? '#2456B0'):'transparent'}}>
          <SDKText onTextLayout={e=>{if(!list && e.nativeEvent.lines.length>1) setWrapped(measurement);}}
            style={{color:'#172B45',fontSize:15,fontWeight:checked?'700':'500'}}>{checked?'✓ ':''}{option.label}</SDKText>
        </SDKTouchableOpacity>;
      })}
    </SDKView>
    {!!errors?.length && <SDKText accessibilityRole="alert" style={{color:text}}>{errors.join(' ')}</SDKText>}
  </SDKView>;
}
