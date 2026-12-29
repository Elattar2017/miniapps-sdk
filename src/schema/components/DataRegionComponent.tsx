import React, {useEffect} from 'react';
import {SDKView,SDKText,SDKTouchableOpacity,SDKActivityIndicator} from '../../adapters';
import type {SchemaComponentProps} from '../../types';
import {regionView} from '../data-region';

export function DataRegionComponent({node,context,children}:SchemaComponentProps) {
  const key = node.dataSource?.replace(/^\$data\./,'') ?? '';
  const {registerRegion,sourceStatus,reloadSource} = context;
  useEffect(()=>registerRegion?.(key),[registerRegion,key]);
  const view = regionView(sourceStatus?.[key],node,context.locale);
  const colors = context.designTokens.colors;
  const list = node.children?.some(child=>child.type==='collection_view');
  return <SDKView style={{...(list?{flex:1}:{}),gap:node.gap ?? 8}}>
    <SDKView style={{flexDirection:'row',alignItems:'center',gap:8}}>
      {view.busy && <SDKActivityIndicator color={colors.primary}/>}
      <SDKText style={{flex:1,color:colors.text}} accessibilityLiveRegion="polite">{view.message}</SDKText>
      {!!view.action && <SDKTouchableOpacity accessibilityRole="button" accessibilityLabel={view.action}
        style={{minHeight:48,justifyContent:'center',paddingHorizontal:12}}
        onPress={()=>reloadSource?.(key)}>
        <SDKText style={{color:colors.primary,fontWeight:'600'}}>{view.action}</SDKText>
      </SDKTouchableOpacity>}
    </SDKView>
    {view.showContent && children}
  </SDKView>;
}
