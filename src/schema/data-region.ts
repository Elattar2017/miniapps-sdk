import { useCallback, useState } from 'react';

export type RegionCopy = {
  loadingMessage?:string; refreshingMessage?:string; emptyMessage?:string;
  errorMessage?:string; offlineMessage?:string; retryLabel?:string; refreshLabel?:string;
};

export function hasRecords(value:unknown) {
  return value != null && (!Array.isArray(value) || value.length > 0);
}

export function readFailure(offline:boolean, retained:boolean) {
  if (offline) return retained ? 'Stale offline' : 'Offline';
  return retained ? 'Stale error' : 'Could not load';
}

// Loading and failure preserve content only for a refresh of the same request.
export function regionView(status:string | undefined, node:RegionCopy, locale='en') {
  const ar = locale.startsWith('ar');
  const ready = status === 'Ready' || status === '';
  const loading = status === undefined || status === 'Loading';
  const refreshing = status === 'Refreshing';
  const offline = status === 'Offline' || status === 'Stale offline';
  const empty = status === 'Empty';
  const stale = status === 'Stale error' || status === 'Stale offline';
  const busy = loading || refreshing;
  const message = ready ? '' :
    loading ? node.loadingMessage || (ar?'جار التحميل…':'Loading…') :
    refreshing ? node.refreshingMessage || (ar?'جار التحديث…':'Refreshing…') :
    empty ? node.emptyMessage || (ar?'لا توجد بيانات':'No items yet') :
    offline ? node.offlineMessage || (ar?'أنت غير متصل بالإنترنت':'You’re offline') :
    node.errorMessage || (ar?'تعذر تحميل البيانات':'Could not load data');
  return {
    busy, showContent:ready || refreshing || stale,
    message:message+(stale ? (ar?' يتم عرض آخر بيانات متاحة.':' Showing previously loaded data.') : ''),
    action:busy ? '' : ready || empty ? node.refreshLabel || (ar?'تحديث':'Refresh') : node.retryLabel || (ar?'إعادة المحاولة':'Retry'),
  };
}

// Suppress the generic status only while at least one visible region owns it.
export function useRegionOwners() {
  const [owners,setOwners] = useState(new Map<string,number>());
  const register = useCallback((key:string) => {
    function adjust(delta:number) {
      setOwners(previous=>{
        const next = new Map(previous);
        const count = (next.get(key) ?? 0)+delta;
        if (count) next.set(key,count);
        else next.delete(key);
        return next;
      });
    }
    adjust(1);
    return ()=>adjust(-1);
  },[]);
  return {owners,register};
}
