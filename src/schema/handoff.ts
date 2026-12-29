import { coordinates, type Coordinates } from './field-model';

export type HandoffTarget =
  | { action: 'share_link'; link: string }
  | { action: 'call'; phoneNumber: string }
  | ({ action: 'open_directions' } & Coordinates);

export type HandoffStatus =
  | 'opened'
  | 'cancelled'
  | 'copied'
  | 'unavailable'
  | 'unconfirmed'
  | 'denied'
  | 'invalid';
export type HandoffRequest = HandoffTarget & {
  tenantId: string;
  moduleId: string;
  userId: string;
  screenId: string;
  signal: AbortSignal;
};
export type HandoffHandler = (request: HandoffRequest) => Promise<HandoffStatus>;
type Input = {
  action?: unknown;
  link?: unknown;
  phoneNumber?: unknown;
  latitude?: unknown;
  longitude?: unknown;
};

export function isHandoff(action: unknown): action is HandoffTarget['action'] {
  return action === 'share_link' || action === 'call' || action === 'open_directions';
}
export function handoffTarget(input: Input): HandoffTarget | undefined {
  const { action, phoneNumber, link } = input;
  if (action === 'call' && typeof phoneNumber === 'string' && /^\+[1-9][0-9]{7,14}$/.test(phoneNumber))
    return { action, phoneNumber };
  if (action === 'open_directions') {
    const point = coordinates(input);
    if (point) return { action, ...point };
  }
  if (action === 'share_link' && typeof link === 'string' && link.length <= 2048) {
    const match = /^https:\/\/([a-z0-9.-]+)(?:[/?#][\x21-\x7e]*)?$/i.exec(link);
    if (!match || match[1].length > 253 || /[\\$`<>"{}]|%(?![a-f0-9]{2})|%(?:0a|0d|00)/i.test(link)) return;
    const labels = match[1].split('.');
    if (
      labels.length > 1 &&
      /^[a-z]{2,63}$/i.test(labels[labels.length - 1]) &&
      labels.every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label))
    )
      return { action, link };
  }
  return undefined;
}
export function handoffIssue(step: Record<string, unknown>) {
  const target = handoffTarget(step);
  if (!target)
    return step.action === 'call'
      ? 'Use an international phone number beginning with +'
      : step.action === 'share_link'
      ? 'Use a static HTTPS link with a public domain'
      : 'Use numeric latitude and longitude within geographic bounds';
  if (
    !Object.keys(step).every(
      (key) =>
        Object.prototype.hasOwnProperty.call(target, key) ||
        ['onSuccess', 'onCancel', 'onError'].includes(key)
    )
  )
    return 'Only the destination and handoff callbacks are allowed';
  return undefined;
}
export function handoffLabel(target: HandoffTarget) {
  return target.action === 'call'
    ? target.phoneNumber
    : target.action === 'share_link'
    ? target.link
    : target.latitude + ', ' + target.longitude;
}
export function handoffBranch(status: HandoffStatus) {
  if (status === 'opened') return 'onSuccess';
  if (status === 'cancelled') return 'onCancel';
  if (status === 'copied' || status === 'unconfirmed') return undefined;
  return 'onError';
}
