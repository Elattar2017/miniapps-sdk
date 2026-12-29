// Mirrored in the portal, API and SDK. See docs/check-contracts.cjs.
// Search only a bounded, already-loaded list. Never construct a request from keystrokes.
export function inputSuggestions(source:unknown,query:string,maxLength?:number){
  const term=query.trim().toLowerCase();
  if(term.length<2) return [];
  const matches:string[]=[];
  if(!Array.isArray(source)) return matches;
  const seen=new Set<string>();
  for(const raw of source.slice(0,500)){
    if(typeof raw!=='string') continue;
    const text=raw.trim(),normalized=text.toLowerCase();
    if(!text || text.length>Math.min(maxLength??120,120) || seen.has(normalized)) continue;
    if(normalized===term) return [];
    if(!normalized.includes(term)) continue;
    seen.add(normalized);
    if(matches.length<5) matches.push(text);
  }
  return matches;
}
export const attachmentTypes=['application/pdf','image/jpeg','image/png'] as const;
export const attachmentLimit=5*1024*1024;
export function attachmentPolicy(node:{accept?:unknown;maxSize?:unknown}){
  const accept=node.accept===undefined?[...attachmentTypes]:node.accept;
  const maxSize=node.maxSize===undefined?attachmentLimit:node.maxSize;
  if(!Array.isArray(accept)||!accept.length||accept.length>attachmentTypes.length||
    !accept.every(type=>attachmentTypes.includes(type))||new Set(accept).size!==accept.length||
    typeof maxSize!=='number'||!Number.isSafeInteger(maxSize)||maxSize<=0) return;
  return {accept:accept as string[],maxSize};
}
export function attachmentId(value:unknown):value is string{
  return typeof value==='string' && /^att_[a-zA-Z0-9_-]{1,124}$/.test(value);
}
export type Coordinates={latitude:number;longitude:number};
export type Place=Coordinates & {id:string;name:string;address:string};
export function coordinates(value:unknown):Coordinates|undefined{
  const p=value as Partial<Coordinates>|null;
  if(typeof p?.latitude==='number' && Math.abs(p.latitude)<=90 &&
     typeof p.longitude==='number' && Math.abs(p.longitude)<=180)
    return {latitude:p.latitude,longitude:p.longitude};
  return undefined;
}
export function validPlaces(value:unknown):value is Place[]{
  return Array.isArray(value) && value.length>0 && value.length<=50 &&
    value.every(p=>coordinates(p) && typeof p.id==='string' && /^[a-zA-Z0-9_-]{1,64}$/.test(p.id) &&
      typeof p.name==='string' && p.name.trim() && p.name.length<=100 &&
      typeof p.address==='string' && p.address.trim() && p.address.length<=240) &&
    new Set(value.map(p=>p.id)).size===value.length;
}
export type SignatureReceipt={attachmentId:string;consentId:string;method:'drawn'|'alternative'};
export function signatureReceipt(value:unknown,consentId?:string):value is SignatureReceipt{
  const v=value as Partial<SignatureReceipt>|null;
  return !!consentId && !!v && attachmentId(v.attachmentId) && v.consentId===consentId &&
    (v.method==='drawn'||v.method==='alternative') && Object.keys(v).length===3;
}
export type FieldFormat = {
  consentId?:string;
  places?:Place[];
  allowCoordinates?:boolean;
  type?:string;
  increment?:number;
  startValue?:number;
  endValue?:number;
  unit?:string;
  stockBinding?:string;
  inputFormat?: 'text'|'number'|'currency'|'phone';
  currencyCode?: string;
  fractionDigits?: number;
  minValue?: number;
  maxValue?: number;
};
export type MoneyValue = {currency:string;minorUnits:string;scale:number};
type Field = FieldFormat & {
  id?: string; bind?: string; value?: string; secureEntry?: boolean;
  keyboardType?: string; props?: Record<string, unknown>;
};

