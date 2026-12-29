import {useEffect,useRef,useState} from 'react';
import {attachmentPolicy,attachmentId,fieldModel} from './field-model';

export interface AttachmentRequest {
  tenantId:string; moduleId:string; screenId:string; fieldId:string;
  accept:readonly string[]; maxSize:number; signal:AbortSignal;
}
export interface PickedAttachment {
  type:string; size:number;
  upload(request:{signal:AbortSignal; onProgress:(fraction:number)=>void}):Promise<string>;
  release?():void;
}
export interface AttachmentHandler {
  pick(request:AttachmentRequest):Promise<PickedAttachment|null>;
}

const errors={
  denied:'File access denied', pick_failed:'Could not select file',
  invalid_size:'File is empty or too large', invalid_type:'File type is not allowed',
  upload_failed:'Upload interrupted', invalid_id:'Invalid attachment response',
};
type Failure=keyof typeof errors;
type Field={id?:string;bind?:string;accept?:string[];maxSize?:number};
function release(file?:PickedAttachment|null){
  try {file?.release?.()} catch { /* Cleanup must not expose device errors. */ }
}
export function attachmentHint(node:Field){
  const policy=attachmentPolicy(node);
  if(!policy) return 'Check file types and byte limit';
  const size=policy.maxSize;
  return policy.accept.map(t=>t.split('/')[1].toUpperCase()).join(', ')+' · up to '+
    (size%1048576===0?size/1048576+' MiB':size+' bytes');
}

export function useAttachment(node:Field,ctx:{
  tenantId:string;moduleId:string;screenId:string;attachmentHandler?:AttachmentHandler;
  state:Record<string,unknown>;onStateChange:(key:string,value:unknown)=>void;
},disabled:boolean,emit:(event:'onChange'|'onError',value:string)=>void){
  const {tenantId,moduleId,screenId,attachmentHandler:host}=ctx;
  const key=fieldModel(node).key;
  const policy=attachmentPolicy(node);
  const active=useRef<AbortController|null>(null);
  const file=useRef<PickedAttachment|null>(null);
  const [progress,setProgress]=useState<number|null>(null);
  const [failure,setFailure]=useState<Failure>();
  const available=!!(host?.pick && key && node.id && policy);
  const value=key?ctx.state[key]:undefined;
  const done=attachmentId(value);
  const busy=progress!==null;
  const discard=()=>{
    const old=active.current;
    active.current=null;
    old?.abort();
    const selected=file.current;
    file.current=null;
    release(selected);
  };
  const types=policy?.accept.join(',');
  useEffect(()=>{
    setProgress(null);
    setFailure(undefined);
    return discard;
  },[tenantId,moduleId,screenId,key,node.id,types,policy?.maxSize,host]);

  async function start(){
    if(disabled||done||active.current||!host||!key||!node.id||!policy) return;
    const task=new AbortController();
    active.current=task;
    const {signal}=task;
    setFailure(undefined);
    setProgress(-1);
    ctx.onStateChange(key,null);
    const fail=(code:Failure)=>{
      if(active.current!==task) return;
      active.current=null;
      setProgress(null);
      setFailure(code);
      emit('onError',code);
    };
    if(!file.current){
      let selected:PickedAttachment|null;
      try{
        selected=await host.pick({tenantId,moduleId,screenId,fieldId:node.id,...policy,signal});
      }catch(error){
        return fail((error as {code?:string})?.code==='denied'?'denied':'pick_failed');
      }
      if(signal.aborted) return release(selected);
      if(!selected){
        active.current=null;
        setProgress(null);
        ctx.onStateChange(key,'');
        return;
      }
      if(!policy.accept.includes(selected.type)){
        release(selected);
        return fail('invalid_type');
      }
      if(!Number.isSafeInteger(selected.size)||selected.size<=0||selected.size>policy.maxSize){
        release(selected);
        return fail('invalid_size');
      }
      file.current=selected;
    }
    setProgress(0);
    let id:string;
    try{
      id=await file.current.upload({signal,onProgress:fraction=>{
        if(active.current===task && Number.isFinite(fraction))
          setProgress(Math.max(0,Math.min(99,Math.floor(100*fraction))));
      }});
    }catch{
      return fail('upload_failed');
    }
    if(active.current!==task) return;
    if(!attachmentId(id)) return fail('invalid_id');
    active.current=null;
    release(file.current);
    file.current=null;
    setProgress(null);
    ctx.onStateChange(key,id);
    emit('onChange',id);
  }
  function clear(){
    if(!key || (disabled && !busy)) return;
    discard();
    setFailure(undefined);
    setProgress(null);
    ctx.onStateChange(key,'');
    if(done) emit('onChange','');
  }
  const status=!available?'Requires a supported device and upload service':
    failure?errors[failure]:busy?progress<0?'Selecting file…':'Uploading '+progress+'%':
    done?'Attached':value===null?'Upload incomplete':'';
  return {available,busy,done,start,clear,status,retry:!!failure || value===null,hint:attachmentHint(node)};
}
