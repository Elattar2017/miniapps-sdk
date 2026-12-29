import {createContext,useState} from 'react';

export const GalleryMode=createContext<null | {height:number;active:boolean;thumbnail?:()=>void;position:number}>(null);

export function nearby(index:number,count:number){
  return [index-1,index,index+1].filter(i=>i>=0 && i<count);
}

// Key each rendered image by the resolved source pair so a late error cannot poison another record.
export function useImageSource(source:string,backup:string) {
  const [failed,setFailed]=useState(0);
  const uri=failed===0 && source ? source : failed<2 && backup!==source ? backup : '';
  return {uri,fail:()=>setFailed(uri===source ? 1 : 2)};
}

export function avatarInitials(name:string){
  const parts=name.trim().split(/\s+/);
  const first=(word:string)=>Array.from(word)[0] ?? '';
  return (first(parts[0])+(parts.length>1 ? first(parts[parts.length-1]) : '')).toUpperCase();
}