function binding(value: unknown, bare = false): string | undefined {
  if (typeof value !== 'string') return;
  const key = value.startsWith('$state.') ? value.slice(7) : bare ? value : '';
  if (key && !['__proto__', 'constructor', 'prototype'].includes(key)) return key;
  return undefined;
}

export function fieldModel(node: Field) {
  const legacy = node.props;
  const key = binding(node.bind, true) ?? binding(legacy?.bind, true)
    ?? binding(legacy?.value) ?? binding(node.value) ?? binding(node.id, true);
  const secure = node.secureEntry === true || legacy?.secureEntry === true;
  const formatted=!secure && !!node.inputFormat && node.inputFormat!=='text';
  const keyboard = formatted ? node.inputFormat==='phone' ? 'phone-pad' : 'decimal-pad' : node.keyboardType ?? legacy?.keyboardType;
  const inputMode = keyboard==='decimal-pad' ? 'decimal' : keyboard === 'numeric' ? 'numeric' : keyboard === 'phone-pad' ? 'tel'
    : keyboard === 'email-address' ? 'email' : 'text';
  return { key, secure, formatted, keyboard: typeof keyboard === 'string' ? keyboard : 'default',
    inputMode, type: secure ? 'password' : inputMode === 'email' ? 'email' : 'text' } as const;
}

export function fieldIndex(body: unknown,state:Record<string,unknown>={},data:Record<string,unknown>={}) {
  const sensitive = new Set<string>();
  const bindings = new Map<string, string>();
  const formats=new Map<string,FieldFormat>();
  const segmentDefaults = new Map<string,string>();
  const sliderDefaults=new Map<string,SliderValue>();
  const quantityDefaults=new Map<string,number>();
  const stack = [body];
  while (stack.length) {
    const item = stack.pop();
    if (!item || typeof item !== 'object') continue;
    if (Array.isArray(item)) { for (const child of item) stack.push(child); continue; }
    const node = item as Field & Record<string, unknown>;
    stack.push(node.children, node.template, node.then, node.else);
    if (!['input', 'location_picker', 'signature_capture', 'file_upload', 'slider', 'range_selector', 'quantity_selector', 'select', 'checkbox', 'radio_group', 'segmented_control', 'switch'].includes(String(node.type))) continue;
    const { key, secure } = fieldModel(node);
    if(isSlider(node) && node.id && key){
      formats.set(node.id,node);
      const model=sliderModel(node);
      if(model) sliderDefaults.set(key,model.initial);
    }
    if(node.type==='quantity_selector' && node.id && key){
      formats.set(node.id,quantityFormat(node,state,data));
      quantityDefaults.set(key,node.minValue ?? 0);
    }
    if((node.type==='signature_capture'||node.type==='location_picker'||node.type==='file_upload') && node.id) formats.set(node.id,node);
    if(node.type==='input' && node.id && fieldModel(node).formatted) formats.set(node.id,node);
    if (node.id && key) bindings.set(node.id, key);
    if (secure && key) sensitive.add(key);
    if(node.type==='segmented_control' && key && typeof node.initialValue==='string' &&
       Array.isArray(node.options) && node.options.some(o=>o?.value===node.initialValue && !o.disabled))
      segmentDefaults.set(key,node.initialValue);
  }
  for(const key of sensitive){ segmentDefaults.delete(key); quantityDefaults.delete(key); sliderDefaults.delete(key); }
  return { sensitive, bindings, segmentDefaults, quantityDefaults, sliderDefaults, formats };
}

export function checkoutField(name:string){
  return ['action','onSuccess','onError','onCancel'].includes(name);
}
export const verificationMethods=['sign_in','one_time_code','biometric'] as const;
export function validVerificationMethod(method:unknown):method is typeof verificationMethods[number]{
  return typeof method==='string' && (verificationMethods as readonly string[]).includes(method);
}
export function verificationField(name:string){
  return ['action','challengeMethod','onSuccess','onError','onCancel'].includes(name);
}

