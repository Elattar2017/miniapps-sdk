/** Only a host-configured API origin may receive the subscriber credential. */
export function sameApiOrigin(baseUrl: string, target: string): boolean {
  try {
    const base = new URL(baseUrl);
    const url = new URL(target);
    return /^https?:$/.test(base.protocol) && !!base.origin && base.origin === url.origin;
  } catch {
    return false;
  }
}
