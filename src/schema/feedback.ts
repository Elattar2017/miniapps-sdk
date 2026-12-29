import {useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react';

export const tones={
  info:{background:'#EAF2FF',text:'#153C77',symbol:'ⓘ'},
  success:{background:'#DFF7ED',text:'#11543E',symbol:'✓'},
  warning:{background:'#FFF3D7',text:'#73450B',symbol:'!'},
  error:{background:'#FFE9E9',text:'#902029',symbol:'!'},
} as const;

export function useBanner(source:string,status?:string) {
  const busy=status==='Loading'||status==='Refreshing';
  const failed=!!status && !busy && status!=='Ready' && status!=='Empty';
  const [retrying,setRetrying]=useState('');
  useEffect(()=>{
    if(!busy) setRetrying(failed ? source : '');
  },[busy,failed,source]);
  return {busy,visible:!source || failed || (busy && retrying===source)};
}

type Owner={active:boolean};
type Notice={owner:Owner;snapshot?:State;message:string;undo?:()=>void;expires:number};

// Every timer and press belongs to one message and one screen instance.
export function useSnackbar(owner:Owner,state:State) {
  const [notice,setNotice]=useState<Notice|null>(null);
  const current=useRef<Notice|null>(null);
  const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const active=useRef(owner);
  const clear=useCallback(()=>{
    if(timer.current!==undefined) clearTimeout(timer.current);
    current.current=null;
  },[]);
  useLayoutEffect(()=>{
    active.current=owner;
    setNotice(null);
    return clear;
  },[owner,clear]);
  const dismiss=useCallback(()=>{
    if(active.current===owner && owner.active) {clear();setNotice(null);}
  },[owner,clear]);
  const show=useCallback((message:string,duration=6000,undo?:()=>void,snapshot?:State)=>{
    if(!owner.active || active.current!==owner || !message.trim()) return;
    clear();
    const ms=Math.max(2000,Math.min(30000,duration));
    const next={owner,message,undo,snapshot,expires:Date.now()+ms};
    current.current=next;
    setNotice(next);
    timer.current=setTimeout(()=>{
      if(current.current!==next) return;
      current.current=null;
      setNotice(null);
    },ms);
  },[owner,clear]);
  useLayoutEffect(()=>{
    if(notice?.snapshot && notice.snapshot!==state && current.current===notice) {
      clear();
      setNotice(null);
    }
  },[notice,state,clear]);
  const finish=(restore=false)=>{
    if(!notice || current.current!==notice || !owner.active || active.current!==owner) return;
    clear();
    setNotice(null);
    if(restore && Date.now()<notice.expires) notice.undo?.();
  };
  return {notice:notice?.owner===owner?notice:null,show,finish,dismiss};
}

type State=Record<string,unknown>;
// Only reverse a direct primitive update. Never replay an arbitrary action or network request.
export function localUndo(key:string,before:State,after:State,read:()=>State,write:(next:State)=>void) {
  const scalar=(v:unknown)=>v==null || ['string','number','boolean'].includes(typeof v);
  if(!Object.prototype.hasOwnProperty.call(after,key) || !scalar(before[key]) || !scalar(after[key]) ||
     Object.is(before[key],after[key])) return;
  const existed=Object.prototype.hasOwnProperty.call(before,key);
  const previous=before[key];
  return ()=>{
    if(read()!==after) return;
    const restored={...after};
    if(existed) restored[key]=previous;
    else delete restored[key];
    write(restored);
  };
}