// Strip literal defaults at the draft boundary. Never transform signed releases.
export function safeDraft<T>(value: T): T {
  if (Array.isArray(value)) return value.map(safeDraft) as T;
  if (!value || typeof value !== 'object') return value;
  const out: Record<string, unknown> = Object.fromEntries(
    Object.entries(value).map(([name, child]) => [name, safeDraft(child)]));
  if(out.type==='messages'){
    for(const key of Object.keys(out))if(!['type','id','threadId','label','allowAttachments','style','visible'].includes(key))delete out[key];
  }
  if(out.type==='payment_result'){
    for(const key of Object.keys(out))if(!['type','id','label','style','visible'].includes(key))delete out[key];
  }
  if(out.action==='checkout'||out.type==='checkout'||out.action==='verify_identity'||out.type==='verify_identity'){
    const permitted=out.action==='checkout'||out.type==='checkout'?checkoutField:verificationField;
    for(const key of Object.keys(out))if(!permitted(key)&&key!=='type')delete out[key];
    if(!validVerificationMethod(out.challengeMethod))delete out.challengeMethod;
    for(const key of ['onSuccess','onCancel','onError']){
      const steps=Array.isArray(out[key])?out[key]:[out[key]];
      if(!steps.every(step=>step && typeof step==='object' && !Array.isArray(step)))delete out[key];
    }
  }
  if(out.type==='signature_capture'){
    for(const key of ['value','strokes','signature','image','bytes','base64','uri','attachmentId','props'])delete out[key];
  }
  if (out.type === 'input' && fieldModel(out).secure) {
    if (!binding(out.value)) delete out.value;
    const props = out.props as Record<string, unknown> | undefined;
    if (props && !binding(props.value)) delete props.value;
  }
  return out as T;
}

type Choice = {label:string; value:string; disabled?:boolean};
export function multipleChoices(raw:unknown, saved:unknown, query:string, limit?:number) {
  const options = new Map<string,Choice>();
  if (!Array.isArray(raw)) return;
  for (const opt of raw) {
    if (!opt || typeof opt.label !== 'string' || !opt.label.trim() || typeof opt.value !== 'string'
      || !opt.value.trim() || options.has(opt.value)) return;
    options.set(opt.value,opt);
  }
  const selected = Array.isArray(saved) ? [...new Set(saved.filter((v):v is string => typeof v === 'string'))] : [];
  const matches = [...options.values()].filter(opt => opt.label.toLowerCase().includes(query.trim().toLowerCase()));
  const blocked = (opt:Choice) => !!opt.disabled || (!selected.includes(opt.value) && limit != null && selected.length >= limit);
  function toggle(id:string) {
    if (selected.includes(id)) return selected.filter(v => v !== id);
    const opt=options.get(id);
    return opt && !blocked(opt) ? [...selected,id] : selected;
  }
  return {matches,selected,blocked,toggle,options};
}

export function segmentList(options:readonly {label:string}[], width:number) {
  if(options.length>5) return true;
  const space=(width-8)/Math.max(1,options.length);
  return space<64 || options.some(o=>Array.from(o.label ?? '').length*8+36>space);
}

