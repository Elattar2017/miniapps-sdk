import { sequence } from '../screen-contract';
import type { ActionConfig, RenderContext } from '../../types';

export function emitChange(context: RenderContext, change: ActionConfig | ActionConfig[] | undefined, value: unknown) {
  if (!change) return;
  for (const action of sequence(Array.isArray(change) ? change : [change]))
    context.onAction({ ...action, payload: { ...action.payload, value } });
}
