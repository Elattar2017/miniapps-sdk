import {displayInput,saveInput,validInput,formatError,type SavedInput,type FieldFormat} from "./field-model";
import {useLayoutEffect,useState,createContext, useCallback, useContext, useEffect, useRef} from 'react';
import {sliderModel,type SliderValue,fieldIndex,fieldModel,quantityFormat,quantityHint,validQuantity,readQuantity} from './field-model';

type FocusTarget = {focus?: () => void};
type Errors = Record<string,string[]>;
type Registry = Map<string,FocusTarget>;
export const FormScope = createContext<Registry | null>(null);

// Ref cleanup removes hidden branches and unmounted fields from the validation scope.
export function useFormControl(id?: string) {
  const registry = useContext(FormScope);
  const attach = useCallback((control: FocusTarget | null) => {
    if (!id || !registry) return;
    if (control) registry.set(id,control);
    else registry.delete(id);
  },[id,registry]);
  return registry && id ? attach : undefined;
}

export function useFormScope(body: unknown, errors?: Errors) {
  const controls = useRef<Registry>(new Map()).current;
  const awaiting = useRef<string[]>([]);
  useEffect(() => {
    const first = awaiting.current.find(id => errors?.[id]?.length);
    awaiting.current = [];
    if (first) controls.get(first)?.focus?.();
  },[errors,controls]);

  function fields() {
    // fieldIndex walks a stack in reverse sibling order. Use schema order even
    // after an earlier conditional field remounts at the end of the registry.
    const ids = Array.from(fieldIndex(body).bindings.keys()).reverse().filter(id => controls.has(id));
    awaiting.current = ids;
    return ids;
  }
  return {controls,fields};
}

export function mergeFieldErrors(previous: Errors, fields: string[] | undefined, next: Errors) {
  if (!fields) return next;
  const result = {...previous};
  for (const id of fields) delete result[id];
  return {...result,...next};
}

// Preserve partial edits and caret position. External state changes supersede local edits.
export function useInputEdit(field:FieldFormat,key:string|undefined,value:unknown,locale='en'){
  const [edit,setEdit]=useState<{identity:string;raw:string;saved:SavedInput;blurred:boolean}>();
  const identity=field.inputFormat?JSON.stringify([key,field.inputFormat,field.currencyCode,field.fractionDigits,field.minValue,field.maxValue]):'';
  const active=edit?.identity===identity && Object.is(edit.saved,value);
  useEffect(()=>{if(edit && !active) setEdit(undefined);},[active,edit]);
  const text=active?edit.raw:field.inputFormat && field.inputFormat!=='text'?displayInput(field,value,locale):'';
  function change(raw:string){
    const saved=saveInput(field,raw,locale);
    setEdit({identity,raw,saved,blurred:false});
    return saved;
  }
  function blur(){
    const invalid=!validInput(field,value);
    setEdit(invalid?{identity,raw:text,saved:null,blurred:true}:undefined);
    return invalid;
  }
  return {text,change,blur,error:active && edit.blurred?formatError(field,locale):undefined};
}

// A ref accumulates taps before React commits the next render.
export function useQuantity(field:FieldFormat & {id?:string;bind?:string;label?:string},state:Record<string,unknown>,
  data:Record<string,unknown>,disabled:boolean,change:(key:string,value:number|null)=>void,locale='en'){
  const key=fieldModel(field).key ?? '';
  const limits=quantityFormat(field,state,data);
  const {minValue:min,maxValue:max,increment}=limits;
  const current=state[key]===undefined?min:state[key];
  const latest=useRef(current);
  useLayoutEffect(()=>{latest.current=current;},[current,key]);
  const [edit,setEdit]=useState<{key:string;raw:string;value:number|null}>();
  const editing=edit && edit.key===key && edit.value===current;
  useEffect(()=>{if(edit && !editing) setEdit(undefined);},[edit,editing]);
  const locked=disabled || !key || max<min;
  const ar=locale.startsWith('ar');
  const label=field.label ?? (ar?'الكمية':'Quantity');
  const hint=quantityHint(limits,locale);
  const invalid=!validQuantity(limits,current);
  function next(value:unknown,direction:number){
    if(locked || typeof value!=='number') return;
    const target=value>max && direction<0 ? max : value<min && direction>0 ? min : value+direction*increment;
    return validQuantity(limits,target)?target:undefined;
  }
  function move(direction:number){
    const value=next(latest.current,direction);
    if(value===undefined) return;
    latest.current=value;
    setEdit(undefined);
    change(key,value);
  }
  function type(raw:string){
    if(locked) return;
    const value=readQuantity(limits,raw);
    latest.current=value;
    setEdit({key,raw,value});
    change(key,value);
  }
  return {label,hint,invalid,locked,move,type,blur:()=>{if(!invalid) setEdit(undefined);},
    text:editing?edit.raw:typeof current==='number'?String(current):'',
    minus:next(current,-1)===undefined,plus:next(current,1)===undefined,
    decrease:(ar?'تقليل ':'Decrease ')+label,increase:(ar?'زيادة ':'Increase ')+label,
    error:ar?'أدخل كمية صالحة':'Enter a valid quantity'};
}