// Decimal strings never go through binary floating point. Null marks an unfinished or invalid edit.
export type SavedInput = string | MoneyValue | null;
function ascii(text:string){
  return text.replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)&15));
}
function decimalMark(locale:string){
  if(locale.startsWith('ar')) return '٫';
  try { return new Intl.NumberFormat(locale).formatToParts(1.1).find(p=>p.type==='decimal')?.value ?? '.'; }
  catch { return '.'; }
}
function compareDecimal(left:string,right:string){
  const negative=left.startsWith('-');
  if(negative!==right.startsWith('-')) return negative?-1:1;
  const [a,b='']=left.replace('-','').split('.');
  const [c,d='']=right.replace('-','').split('.');
  const size=Math.max(b.length,d.length);
  const x=a+b.padEnd(size,'0'), y=c+d.padEnd(size,'0');
  return (negative?-1:1)*(a.length-c.length || (x===y?0:x>y?1:-1));
}
export function validBound(value:unknown){
  return typeof value==='number' && Number.isFinite(value) && !String(value).includes('e') && Math.abs(value)<=Number.MAX_SAFE_INTEGER;
}
export function saveInput(field:FieldFormat,raw:string,locale='en'):SavedInput {
  if(!field.inputFormat || field.inputFormat==='text') return raw;
  let text=ascii(raw.trim());
  if(!text) return '';
  if(field.inputFormat==='phone'){
    const phone=text.replace(/[\s()-]/g,'');
    return /^\+?\d{1,15}$/.test(phone)?phone:null;
  }
  const mark=decimalMark(locale);
  if(mark===',' && text.includes(',')){
    if(text.split(',').length!==2) return null;
    text=text.replace(',','.');
  }
  if(text.includes('٬') || text.includes(',')){
    if(!/^-?\d{1,3}([٬,]\d{3})+([.٫]\d+)?$/.test(text)) return null;
    text=text.replace(/[٬,]/g,'');
  }
  const parts=/^(-?)(\d*)(?:[.٫](\d+))?$/.exec(text);
  if(!parts || !(parts[2] || parts[3])) return null;
  const whole=parts[2].replace(/^0+/,'') || '0', fraction=parts[3] ?? '';
  const money=field.inputFormat==='currency';
  const scale=field.fractionDigits ?? (money?2:6);
  if(!Number.isInteger(scale) || scale<0 || scale>12 || fraction.length>scale) return null;
  const sign=whole==='0' && !/[1-9]/.test(fraction)?'':parts[1];
  const amount=sign+whole+(fraction?'.'+fraction:'');
  if(field.minValue!=null && compareDecimal(amount,String(field.minValue))<0 ||
     field.maxValue!=null && compareDecimal(amount,String(field.maxValue))>0) return null;
  if(!money) return amount;
  if(!field.currencyCode || !/^[A-Z]{3}$/.test(field.currencyCode)) return null;
  const units=(whole+fraction.padEnd(scale,'0')).replace(/^0+/,'') || '0';
  return {currency:field.currencyCode,minorUnits:sign+units,scale};
}
export function inputDecimal(field:FieldFormat,value:unknown):string|null {
  if(field.type==='signature_capture') return signatureReceipt(value,field.consentId)?value.attachmentId:null;
  if(isSlider(field)) return value==null?null:String(value);
  if(field.type==='quantity_selector') return typeof value==='number'?String(value):null;
  if(value===undefined || value==='') return '';
  if(field.inputFormat!=='currency') return typeof value==='string'?value:null;
  const money=value as MoneyValue;
  if(!money || !Number.isInteger(money.scale) || money.scale<0 || money.scale>12 || money.currency!==field.currencyCode || money.scale!==(field.fractionDigits??2) ||
     typeof money.minorUnits!=='string' || !/^-?(0|[1-9]\d*)$/.test(money.minorUnits)) return null;
  const digits=money.minorUnits.replace('-','').padStart(money.scale+1,'0');
  return (money.minorUnits.startsWith('-')?'-':'')+(money.scale?digits.slice(0,-money.scale)+'.'+digits.slice(-money.scale):digits);
}
export function displayInput(field:FieldFormat,value:unknown,locale='en'){
  const decimal=inputDecimal(field,value) ?? '';
  if(field.inputFormat==='phone') return decimal;
  const text=decimal.replace('.',decimalMark(locale));
  return locale.startsWith('ar') ? text.replace(/\d/g,d=>'٠١٢٣٤٥٦٧٨٩'[Number(d)]) : text;
}
export function formatError(field:FieldFormat,locale='en'){
  if(field.type==='location_picker') return locale.startsWith('ar')?'اختر موقعًا صالحًا':'Choose a valid location';
  if(field.type==='signature_capture') return locale.startsWith('ar')?'أكمل التوقيع أولا':'Confirm and upload the signature first';
  if(field.type==='file_upload') return locale.startsWith('ar')?'أكمل رفع الملف أو أزله':'Finish uploading or remove the attachment';
  const ar=locale.startsWith('ar');
  if(isSlider(field)) return ar?'أدخل قيمة صالحة ضمن النطاق':'Enter a valid value within the range';
  if(field.type==='quantity_selector') return quantityHint(field,locale);
  if(field.inputFormat==='phone') return ar?'أدخل رقم هاتف من ١ إلى ١٥ رقمًا':'Enter a phone number with 1–15 digits';
  const bounds=[field.minValue!=null?'≥ '+field.minValue:'',field.maxValue!=null?'≤ '+field.maxValue:''].filter(Boolean);
  const scale=field.fractionDigits ?? (field.inputFormat==='currency'?2:6);
  return [ar?'أدخل رقمًا صالحًا':'Enter a valid number',...bounds,ar?'المنازل العشرية حتى '+scale:'up to '+scale+' decimal places'].join(' · ');
}
export function validInput(field:FieldFormat,value:unknown){
  if(field.type==='location_picker') return value===undefined || value==='' ||
    (validPlaces(field.places) && field.places.some(p=>p.id===value)) ||
    (field.allowCoordinates===true && !!coordinates(value) && Object.keys(value as object).length===2);
  if(field.type==='signature_capture') return signatureReceipt(value,field.consentId);
  if(field.type==='file_upload') return value===undefined || value==='' || attachmentId(value);
  if(isSlider(field)) return sliderModel(field)?.valid(value) ?? false;
  if(field.type==='quantity_selector') return validQuantity(field,value);
  const decimal=inputDecimal(field,value);
  if(decimal===null) return false;
  const saved=saveInput(field,decimal);
  return saved!==null && (typeof saved==='string'?saved===decimal:saved.minorUnits===(value as MoneyValue).minorUnits);
}

