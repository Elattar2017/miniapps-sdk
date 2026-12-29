import React from 'react';
import {SDKScrollView, getDefaultSafeAreaInsets} from '../../adapters';
import type {SchemaComponentProps} from '../../types';

export function ActionBarComponent({node,context,children}:SchemaComponentProps) {
  const top = node.placement === 'top';
  const padding = node.barPadding ?? 12;
  const insets = getDefaultSafeAreaInsets();
  const colors = context.designTokens.colors;
  // Bound tall content independently so large text cannot push the body off screen.
  return <SDKScrollView keyboardShouldPersistTaps="handled" style={{
    flexGrow:0, flexShrink:1, maxHeight:'35%',
    backgroundColor:colors.surface ?? colors.background ?? '#fff',
    borderColor:colors.border ?? '#cbd5e1',borderTopWidth:top?0:1,borderBottomWidth:top?1:0,
    ...(node.style?.backgroundColor ? {backgroundColor:String(node.style.backgroundColor)} : {}),
  }} contentContainerStyle={{
    gap:node.gap ?? 8, paddingLeft:padding+insets.left, paddingRight:padding+insets.right,
    paddingTop:padding+(top && !context.headerVisible ? insets.top : 0),
    paddingBottom:padding+(top ? 0 : insets.bottom),
  }}>{children}</SDKScrollView>;
}
