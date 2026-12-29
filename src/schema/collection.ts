import {useEffect, useMemo, useState} from 'react';
import {choices, filterChoices, resultCount, type Choice} from './comparison';

interface Mapping {
  idField?: string; titleField?: string; detailField?: string; priceField?: string;
  categoryField?: string; displayMode?: string; splitView?: boolean; detailActionLabel?: string; placeholder?: string; emptyMessage?: string;
}

export interface InboxRow {
  id:string;title:string;body:string;read:boolean;destination?:string;
}
export function validInbox(data:unknown):data is InboxRow[]{
  const ids=new Set<string>();
  return Array.isArray(data)&&data.every(row=>{
    if(!row || typeof row.id!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(row.id)||ids.has(row.id)||
      typeof row.title!=='string'||!row.title.trim()||typeof row.body!=='string'||typeof row.read!=='boolean')return false;
    ids.add(row.id);
    return true;
  });
}
export function inboxSource(body:unknown,key:string):boolean{
  if(Array.isArray(body))return body.some(child=>inboxSource(child,key));
  if(!body || typeof body!=='object')return false;
  const node=body as Record<string,unknown>;
  return (node.type==='collection_view' && node.displayMode==='inbox' && (node.dataSource===key||node.dataSource==='$data.'+key))||
    ['children','then','else','template'].some(slot=>inboxSource(node[slot],key));
}
export function confirmsRead(data:unknown,id:unknown){
  return validInbox(data)&&data.some(row=>row.id===id&&row.read);
}
export function inboxDestination(value:unknown,resolve?: (name:string)=>string|undefined){
  if(typeof value==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(value))return resolve?.('inbox_'+value);
  return undefined;
}

export function collectionRows(data: unknown, fields: Mapping, locale='en') {
  if(fields.displayMode==='inbox'){
    if(!validInbox(data))return;
    const ar=locale.startsWith('ar');
    return [...data].sort((a,b)=>Number(a.read)-Number(b.read)).map(row=>({
      id:row.id,title:row.title,detail:row.body,price:'',
      category:row.read?(ar?'مقروء':'Read'):(ar?'غير مقروء':'Unread'),
      read:row.read,destination:row.destination,
    }));
  }
  if (!Array.isArray(data)) return;
  return choices(data.map(row => {
    const read = (key: string) => row && Object.prototype.hasOwnProperty.call(row,key) ? row[key] : undefined;
    if(fields.displayMode==='history'){
      const status=read(fields.priceField ?? 'status');
      const timestamp=read(fields.detailField ?? 'timestamp');
      const ar=locale.startsWith('ar');
      const current=read('current')===true;
      const detail=read('detail');
      const next=read('nextStep');
      return {
        id:read(fields.idField ?? 'id'), title:read(fields.titleField ?? 'label'),
        detail:[timestamp,detail,next?(ar?'الخطوة التالية · ':'Next step · ')+next:''].filter(Boolean).join(' · '),
        price:(current?(ar?'الحالي · ':'Current · '):'')+(status || (ar?'الحالة غير متاحة':'Status unavailable')),
        category:'',
      };
    }
    return {
      id: read(fields.idField ?? 'id'), title: read(fields.titleField ?? 'title'),
      detail: read(fields.detailField ?? 'detail'), price: read(fields.priceField ?? 'price'),
      category: read(fields.categoryField ?? 'category'),
    };
  }));
}

// Resolve only collection references. Leave screen state and later action expressions intact.
export function rowAction<T>(action: T, row: Choice): T {
  function visit(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(visit);
    if (value && typeof value === 'object')
      return Object.fromEntries(Object.entries(value).map(([k,v]) => [k,visit(v)]));
    if (value === '$item') return row;
    if (typeof value === 'string' && value.startsWith('$item.') && Object.prototype.hasOwnProperty.call(row,value.slice(6)))
      return row[value.slice(6) as keyof Choice];
    return value;
  }
  return visit(action) as T;
}

export function useCollection(data: unknown, node: Mapping, locale = 'en') {
  const {idField,titleField,detailField,categoryField,priceField,displayMode} = node;
  const rows = useMemo(() => collectionRows(data,{idField,titleField,detailField,categoryField,priceField,displayMode},locale),
    [data,idField,titleField,detailField,categoryField,priceField,displayMode,locale]);
  const [query,search] = useState('');
  const [group,filter] = useState('');
  const [sorted,sort] = useState(false);
  const [selected,select] = useState('');
  // Width changes presentation only. The detail route and selection are independent.
  const [width,resize] = useState(0);
  const [opened,setOpened] = useState(false);
  const adaptive = node.displayMode === 'adaptive';
  const split = adaptive && node.splitView !== false && width >= 600;
  const record = useMemo(()=>rows?.find(row=>row.id===selected),[rows,selected]);
  useEffect(()=>{
    if (opened && (!adaptive || (rows && !record))) {
      setOpened(false);
      if (!record) select('');
    }
  },[adaptive,opened,rows,record]);
  const detail = adaptive && opened ? record : undefined;
  const groups = useMemo(() => Array.from(new Set(rows?.map(r=>r.category).filter(Boolean))),[rows]);
  const category = groups.includes(group) ? group : '';
  const visible = useMemo(() => {
    const matches = filterChoices(rows ?? [],query,category);
    return sorted && displayMode!=='inbox' && displayMode!=='history' ? matches.sort((a,b)=>a.title.localeCompare(b.title,locale,{numeric:true})) : matches;
  },[rows,query,category,sorted,locale,displayMode]);
  const ar = locale.startsWith('ar');
  const unread=rows?.filter(row=>row.read===false).length??0;
  return {rows,visible,category,groups,filter,query,search,sorted,sort,selected,
    inbox:displayMode==='inbox', unreadCount:ar?'غير مقروءة · '+unread:unread+' unread',
    markRead:ar?'تحديد كمقروء':'Mark as read',open:ar?'فتح':'Open',
    unavailable:ar?'الوجهة غير متاحة':'Destination unavailable',refresh:ar?'تحديث الإشعارات':'Refresh notifications',
    adaptive,split,detail,resize,back:()=>setOpened(false),
    select:(id:string)=>{select(id);setOpened(adaptive);},
    backLabel:ar?'العودة إلى القائمة':'Back to list',
    prompt:ar?'اختر عنصراً لعرض التفاصيل':'Select an item to see details',
    actionLabel:node.detailActionLabel ?? (ar?'متابعة':'Continue'),
    reset:()=>{search('');filter('');sort(false);},
    columns:node.displayMode === 'grid' ? 2 : 1,
    hint:node.placeholder ?? (ar?'بحث':'Search'), all:ar?'الكل':'All',
    count:visible.length ? resultCount(visible.length,ar) : rows?.length ? (ar?'لا توجد نتائج':'No matches') :
      node.emptyMessage ?? (ar?'لا توجد عناصر':'No items'),
    clear:ar?'مسح':'Clear', order:ar?'ترتيب حسب الاسم':'Sort by name',
    invalid:ar?'تحقق من البيانات والمعرفات':'Check titles and unique record IDs.'};
}