// Validate only fields used by this request, leaving unrelated forms independent.
export function submissionErrors(body:unknown,template:unknown,state:Record<string,unknown>,locale='en',data:Record<string,unknown>={}){
  const errors:Record<string,string[]>={};
  const {formats,bindings}=fieldIndex(body,state,data);
  if(!formats.size || !template) return errors;
  const refs=new Set(Array.from(JSON.stringify(template).matchAll(/\$state\.([^."\s}\[\]]+)/g),match=>match[1]));
  for(const [id,field] of formats){
    const key=bindings.get(id) ?? id;
    if(refs.has(key) && !validInput(field,state[key])) errors[id]=[formatError(field,locale)];
  }
  return errors;
}

export function quantityFormat(field:FieldFormat,state:Record<string,unknown>,data:Record<string,unknown>){
  const minValue=field.minValue ?? 0, increment=field.increment ?? 1;
  let maxValue=field.maxValue ?? Number.MAX_SAFE_INTEGER;
  if(field.stockBinding){
    const [root,...path]=field.stockBinding.split('.');
    let stock:unknown=root==='$state'?state:data;
    for(const key of path){
      stock=stock && typeof stock==='object' && Object.prototype.hasOwnProperty.call(stock,key)
        ? (stock as Record<string,unknown>)[key] : undefined;
    }
    maxValue=typeof stock==='number' && Number.isSafeInteger(stock) && stock>=0 ? Math.min(maxValue,stock) : -1;
  }
  if(maxValue>=minValue) maxValue-=(maxValue-minValue)%increment;
  return {type:'quantity_selector',minValue,maxValue,increment};
}
export function validQuantity(field:FieldFormat,value:unknown):value is number{
  const min=field.minValue ?? 0;
  return typeof value==='number' && Number.isSafeInteger(value) && value>=min &&
    value<=(field.maxValue ?? Number.MAX_SAFE_INTEGER) && (value-min)%(field.increment ?? 1)===0;
}
export function readQuantity(field:FieldFormat,raw:string){
  const text=ascii(raw.trim());
  const value=Number(text);
  return /^\d+$/.test(text) && validQuantity(field,value)?value:null;
}
export function quantityHint(field:FieldFormat,locale='en'){
  const ar=locale.startsWith('ar');
  const min=field.minValue ?? 0,max=field.maxValue ?? Number.MAX_SAFE_INTEGER,step=field.increment ?? 1;
  if(max<0) return ar?'المخزون غير متاح':'Stock unavailable';
  if(max<min) return ar?'المخزون أقل من الحد الأدنى':'Stock below minimum';
  if(max===0) return ar?'الحد الأقصى 0':'Maximum 0';
  return [(ar?'الحد الأدنى ':'Minimum ')+min,max<Number.MAX_SAFE_INTEGER?(ar?'الحد الأقصى ':'Maximum ')+max:'',
    step!==1?(ar?'الزيادة ':'Increment ')+step:''].filter(Boolean).join(' · ');
}

export type SliderValue=number | [number,number];
export function isSlider(field:FieldFormat){
  return field.type==='slider' || field.type==='range_selector';
}

// Work in integer ticks so fractional steps stay stable across repeated moves.
export function sliderModel(field:FieldFormat){
  const range=field.type==='range_selector';
  const min=field.minValue ?? 0,max=field.maxValue ?? 100,step=field.increment ?? 1;
  if(![min,max,step].every(validBound) || min>=max || step<=0) return;
  const precision=Math.max(...[min,max,step].map(n=>String(n).split('.')[1]?.length ?? 0));
  if(precision>6) return;
  const scale=10**precision;
  const [low,high,stride]=[min,max,step].map(n=>Math.round(n*scale));
  if(![low,high,stride,high-low].every(Number.isSafeInteger) || (high-low)%stride!==0) return;
  const count=(high-low)/stride;
  const at=(tick:number)=>(low+stride*Math.max(0,Math.min(count,Math.round(tick))))/scale;
  const tick=(value:number)=>Math.round((Math.round(value*scale)-low)/stride);
  const aligned=(value:unknown):value is number=>typeof value==='number' && Number.isFinite(value) &&
    value>=min && value<=max && at(tick(value))===value;
  function valid(value:unknown):value is SliderValue{
    return range?Array.isArray(value) && value.length===2 && aligned(value[0]) && aligned(value[1]) && value[0]<=value[1]:aligned(value);
  }
  const initial:SliderValue=range?[field.startValue ?? min,field.endValue ?? max]:field.startValue ?? min;
  if(!valid(initial) || (!range && field.endValue!=null)) return;
  function parse(text:string,locale:string){
    const raw=ascii(text.trim()).replace('٫','.').replace(decimalMark(locale),'.');
    if(!/^-?(?:\d+|\d*\.\d+)$/.test(raw) || (raw.split('.')[1]?.replace(/0+$/,'').length ?? 0)>precision) return;
    const value=Number(raw);
    return aligned(value)?value:undefined;
  }
  return {initial,valid,parse,at,tick,count,min,max,step,range};
}

export function ratingModel(options:readonly Choice[]=[],saved:unknown,locale='en'){
  const ar=locale.startsWith('ar');
  const current=typeof saved==='number' || typeof saved==='string'?String(saved):'';
  const selected=options.find(option=>option.value===current);
  const maximum=options[options.length-1]?.value;
  const scale=(score:string)=>score+(ar?' من ':' out of ')+maximum;
  return {
    selected,clear:ar?'مسح التقييم':'Clear rating',
    summary:selected?selected.label:ar?'لم يتم التقييم':'Not rated',
    choices:options.map(option=>({...option,checked:option===selected,
      name:scale(option.value)+', '+option.label,
      filled:!!selected && Number(option.value)>0 && Number(option.value)<=Number(selected.value)})),
  };
}
