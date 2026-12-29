import { useEffect, useRef, useState } from 'react';
import { coordinates, fieldModel, validPlaces, type Coordinates, type Place } from './field-model';

export type LocationRequest = {
  tenantId: string;
  moduleId: string;
  screenId: string;
  fieldId: string;
  signal: AbortSignal;
};
export type MapProvider = (
  request: LocationRequest & { pins: readonly Place[]; allowCoordinates: boolean }
) => Promise<string | Coordinates | null>;
export type ForegroundLocation = (request: LocationRequest) => Promise<Coordinates | null>;
type Field = {
  id?: string;
  bind?: string;
  places?: Place[];
  allowCoordinates?: boolean;
  useCurrentLocation?: boolean;
};
type Context = {
  tenantId: string;
  moduleId: string;
  screenId: string;
  state: Record<string, unknown>;
  mapProvider?: MapProvider;
  requestForegroundLocation?: ForegroundLocation;
  onStateChange: (key: string, value: unknown) => void;
};

export function useLocationPicker(
  node: Field,
  ctx: Context,
  disabled: boolean,
  emit: (event: 'onChange' | 'onError', value: unknown) => void
) {
  const { moduleId, screenId, tenantId, mapProvider, requestForegroundLocation } = ctx;
  const key = fieldModel(node).key;
  const places = validPlaces(node.places) ? node.places : [];
  const locked = disabled || !key || !node.id || !places.length;
  const manual = node.allowCoordinates === true;
  const current = manual && node.useCurrentLocation === true && !!requestForegroundLocation;
  const [query, search] = useState('');
  const [limit, setLimit] = useState(5);
  const [draft, setDraft] = useState<string[]>();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  const value = key ? ctx.state[key] : undefined;
  const point = manual ? coordinates(value) : undefined;
  const selected =
    places.find((p) => p.id === value)?.name ?? (point ? point.latitude + ', ' + point.longitude : '');
  const filtered = places.filter((p) =>
    (p.name + ' ' + p.address).toLowerCase().includes(query.trim().toLowerCase())
  );
  const signature = JSON.stringify(places);
  function abort() {
    const task = active.current;
    active.current = null;
    task?.abort();
  }
  useEffect(() => {
    setBusy(false);
    setDraft(undefined);
    setMessage('');
    return abort;
  }, [
    moduleId,
    screenId,
    tenantId,
    node.id,
    key,
    signature,
    locked,
    manual,
    current,
    mapProvider,
    requestForegroundLocation,
  ]);
  function cancel() {
    abort();
    setBusy(false);
    setDraft(undefined);
    setMessage('');
  }
  function choose(result: string | Coordinates) {
    if (locked || !key) return;
    cancel();
    ctx.onStateChange(key, result);
    emit('onChange', result);
  }
  function confirm() {
    if (!manual || !draft) return;
    const [latitude, longitude] = draft.map((v) =>
      /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(v.trim()) ? Number(v) : NaN
    );
    const result = coordinates({ latitude, longitude });
    if (result) choose(result);
    else setMessage('Enter latitude from −90 to 90 and longitude from −180 to 180.');
  }
  async function request(source: 'map' | 'current') {
    if (locked || active.current || !node.id || (source === 'map' ? !mapProvider : !current)) return;
    cancel();
    const task = new AbortController();
    active.current = task;
    setBusy(true);
    const input = { tenantId, moduleId, screenId, fieldId: node.id, signal: task.signal };
    let result;
    try {
      result =
        source === 'map'
          ? await mapProvider!({ ...input, pins: places.map((p) => ({ ...p })), allowCoordinates: manual })
          : await requestForegroundLocation!(input);
    } catch (error) {
      if (active.current !== task) return;
      active.current = null;
      setBusy(false);
      const denied = (error as { code?: string })?.code === 'denied';
      setMessage(
        (denied
          ? 'Location access denied.'
          : source === 'map'
          ? 'Map unavailable.'
          : 'Location unavailable.') + ' Search by address below.'
      );
      emit('onError', denied ? 'denied' : source + '_unavailable');
      return;
    }
    if (active.current !== task) return;
    active.current = null;
    setBusy(false);
    if (result === null) return;
    if (source === 'map' && typeof result === 'string' && places.some((p) => p.id === result))
      return choose(result);
    const candidate = manual && coordinates(result);
    if (candidate) {
      setDraft([String(candidate.latitude), String(candidate.longitude)]);
      return;
    }
    setMessage('Invalid location. Search by address below.');
    emit('onError', 'invalid_location');
  }
  return {
    locked,
    manual,
    current,
    selected,
    value,
    busy,
    message,
    query,
    draft,
    choose,
    cancel,
    confirm,
    request,
    search: (v: string) => {
      search(v);
      setLimit(5);
    },
    edit: (i: number, v: string) =>
      setDraft((previous) => previous?.map((old, index) => (index === i ? v : old))),
    enter: () => {
      cancel();
      setDraft(point ? [String(point.latitude), String(point.longitude)] : ['', '']);
    },
    rows: filtered.slice(0, limit),
    more: filtered.length > limit,
    expand: () => setLimit(limit + 5),
  };
}
