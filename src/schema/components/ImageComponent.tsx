import React,{useContext,useRef,useState} from 'react';
import {Platform} from 'react-native';
import {SDKImage,SDKModal,SDKScrollView,SDKText,SDKTouchableOpacity,SDKView,getScreenDimensions,getSafeAreaInsets} from '../../adapters';
import type {SchemaComponentProps} from '../../types';
import {IconComponent} from './IconComponent';
import {avatarInitials,GalleryMode,useImageSource} from '../image-model';
import {imageRatio} from '../screen-contract';
import {focusControl} from './ActionPanel';

export function ImageComponent(props:SchemaComponentProps) {
  const {node,context}=props;
  function resolve(value:unknown):string {
    if(typeof value!=='string') return '';
    return value.startsWith('asset://') && context.resolveAssetUrl ?
      context.resolveAssetUrl(context.moduleId,value) ?? '' : value;
  }
  const src=resolve(node.source ?? node.props?.source);
  const backup=resolve(node.fallbackSource);
  return <ResolvedImage key={JSON.stringify([src,backup,node.avatar ? node.alt ?? node.props?.alt : null])} {...props} src={src} backup={backup}/>;
}

function ResolvedImage({node,context,src,backup}:SchemaComponentProps & {src:string;backup:string}) {
  const mode=useContext(GalleryMode);
  const {uri,fail}=useImageSource(src,backup);
  const [open,setOpen]=useState(false);
  const [zoom,setZoom]=useState(1);
  const [size,measure]=useState({width:0,height:0});
  const opener=useRef<React.ElementRef<typeof SDKTouchableOpacity>>(null);
  const closeRef=useRef<React.ElementRef<typeof SDKTouchableOpacity>>(null);
  const ar=context.locale?.startsWith('ar');
  const alt=String(node.alt ?? node.props?.alt ?? '');
  const unavailable=(ar?'الصورة غير متاحة':'Image unavailable')+(alt?' · '+alt:'');
  const preview=!!mode?.thumbnail;
  const canZoom=!!(node.zoomable || mode) && !!alt.trim() && !!uri;
  const resizeMode=(node.resizeMode ?? node.props?.resizeMode ?? 'cover') as 'contain'|'cover'|'stretch'|'center';
  const ratio=imageRatio(node.aspectRatio);
  const style:Record<string,unknown>={width:100,height:100,...node.style};
  for(const prop of ['width','height','borderRadius'] as const){
    const direct=node[prop] ?? node.props?.[prop];
    if(direct!==undefined) style[prop]=direct;
  }
  if(style.width==='full') style.width=getScreenDimensions().width;
  if(style.height==='full') style.height=getScreenDimensions().height;
  if(ratio && node.height==null && node.style?.height==null && node.props?.height==null) {
    delete style.height;
    style.aspectRatio=ratio;
  }
  if(mode) Object.assign(style,{width:preview?56:'100%',height:mode.height,borderRadius:preview?8:12,aspectRatio:undefined});
  const avatar=node.avatar===true && !mode;
  const diameter=node.avatarSize ?? 48;
  const name=alt.trim() || (ar?'مستخدم':'Profile');
  const initials=avatar && avatarInitials(name);
  if(avatar) Object.assign(style,{width:diameter,height:diameter,borderRadius:diameter/2,overflow:'hidden',flexShrink:0,aspectRatio:undefined});
  if(!avatar && !src && !backup && !mode && !node.zoomable && !alt) return null;

  const image=uri ? <SDKImage key={uri} source={{uri}} style={style} resizeMode={preview||avatar?'cover':resizeMode}
    resizeMethod="resize" accessible={avatar || undefined} accessibilityLabel={avatar?name:alt} accessibilityRole="image"
    onLoad={()=>{if(!preview && node.onLoad) context.onAction(node.onLoad);}}
    onError={()=>{
      fail();
      if(!preview && uri===src && node.onError) context.onAction(node.onError);
    }}/> :
    avatar ? <SDKView accessible accessibilityRole="image" accessibilityLabel={name}
      style={{...style,backgroundColor:'#DBEAFE',alignItems:'center',justifyContent:'center'}}>
      <SDKView accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {node.avatarFallback==='initials' && initials ?
          <SDKText style={{fontSize:Math.round(diameter*.36),fontWeight:'700',color:'#1E40AF'}}>{initials}</SDKText> :
          <IconComponent context={context} node={{type:'icon',name:'user',size:Math.round(diameter*.56),color:'#1E40AF'}}/>}
      </SDKView>
    </SDKView> :
    <SDKView accessibilityRole="image" accessible accessibilityLabel={unavailable}
      style={{...style,backgroundColor:'#E8EDF4',alignItems:'center',justifyContent:'center'}}>
      <SDKText style={{color:'#23364D',textAlign:'center'}} numberOfLines={3}>{preview?'—':unavailable}</SDKText>
    </SDKView>;
  if(mode?.thumbnail) return <SDKTouchableOpacity accessibilityRole="button" accessibilityState={{selected:mode.active}}
    accessibilityLabel={(ar?'صورة ':'Image ')+mode.position+', '+alt} onPress={mode.thumbnail}
    style={{padding:2,borderWidth:2,borderRadius:12,borderColor:mode.active?context.designTokens.colors.primary:'transparent'}}>
    {image}
  </SDKTouchableOpacity>;
  if(!canZoom && !node.onPress) return image;
  const restore=()=>focusControl(opener.current);
  function close(){
    setOpen(false);
    if(Platform.OS!=='ios') restore();
  }
  const insets=open ? getSafeAreaInsets() : null;
  function control(label:string,press:()=>void,disabled=false){
    return <SDKTouchableOpacity accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled}
      style={{minHeight:48,minWidth:48,justifyContent:'center',padding:8,opacity:disabled?0.45:1}} onPress={press}>
      <SDKText style={{color:'#fff'}}>{label}</SDKText>
    </SDKTouchableOpacity>;
  }
  return <>
    <SDKTouchableOpacity ref={opener} activeOpacity={0.75} accessibilityRole="button"
      accessibilityLabel={canZoom?(ar?'تكبير ':'View ')+alt:alt} onPress={()=>{
        if(canZoom){setZoom(1);setOpen(true);}
        else if(node.onPress) context.onAction(node.onPress);
      }}>{image}</SDKTouchableOpacity>
    {canZoom && <SDKModal transparent={false} visible={open && (mode?.active ?? true)}
      animationType="none" onShow={()=>focusControl(closeRef.current)} onRequestClose={close} onDismiss={restore}>
      {open && insets && <SDKView accessibilityViewIsModal style={{flex:1,backgroundColor:'#0E1726',paddingTop:insets.top,
        paddingBottom:insets.bottom,paddingLeft:insets.left+8,paddingRight:insets.right+8,direction:context.isRTL?'rtl':'ltr'}}>
        <SDKView style={{flexDirection:'row',alignItems:'center'}}>
          <SDKText style={{color:'#fff',flex:1}} numberOfLines={2}>{alt}</SDKText>
          <SDKTouchableOpacity accessibilityRole="button" ref={closeRef} onPress={close}
            style={{minHeight:48,justifyContent:'center',paddingHorizontal:12}}>
            <SDKText style={{color:'#fff',fontWeight:'600'}}>{ar?'إغلاق':'Close'}</SDKText>
          </SDKTouchableOpacity>
        </SDKView>
        <SDKView style={{flex:1}} onLayout={({nativeEvent:{layout}})=>measure({width:layout.width,height:layout.height})}>
          {size.width>0 && <SDKScrollView nestedScrollEnabled style={{flex:1}}>
            <SDKScrollView horizontal nestedScrollEnabled style={{height:size.height*zoom}}>
              <SDKImage source={{uri}} resizeMode="contain" accessibilityLabel={alt} accessibilityRole="image"
                style={{width:size.width*zoom,height:size.height*zoom}}/>
            </SDKScrollView>
          </SDKScrollView>}
        </SDKView>
        <SDKView style={{flexDirection:'row',justifyContent:'space-evenly',alignItems:'center'}}>
          {control(ar?'تصغير':'Zoom out',()=>setZoom(z=>Math.max(1,z-1)),zoom===1)}
          <SDKText accessibilityLiveRegion="polite" style={{color:'#fff'}}>{zoom}×</SDKText>
          {control(ar?'تكبير':'Zoom in',()=>setZoom(z=>Math.min(4,z+1)),zoom===4)}
        </SDKView>
      </SDKView>}
    </SDKModal>}
  </>;
}
