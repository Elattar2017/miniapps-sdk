import React from 'react';
import {SDKView} from '../../adapters';
import type {SchemaComponentProps} from '../../types';
import {layerAlignment, validGradient} from '../screen-contract';

// Use the same optional SVG dependency as the SDK icon provider.
function Gradient({from,to}:{from:string;to:string}) {
  const id='gradient'+React.useId().replace(/[^a-zA-Z0-9]/g,'');
  let svg;
  try {
    svg=require('react-native-svg');
  } catch {
    return <SDKView style={{flex:1,backgroundColor:to}}/>;
  }
  const {Svg,Defs,LinearGradient,Stop,Rect}=svg;
  const opacity=(color:string)=>color.length===9 ? parseInt(color.slice(7),16)/255 : 1;
  return <Svg width="100%" height="100%">
    <Defs>
      <LinearGradient id={id} x1="0%" y1="0%" x2="0%" y2="100%">
        <Stop offset="0%" stopColor={from.slice(0,7)} stopOpacity={opacity(from)}/>
        <Stop offset="100%" stopColor={to.slice(0,7)} stopOpacity={opacity(to)}/>
      </LinearGradient>
    </Defs>
    <Rect width="100%" height="100%" fill={'url(#'+id+')'}/>
  </Svg>;
}

export function StackComponent({node,context,children}:SchemaComponentProps) {
  return <SDKView style={{position:'relative',width:'100%',overflow:'hidden',
    height:node.stackHeight ?? 240, borderRadius:node.stackRadius ?? 0,
    backgroundColor:String(node.style?.backgroundColor ?? context.designTokens.colors.surface ?? 'transparent'),
    direction:context.isRTL?'rtl':'ltr'}}>
    {children}
  </SDKView>;
}

export function StackLayerComponent({node,children}:SchemaComponentProps) {
  const inset=node.inset ?? 0;
  const decorative=node.decorative===true;
  return <SDKView pointerEvents={decorative?'none':'box-none'} accessibilityElementsHidden={decorative}
    importantForAccessibility={decorative?'no-hide-descendants':'auto'}
    style={{position:'absolute',top:inset,bottom:inset,left:inset,right:inset,
      backgroundColor:String(node.style?.backgroundColor ?? 'transparent'),...layerAlignment(node.anchor)}}>
    {validGradient(node.gradientFrom,node.gradientTo) &&
      <SDKView pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
        style={{position:'absolute',top:0,bottom:0,left:0,right:0}}>
        <Gradient from={node.gradientFrom!} to={node.gradientTo!}/>
      </SDKView>}
    <SDKView pointerEvents="box-none" style={node.anchor==='fill'?{flex:1}:{maxWidth:'100%'}}>
      {children}
    </SDKView>
  </SDKView>;
}
