import React from 'react';
import {SDKModal, getSafeAreaInsets, SDKFlatList, SDKScrollView, SDKText, SDKTextInput, SDKTouchableOpacity, SDKView} from '../../adapters';
import type {SchemaComponentProps} from '../../types';
import {BadgeComponent} from './BadgeComponent';
import {useCollection,rowAction,inboxDestination} from '../collection';
import type {Choice} from '../comparison';

export function CollectionView(props: SchemaComponentProps) {
  const {node,context:c} = props;
  return <CollectionSession key={JSON.stringify([c.tenantId,c.moduleId,c.screenId,c.user?.id,node.id,node.dataSource])} {...props}/>;
}

function CollectionSession({node,context}: SchemaComponentProps) {
  const data = context.data[node.dataSource?.replace(/^\$data\./,'') ?? ''];
  const m = useCollection(data,node,context.locale);
  const colors = context.designTokens.colors;
  const color = colors.text ?? '#172033', primary = colors.primary ?? '#244ac8';
  const borderColor = colors.border ?? '#8897ab';
  if (data == null) return null;
  if (!m.rows) return <SDKText accessibilityRole="alert" style={{color}}>{m.invalid}</SDKText>;
  const button = (label:string, press:()=>void, selected?:boolean) =>
    <SDKTouchableOpacity key={label} accessibilityRole="button" accessibilityState={{selected}}
      onPress={press} style={{minHeight:48,padding:12}}>
      <SDKText style={{color:selected?primary:color,fontWeight:selected?'700':'400'}}>{selected?'✓ ':''}{label}</SDKText>
    </SDKTouchableOpacity>;
  const source=node.dataSource?.replace(/^\$data\./,'')??'';
  const busy=context.submitBlocked||context.sourceStatus?.[source]==='Refreshing';
  const list = <SDKView style={{flex:1,padding:12}}>
    <SDKTextInput accessibilityLabel={m.hint} placeholder={m.hint} value={m.query} onChangeText={m.search}
      style={{minHeight:48,color,borderColor,borderWidth:1,borderRadius:10,padding:10}}/>
    <SDKView style={{flexDirection:'row'}}>
      {m.inbox && <SDKText accessibilityLiveRegion="polite" style={{color,alignSelf:'center',fontWeight:'700'}}>{m.unreadCount}</SDKText>}
      {!m.inbox && node.displayMode!=='history' && button(m.order,()=>m.sort(!m.sorted),m.sorted)}
      {button(m.clear,m.reset)}
    </SDKView>
    {!!m.groups.length && <SDKScrollView horizontal style={{flexGrow:0}}>
      {['',...m.groups].map(g=><React.Fragment key={g}>{button(g||m.all,()=>m.filter(g),g===m.category)}</React.Fragment>)}
    </SDKScrollView>}
    <SDKText accessibilityLiveRegion="polite" style={{color}}>{m.count}</SDKText>
    <SDKFlatList<Choice> key={JSON.stringify([m.columns,m.query,m.category,m.sorted])}
      data={m.visible} keyExtractor={r=>r.id} numColumns={m.columns} extraData={m.selected}
      initialNumToRender={8} windowSize={5} maxToRenderPerBatch={8} style={{flex:1}}
      renderItem={({item})=>{
        if(m.inbox){
          const target=inboxDestination(item.destination,context.resolveTextLink);
          const control=(label:string,press:()=>void)=>
            <SDKTouchableOpacity accessibilityRole="button" accessibilityLabel={label+' · '+item.title}
              disabled={busy} accessibilityState={{disabled:!!busy}} onPress={press}
              style={{minHeight:48,justifyContent:'center',paddingHorizontal:8,opacity:busy?0.5:1}}>
              <SDKText style={{color:primary,fontWeight:'600'}}>{label}</SDKText>
            </SDKTouchableOpacity>;
          return <SDKView style={{padding:14,gap:6,borderBottomWidth:1,borderColor}}>
            <SDKView style={{alignSelf:'flex-start'}}><BadgeComponent context={context}
              node={{type:'badge',value:item.category,color:item.read?'secondary':'primary'}}/></SDKView>
            <SDKText style={{color,fontSize:17,fontWeight:item.read?'500':'700'}}>{item.title}</SDKText>
            <SDKText style={{color,lineHeight:22}}>{item.detail}</SDKText>
            {item.destination!=null&&!target&&<SDKText style={{color}}>{m.unavailable}</SDKText>}
            <SDKView style={{flexDirection:'row',flexWrap:'wrap'}}>
              {!item.read&&node.onPress&&control(m.markRead,()=>context.onAction(rowAction(node.onPress!,item)))}
              {target?control(m.open,()=>{
                const screen=inboxDestination(item.destination,context.resolveTextLink);
                if(screen)context.onAction({action:'navigate',screen});
              }):item.destination!=null?control(m.refresh,()=>context.reloadSource?.(source)):null}
            </SDKView>
          </SDKView>;
        }
        if(node.displayMode==='history') return <SDKView style={{padding:14,gap:5,borderBottomWidth:1,borderColor}}>
          <SDKText style={{color,fontWeight:'700'}}>{item.title}</SDKText>
          <SDKText style={{color,fontWeight:'600'}}>{item.price}</SDKText>
          <SDKText style={{color}}>{item.detail}</SDKText>
        </SDKView>;
        const checked = m.selected===item.id;
        return <SDKTouchableOpacity accessibilityRole="button" accessibilityState={{selected:checked}}
          onPress={()=>{ m.select(item.id); if(!m.adaptive && node.onPress) context.onAction(rowAction(node.onPress,item)); }}
          style={{flex:1,margin:4,padding:12,borderWidth:checked?2:1,borderColor:checked?primary:borderColor,borderRadius:10}}>
          <SDKText style={{color,fontWeight:'600'}}>{checked?'✓ ':''}{item.title}</SDKText>
          {!m.adaptive && !!item.detail && <SDKText style={{color}}>{item.detail}</SDKText>}
          {!!item.price && <SDKText style={{color:primary}}>{item.price}</SDKText>}
        </SDKTouchableOpacity>;
      }}/>
  </SDKView>;
  if (!m.adaptive) return list;

  const item = m.detail;
  const backgroundColor = colors.background ?? '#FFFFFF';
  const safe = m.split ? {top:0,bottom:0,left:0,right:0} : getSafeAreaInsets();
  const detail = item && <SDKScrollView key={item.id} accessibilityViewIsModal={!m.split}
    style={{flex:1,backgroundColor}}
    contentContainerStyle={{paddingTop:safe.top+12,paddingBottom:safe.bottom+16,
      paddingLeft:safe.left+16,paddingRight:safe.right+16,gap:12}}>
    {button(m.backLabel,m.back)}
    {!!item.category && <SDKText style={{color:primary,fontWeight:'600'}}>{item.category}</SDKText>}
    <SDKText accessibilityRole="header" style={{color,fontWeight:'700',fontSize:24}}>{item.title}</SDKText>
    {!!item.detail && <SDKText style={{color,fontSize:16}}>{item.detail}</SDKText>}
    {!!item.price && <SDKText style={{color,fontSize:20,fontWeight:'600'}}>{item.price}</SDKText>}
    {node.onPress && <SDKTouchableOpacity accessibilityRole="button"
      style={{minHeight:48,justifyContent:'center',alignItems:'center',borderColor:primary,borderWidth:1,borderRadius:12}}
      onPress={()=>context.onAction(rowAction(node.onPress!,item))}>
      <SDKText style={{color:primary,fontWeight:'600'}}>{m.actionLabel}</SDKText>
    </SDKTouchableOpacity>}
  </SDKScrollView>;
  return <SDKView onLayout={event=>m.resize(event.nativeEvent.layout.width)}
    style={{flex:1,flexDirection:'row',direction:context.isRTL?'rtl':'ltr'}}>
    {list}
    {m.split ? <SDKView style={{flex:1,borderStartWidth:1,borderColor,justifyContent:'center'}}>
      {detail ?? <SDKText style={{color,textAlign:'center',padding:16}}>{m.prompt}</SDKText>}
    </SDKView> : detail && <SDKModal visible presentationStyle="fullScreen" onRequestClose={m.back}
      supportedOrientations={['portrait','portrait-upside-down','landscape']}>
      <SDKView style={{flex:1,direction:context.isRTL?'rtl':'ltr'}}>{detail}</SDKView>
    </SDKModal>}
  </SDKView>;
}