// Track pending changes synchronously. Blur and a gesture end may arrive together.
export function useSlider(field:FieldFormat & {id?:string;bind?:string;label?:string},state:Record<string,unknown>,
  disabled:boolean,write:(key:string,value:SliderValue|null,commit:boolean)=>void,locale='en'){
  const key=fieldModel(field).key ?? '';
  const model=sliderModel(field);
  const saved=state[key]===undefined?model?.initial:state[key];
  const valid=model?.valid(saved);
  const values=useRef<SliderValue>(valid?saved as SliderValue:model?.initial ?? 0);
  const pending=useRef(false);
  const [raw,setRaw]=useState<Record<number,string>>({});
  const attempted=useRef<SliderValue|null|undefined>(undefined);
  const identity=JSON.stringify([key,field.type,field.minValue,field.maxValue,field.increment]);
  useLayoutEffect(()=>{
    if(attempted.current!==undefined && JSON.stringify(attempted.current)===JSON.stringify(saved)) return;
    pending.current=false;
    if(valid) values.current=saved as SliderValue;
    setRaw({});
  },[identity,JSON.stringify(saved)]);
  if(!model) return;
  const locked=disabled || !key;
  const ar=locale.startsWith('ar');
  const label=field.label ?? '';
  const unit=field.unit?' '+field.unit:'';
  const list=(value:SliderValue)=>Array.isArray(value)?value:[value];
  function update(index:number,value:number|undefined,typing:boolean){
    if(!model || locked) return;
    const pair=list(values.current).slice();
    const old=pair[index];
    if(value!==undefined) pair[index]=value;
    const next=model.range ? pair : pair[0];
    if(value===undefined || !model.valid(next)){
      if(typing){
        pending.current=false;
        attempted.current=null;
        write(key,null,false);
      }
      return;
    }
    if(old===value && attempted.current!==null && valid) return;
    values.current=next;
    attempted.current=next;
    pending.current=true;
    write(key,next,false);
  }
  function finish(){
    if(locked || attempted.current===null) return;
    setRaw({});
    if(!pending.current) return;
    pending.current=false;
    write(key,values.current,true);
  }
  const displayed=valid?saved as SliderValue:values.current;
  const rows=list(displayed).map((value,i)=>{
    const min=i===1?list(displayed)[0]:model.min;
    const max=i===0 && model.range?list(displayed)[1]:model.max;
    const name=model.range?(i===0?(ar?'الحد الأدنى':'Lower'):(ar?'الحد الأعلى':'Upper'))+' '+label:label;
    return {name:name+unit,value,min,max,step:model.step,unit,
      text:raw[i] ?? displayInput({inputFormat:'number'},String(value),locale),
      type:(text:string)=>{
        if(locked) return;
        setRaw({[i]:text});
        update(i,model.parse(text,locale),true);
      },
      slide:(position:number)=>{
        if(locked) return;
        setRaw({});
        update(i,Math.min(max,Math.max(min,model.at(model.tick(position)))),false);
      }};
  });
  return {rows,finish,locked,invalid:!valid,error:formatError(field,locale)};
}
