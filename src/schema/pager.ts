import {useLayoutEffect,useRef} from 'react';

export function pageNumber(value:unknown,count:number) {
  const index=typeof value==='number' && Number.isFinite(value) ? Math.round(value) : 0;
  return Math.max(0,Math.min(index,count-1));
}

// Native scroll events report physical offsets even when the logical start is on the right.
export function pageAt(offset:number,width:number,count:number,fromRight:boolean) {
  const page=width>0 ? Math.round(offset/width) : 0;
  return pageNumber(fromRight ? count-1-page : page,count);
}

export function usePager(count:number,value:unknown,initial:number|undefined,
  write:(index:number)=>void,notify:(index:number)=>void) {
  const index=pageNumber(value ?? initial,count);
  const last=useRef(index);
  useLayoutEffect(()=>{
    last.current=index;
    if(count && value!==index) write(index);
  },[count,value,index,write]);
  function move(request:number){
    const next=pageNumber(request,count);
    if(!count || next===last.current) return;
    last.current=next;
    write(next);
    notify(next);
  }
  return {index,move};
}
