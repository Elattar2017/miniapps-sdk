import {isHandoff,handoffIssue} from '../src/schema/handoff';
import {checkoutField,validVerificationMethod,verificationField} from '../src/schema/field-model';
import type { ActionConfig, ActionType } from '../src/types/schema.types';

// Use exhaustive keys so adding an SDK action requires a reviewed authoring example.
export const examples = {
  share_link:{link:'https://example.org/help'},
  call:{phoneNumber:'+12025550123'},
  open_directions:{latitude:30.0444,longitude:31.2357},
  checkout: {},
  verify_identity: {challengeMethod:'one_time_code'},
  confirm: { message: 'Continue?' },
  navigate: { screen: 'details', transition: 'slide' },
  go_back: {},
  api_call: { dataSource: 'plans' },
  api_submit: { api: '/__sample__/requests', method: 'POST', bodyTemplate: { topic: '$state.topic' } },
  update_state: { key: 'expanded', value: true },
  emit_intent: { event: 'open_details' },
  validate: { fields: ['contact'] },
  analytics: { event: 'screen_opened' },
  track_screen_view: {},
  track_interaction: { event: 'selected', key: 'plan' },
  show_loading: {},
  hide_loading: {},
  show_toast: { message: 'Updated', toastVariant: 'success' },
  run_action: { ref: 'save' },
  media_pick: { mediaSource: 'photo_library' },
  capture_camera: { cameraId: 'camera' },
} satisfies Record<ActionType, Omit<ActionConfig, 'action'>>;

const required: Partial<Record<ActionType, string>> = {
  verify_identity: 'challengeMethod',
  navigate: 'screen',
  api_call: 'dataSource',
  api_submit: 'api',
  update_state: 'key',
  emit_intent: 'event',
  run_action: 'ref',
  media_pick: 'mediaSource',
  capture_camera: 'cameraId',
};
const callbacks: Partial<Record<ActionType, string[]>> = {
  share_link:['onSuccess','onCancel','onError'],
  call:['onSuccess','onCancel','onError'],
  open_directions:['onSuccess','onCancel','onError'],
  checkout:['onSuccess','onCancel','onError'],
  verify_identity:['onSuccess','onCancel','onError'],
  confirm: ['onSuccess', 'onCancel'],
  validate: ['onValid', 'onInvalid'],
  api_call: ['onSuccess', 'onError'],
  api_submit: ['onSuccess', 'onError'],
  media_pick: ['onSuccess', 'onError'],
  capture_camera: ['onSuccess', 'onError'],
};

export function actionInfo(name: ActionType) {
  return {
    ...(isHandoff(name)?{usage:'Use Contact and directions with handoff.v1. Use static public HTTPS links, international numbers starting with + or numeric coordinates. Require approved host destinations. Only opened continues. Copy and unconfirmed sharing stop. Cancellation uses onCancel, unavailable or invalid uses onError. Never infer delivery from $event.handoffStatus.'}:{}),
    ...(name==='checkout'?{usage:'Use Checkout and result with checkout.v1. The host owns the active order and amount. Supply callbacks only. Only service-confirmed success continues. Handle cancellation and failure separately. Read $event.paymentStatus for feedback.'}:{}),
    ...(name==='verify_identity'?{usage:'Use sign_in, one_time_code or biometric with verification.v1. The host collects credentials. Read $event.verificationStatus only for UI feedback. Only verified resumes the sequence. Route denied, expired and failed to onError and cancelled to onCancel.'}:{}),
    example: { action: name, ...examples[name] },
    ...(name==='update_state' ? {feedbackExample:{action:name,key:'savedItemRemoved',value:true,undoMessage:'Item removed',duration:8000},
      usage:'Only offer undoMessage for direct reversible local scalar changes. Never use it for server writes.'} : {}),
    ...(name==='show_toast' ? {feedbackExample:{action:name,message:'Saved',snackbar:true,duration:6000}} : {}),
    required: isHandoff(name)?Object.keys(examples[name]):required[name] ? [required[name]] : [],
    callbacks: callbacks[name] ?? [],
  };
}

export function verifySteps(
  input: unknown,
  errors: string[],
  path: string,
  screen?: Record<string, unknown>,
) {
  const steps = Array.isArray(input) ? input : [input];
  for (const [i, step] of steps.entries()) {
    const at = path + '[' + i + ']';
    if (!step || typeof step.action !== 'string' || !Object.hasOwn(examples, step.action)) {
      errors.push(at + ' needs a supported action.');
      continue;
    }
    const name = step.action as ActionType;
    if(isHandoff(name)){
      const issue=handoffIssue(step);
      if(issue)errors.push(at+' '+issue);
    }
    if(name==='checkout' && !Object.keys(step).every(checkoutField))
      errors.push(at+' accepts only checkout callbacks.');
    if(name==='verify_identity' && (!validVerificationMethod(step.challengeMethod)||!Object.keys(step).every(verificationField)))
      errors.push(at+' requires a host verification method and callbacks only.');
    const field = required[name];
    if (field && (typeof step[field] !== 'string' || !step[field].trim()))
      errors.push(at + ' requires ' + field);
    if (screen && name === 'run_action' && !Object.hasOwn(screen.actions ?? {}, step.ref))
      errors.push(at + ' references an unknown named action.');
    if (screen && name === 'api_call' && !Object.hasOwn(screen.dataSources ?? {}, step.dataSource))
      errors.push(at + ' references an unknown data source.');
    for (const key of ['onSuccess', 'onError', 'onValid', 'onInvalid', 'onCancel'])
      if (step[key] != null) {
        if (!callbacks[name]?.includes(key)) errors.push(at + ' does not support ' + key);
        verifySteps(step[key], errors, at + '.' + key, screen);
      }
  }
}
