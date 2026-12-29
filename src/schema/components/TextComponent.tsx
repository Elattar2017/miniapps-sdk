/**
 * TextComponent - Renders text content (expressions pre-resolved by SchemaInterpreter)
 * @module schema/components/TextComponent
 */

import React from 'react';
import {textGroups,validTextBlocks} from '../screen-contract';
import { SDKText, SDKTouchableOpacity, SDKView } from '../../adapters';
import type { SchemaComponentProps } from '../../types';

export const TextComponent: React.FC<SchemaComponentProps> = ({ node, context }) => {
  // node.value is pre-resolved by SchemaInterpreter's resolveNodeExpressions
  const resolvedValue = node.value ?? (node.props?.value as string) ?? '';
  const displayValue = resolvedValue == null ? '' : String(resolvedValue);

  const style = node.style ?? {};
  const numberOfLines = node.numberOfLines ?? (node.props?.numberOfLines as number | undefined);

  if(node.blocks!=null){
    if(!validTextBlocks(node.blocks) || node.onPress || numberOfLines!=null)
      return <SDKText style={style}>{displayValue}</SDKText>;
    return <SDKView style={{gap:10}}>
      {textGroups(node.blocks).map((group,g)=><SDKView key={g} style={{gap:6}}>
        {group.items.map((block,i)=>{
          const prefix=block.kind==='bullet'?'• ':block.kind==='numbered'?(i+1)+'. ':'';
          const linked=block.spans.some(span=>span.link);
          const spans=block.spans.map((span,j)=>{
            const ref=span.link;
            const target=ref && context.resolveTextLink?.(ref);
            const content=<SDKText key={j} style={[style,
              span.bold?{fontWeight:'700'}:{},span.italic?{fontStyle:'italic'}:{},
              target?{textDecorationLine:'underline',color:context.designTokens.colors.primary ?? '#1D4ED8'}:{}]}>
              {(j===0?prefix:'')+span.text}
            </SDKText>;
            if(!target || !ref) return content;
            return <SDKTouchableOpacity key={j} accessible focusable accessibilityRole="link"
              accessibilityLabel={span.text} style={{maxWidth:'100%'}}
              onPress={()=>{
                if(context.resolveTextLink?.(ref)===target) context.onAction({action:'navigate',screen:target});
              }}>{content}</SDKTouchableOpacity>;
          });
          // Separate native touch targets prevent a parent Text from merging link focus.
          return linked?<SDKView key={i} style={{flexDirection:'row',flexWrap:'wrap',alignItems:'baseline'}}>{spans}</SDKView>
            :<SDKText key={i}>{spans}</SDKText>;
        })}
      </SDKView>)}
    </SDKView>;
  }

  // If the node has an onPress handler, wrap in a touchable
  if (node.onPress) {
    const handlePress = () => {
      if (node.onPress) {
        context.onAction(node.onPress);
      }
    };

    return React.createElement(
      SDKTouchableOpacity,
      {
        onPress: handlePress,
        activeOpacity: 0.7,
        accessibilityRole: 'link' as const,
      },
      React.createElement(
        SDKText,
        {
          style,
          numberOfLines,
          accessibilityRole: 'text' as const,
        },
        displayValue,
      ),
    );
  }

  return React.createElement(
    SDKText,
    {
      style,
      numberOfLines,
      accessibilityRole: 'text' as const,
    },
    displayValue,
  );
};

TextComponent.displayName = 'TextComponent';
