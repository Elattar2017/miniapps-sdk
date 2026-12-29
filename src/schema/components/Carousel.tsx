import React from 'react';
import {I18nManager} from 'react-native';
import {SDKFlatList,SDKView,SDKScrollView,SDKText,SDKTouchableOpacity} from '../../adapters';
import type {SchemaComponentProps} from '../../types';
import {fieldModel} from '../field-model';
import {pageAt,usePager} from '../pager';
import {GalleryMode,nearby} from '../image-model';
import {emitChange} from './field-change';

export function Carousel({node,context,children,renderPage}:SchemaComponentProps) {
  const source=node.dataSource?.replace(/^\$data\./,'');
  const data=source ? context.data[source] : React.Children.toArray(children);
  const pages:unknown[]=Array.isArray(data)?data:[];
  const count=pages.length;
  const key=fieldModel(node).key;
  const {index,move}=usePager(count,key?context.state[key]:undefined,node.initialPage,
    next=>{if(key) context.onStateChange(key,next);},
    next=>emitChange(context,node.onChange,next));
  const [width,setWidth]=React.useState(0);
  const list=React.useRef<InstanceType<typeof SDKFlatList<unknown>>>(null);
  const dragging=React.useRef(false);
  const rtl=!!context.isRTL;
  const deviceRTL=!!I18nManager?.isRTL;
  const ar=context.locale?.startsWith('ar');
  const color=context.designTokens.colors.text ?? '#172033';
  const primary=context.designTokens.colors.primary ?? '#2456B0';
  const height=node.pageHeight ?? 220;
  const align=React.useCallback(()=>{
    if(width && count>1) list.current?.scrollToOffset({offset:index*width,animated:false});
  },[width,index,count]);
  React.useLayoutEffect(()=>{dragging.current=false;align();},[align,rtl]);

  if(!count) return source && data==null ? null :
    <SDKText style={{color}}>{node.emptyMessage || (ar?'لا توجد صفحات':'No pages')}</SDKText>;
  function content(item:unknown,i:number,thumbnail=false){
    if(node.gallery && Math.abs(index-i)>1) return null;
    const child=renderPage?renderPage(item,i):item as React.ReactNode;
    if(!node.gallery) return child;
    return <GalleryMode.Provider key={i} value={{active:index===i,position:i+1,height:thumbnail?48:height,
      thumbnail:thumbnail?()=>move(i):undefined}}>{child}</GalleryMode.Provider>;
  }
  const page=(item:unknown,i:number)=><SDKScrollView
    accessibilityElementsHidden={i!==index} importantForAccessibility={i===index?'auto':'no-hide-descendants'}
    nestedScrollEnabled keyboardShouldPersistTaps="handled"
    style={{width:width || '100%',height,flexGrow:0,direction:rtl?'rtl':'ltr'}}>
    {content(item,i)}
  </SDKScrollView>;
  function control(label:string,step:number){
    const disabled=index+step<0 || index+step>=count;
    return <SDKTouchableOpacity accessibilityRole="button" disabled={disabled} accessibilityState={{disabled}}
      onPress={()=>move(index+step)}
      style={{minHeight:48,minWidth:48,flexShrink:1,justifyContent:'center',opacity:disabled?0.45:1}}>
      <SDKText style={{color:primary,fontWeight:'600'}}>{label}</SDKText>
    </SDKTouchableOpacity>;
  }
  return <SDKView style={{direction:rtl?'rtl':'ltr'}}>
    <SDKText accessibilityRole="header" style={{color,fontSize:17,fontWeight:'600',marginBottom:10}}>{node.label}</SDKText>
    <SDKView style={{height,overflow:'hidden'}} onLayout={e=>setWidth(e.nativeEvent.layout.width)}>
      {count===1 ? page(pages[0],0) : width>0 && <SDKFlatList<unknown> ref={list}
        horizontal pagingEnabled showsHorizontalScrollIndicator={false} data={pages}
        inverted={deviceRTL!==rtl} style={{direction:deviceRTL?'rtl':'ltr'}}
        initialScrollIndex={index} initialNumToRender={3} windowSize={5}
        getItemLayout={(_,i)=>({length:width,offset:width*i,index:i})}
        keyExtractor={(_,i)=>String(i)} renderItem={({item,index:i})=>page(item,i)}
        onContentSizeChange={align}
        onScrollBeginDrag={()=>{dragging.current=true;}}
        onScrollEndDrag={e=>{
          const x=e.nativeEvent.contentOffset.x;
          if(dragging.current && Math.abs(x/width-Math.round(x/width))<0.001 && !e.nativeEvent.velocity?.x){
            dragging.current=false;
            move(pageAt(x,width,count,deviceRTL));
          }
        }}
        onMomentumScrollEnd={e=>{
          if(!dragging.current) return;
          dragging.current=false;
          move(pageAt(e.nativeEvent.contentOffset.x,width,count,deviceRTL));
        }}/>}
    </SDKView>
    {node.gallery && count>1 && <SDKView style={{flexDirection:'row',justifyContent:'center',gap:6,marginTop:8}}>
      {nearby(index,count).map(i=>content(pages[i],i,true))}
    </SDKView>}
    {count>1 && <SDKView style={{flexDirection:'row',gap:8,alignItems:'center',justifyContent:'space-between'}}>
      {control(node.prevLabel || (ar?'السابق':'Previous'),-1)}
      <SDKText accessibilityLiveRegion="polite" style={{color}}>{ar?(index+1)+' من '+count:(index+1)+' of '+count}</SDKText>
      {control(node.nextLabel || (ar?'التالي':'Next'),1)}
    </SDKView>}
  </SDKView>;
}
