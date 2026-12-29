import { useEffect, useMemo, useState } from 'react';
import qrcode from 'qrcode-generator';
import JsBarcode from 'jsbarcode';
import { validCodeField } from './screen-contract';

type Display = {
  codeFormat?: 'qr' | 'code-128';
  valueField?: string;
  expiryField?: string;
  fallbackField?: string;
};
export type CodeGraphic = { width: number; height: number; path: string };

// Each black run is one closed rectangle. Quiet zones are inside the viewBox.
export function encodeCode(format: Display['codeFormat'], value: unknown): CodeGraphic | undefined {
  if (typeof value !== 'string' || !value.trim() || value.length > 128 || /[^ -~]/.test(value)) return;
  let path = '';
  function row(bits: string, x: number, y: number, height: number) {
    for (const run of bits.matchAll(/1+/g)) {
      const width = run[0].length;
      path += 'M' + (x + run.index!) + ' ' + y + 'h' + width + 'v' + height + 'h-' + width + 'z';
    }
  }
  try {
    if (format === 'qr') {
      const matrix = qrcode(0, 'M');
      matrix.addData(value, 'Byte');
      matrix.make();
      const count = matrix.getModuleCount();
      for (let y = 0; y < count; y++) {
        let bits = '';
        for (let x = 0; x < count; x++) bits += matrix.isDark(y, x) ? '1' : '0';
        row(bits, 4, y + 4, 1);
      }
      return { width: count + 8, height: count + 8, path };
    }
    if (format === 'code-128' && value.length <= 16) {
      const target: { encodings?: { data: string }[] } = {};
      JsBarcode(target, value, { format: 'CODE128', displayValue: false });
      const bits = target.encodings?.map((e) => e.data).join('');
      if (!bits || !/^[01]+$/.test(bits)) return;
      row(bits, 12, 6, 55);
      return { width: bits.length + 24, height: 67, path };
    }
  } catch {
    /* Never log the pass or an encoder error containing it. */
  }
  return undefined;
}

function read(record: unknown, key: unknown) {
  if (
    record &&
    typeof record === 'object' &&
    validCodeField(key) &&
    Object.prototype.hasOwnProperty.call(record, key)
  )
    return (record as Record<string, unknown>)[key];
  return undefined;
}

export function useDisplayCode(node: Display, record: unknown, status: string | undefined, active: boolean) {
  const value = read(record, node.valueField);
  const expiry = read(record, node.expiryField);
  const fallback = read(record, node.fallbackField);
  const [checked, check] = useState(0);
  const time = Math.max(checked, Date.now());
  const validExpiry =
    typeof expiry === 'number' && Number.isSafeInteger(expiry) && expiry > 0 && expiry <= 8640000000000000;
  const busy = status === 'Loading' || status === 'Refreshing';
  const ready = status === 'Ready' || status === '' || status === undefined;
  const expired = validExpiry && expiry <= time;
  const visible = active && ready && validExpiry && !expired;
  useEffect(() => {
    if (!visible || typeof expiry !== 'number') return;
    const timer = setTimeout(() => check(Date.now()), Math.min(expiry - Date.now(), 30000));
    return () => clearTimeout(timer);
  }, [visible, expiry, checked]);
  const graphic = useMemo(
    () => (visible ? encodeCode(node.codeFormat, value) : undefined),
    [visible, node.codeFormat, value]
  );
  const alternative =
    graphic &&
    typeof fallback === 'string' &&
    fallback !== value &&
    fallback.trim() &&
    fallback.length <= 64 &&
    !/[\u0000-\u001f\u007f]/.test(fallback)
      ? fallback
      : undefined;
  const message = busy
    ? 'Loading code…'
    : !active
    ? 'Code hidden'
    : expired
    ? 'Code expired'
    : graphic && typeof expiry === 'number'
    ? 'Expires ' + new Date(expiry).toLocaleString()
    : 'Code unavailable';
  return { graphic, alternative, message, busy };
}
