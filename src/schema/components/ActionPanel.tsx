import React,{useRef,useState} from 'react';
import {AccessibilityInfo,Dimensions,findNodeHandle,Platform} from 'react-native';
import {SDKView,SDKText,SDKTouchableOpacity,SDKModal,SDKScrollView,getSafeAreaInsets} from '../../adapters';
import type {ActionConfig,SchemaComponentProps} from '../../types';
import {menuPlacement,type PanelAnchor} from '../screen-contract';

type Target = React.ElementRef<typeof SDKTouchableOpacity> | React.ElementRef<typeof SDKText>;

export function focusControl(target:Target|null) {
  if (!target) return;
  target.focus?.();
  const tag=findNodeHandle(target);
  if (tag!=null) AccessibilityInfo.setAccessibilityFocus(tag);
}

type Decision = ActionConfig | ActionConfig[];
interface FrameProps {
  title:string;
  ar:boolean;
  anchor?:PanelAnchor;
  backdrop?:boolean;
  surface?:string;
  text?:string;
  finish:(choice?:Decision)=>void;
  children:(choose:(choice:Decision)=>void)=>React.ReactNode;
}

// One instance per opening. Never present the next iOS modal before dismissal.
function PanelFrame({title,ar,anchor,backdrop=true,finish,children,surface='#fff',text='#172033'}:FrameProps) {
  const [visible,setVisible]=useState(true);
  const [size,setSize]=useState(()=>Dimensions.get('window'));
  const heading=useRef<React.ElementRef<typeof SDKText>>(null);
  const done=useRef(false);
  const pending=useRef<null|(()=>void)>(null);
  React.useEffect(()=>()=>{pending.current=null;},[]);
  function complete(){
    const next=pending.current;
    pending.current=null;
    next?.();
  }
  function close(choice?:Decision){
    if(done.current) return;
    done.current=true;
    pending.current=()=>finish(choice);
    setVisible(false);
    if(Platform.OS!=='ios') complete();
  }
  const inset=getSafeAreaInsets();
  const margin=Math.max(12,inset.top,inset.bottom,inset.left,inset.right);
  const placement=anchor ? menuPlacement(anchor,size.width,size.height,ar,margin) : null;
  return <SDKModal visible={visible} transparent animationType="none" onRequestClose={()=>close()}
    onShow={()=>focusControl(heading.current)} onDismiss={complete}>
    <SDKView accessibilityViewIsModal style={{flex:1,alignItems:'center',justifyContent:'center'}}
      onLayout={({nativeEvent:{layout}})=>setSize(old=>old.width===layout.width && old.height===layout.height
        ? old : {...old,width:layout.width,height:layout.height})}>
      <SDKTouchableOpacity accessible={false} activeOpacity={1} onPress={backdrop?()=>close():undefined}
        style={{position:'absolute',top:0,bottom:0,left:0,right:0,backgroundColor:'#0006'}}/>
      <SDKScrollView keyboardShouldPersistTaps="handled" style={{flexGrow:0,backgroundColor:surface,borderRadius:18,
        direction:ar?'rtl':'ltr',...(placement ? {position:'absolute' as const,...placement} :
          {width:Math.min(384,size.width-2*margin),maxHeight:size.height-2*margin})}}
        contentContainerStyle={{padding:16,gap:12}}>
        <SDKText ref={heading} accessible accessibilityRole="header"
          style={{fontSize:19,fontWeight:'700',color:text}}>{title}</SDKText>
        {children(close)}
        <SDKTouchableOpacity accessibilityRole="button" onPress={()=>close()}
          style={{minHeight:48,justifyContent:'center',alignItems:'center',borderRadius:12,borderWidth:1,borderColor:'#cbd5e1'}}>
          <SDKText style={{color:text}}>{ar?'إلغاء':'Cancel'}</SDKText>
        </SDKTouchableOpacity>
      </SDKScrollView>
    </SDKView>
  </SDKModal>;
}

export function ActionPanel({node,context,children}:SchemaComponentProps) {
  const opener=useRef<React.ElementRef<typeof SDKTouchableOpacity>>(null);
  const [open,setOpen]=useState<PanelAnchor | true | null>(null);
  const menu=node.presentation==='menu';
  const label=node.triggerLabel || node.title;
  if(!label?.trim() || !node.title?.trim()) return null;
  function show(){
    if (!menu || !opener.current?.measureInWindow) return setOpen(true);
    opener.current.measureInWindow((x,y,width,height)=>setOpen({x,y,width,height}));
  }
  function finish(choice?:Decision) {
    setOpen(null);
    focusControl(opener.current);
    const action=choice ?? node.onDismiss;
    if(action && !Array.isArray(action) && action.action==='confirm')
      context.rememberConfirmationFocus?.(()=>focusControl(opener.current));
    if(action) context.onAction(action as ActionConfig);
  }
  return <>
    <SDKTouchableOpacity ref={opener} accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={{expanded:!!open}} onPress={show}
      style={{alignSelf:'flex-start',paddingHorizontal:16,minHeight:48,justifyContent:'center',
        borderRadius:12,borderWidth:1,borderColor:context.designTokens.colors.primary}}>
      <SDKText style={{color:context.designTokens.colors.primary,fontWeight:'600'}}>{label}{menu?' ⋯':''}</SDKText>
    </SDKTouchableOpacity>
    {open && <PanelFrame title={node.title} ar={!!context.isRTL} anchor={open===true?undefined:open}
      surface={context.designTokens.colors.surface ?? context.designTokens.colors.background} text={context.designTokens.colors.text}
      backdrop={node.dismissable!==false} finish={finish}>
      {choose=>React.Children.map(children,child=>{
        if(!React.isValidElement<SchemaComponentProps>(child) || child.props.node?.type!=='button') return child;
        return React.cloneElement(child,{context:{...child.props.context,onAction:choose,rememberConfirmationFocus:undefined}});
      })}
    </PanelFrame>}
  </>;
}

export function ConfirmationDialog({action,ar,finish}:{action:ActionConfig;ar:boolean;finish:(actions?:Decision)=>void}) {
  return <PanelFrame title={action.message || (ar?'هل تريد المتابعة؟':'Continue?')} ar={ar}
    finish={choice=>finish(choice ? action.onSuccess : action.onCancel)}>
    {choose=><SDKTouchableOpacity accessibilityRole="button" onPress={()=>choose(action)}
      style={{minHeight:48,justifyContent:'center',alignItems:'center',borderRadius:12,backgroundColor:'#1746b1'}}>
      <SDKText style={{color:'#fff'}}>{ar?'تأكيد':'Confirm'}</SDKText>
    </SDKTouchableOpacity>}
  </PanelFrame>;
}
