/**
 * Enterprise Module SDK
 * Schema-driven embeddable runtime for React Native applications
 *
 * @packageDocumentation
 */

// Host Integration Components
export { SDKProvider } from './src/components/SDKProvider';
export { ZoneRenderer } from './src/components/ZoneRenderer';
export { ActionZone } from './src/components/ActionZone';
export { ScreenRenderer } from './src/components/ScreenRenderer';

// Kernel (for advanced use)
export { RuntimeKernel } from './src/kernel/Kernel';
export { useKernel } from './src/kernel/KernelContext';

// Icon system (for host app customization)
export type {SliderValue, MoneyValue, SavedInput, FieldFormat} from './src/schema/field-model';
export {saveInput, displayInput} from './src/schema/field-model';
export type { MapProvider, ForegroundLocation, LocationRequest } from './src/schema/location-picker';
export type { Coordinates, Place } from './src/schema/field-model';
export type { DocumentViewerAdapter, DocumentResolver, DocumentRequest, OpenDocument, PdfProps } from './src/schema/document-viewer';
export type { MediaPlayerAdapter, PlaybackProps } from './src/schema/media-player';
export type { HandoffHandler, HandoffRequest, HandoffStatus, HandoffTarget } from './src/schema/handoff';
export { handoffLabel, handoffTarget } from './src/schema/handoff';
export type { MessagingService, MessageScope, MessageRequest, ThreadMessage, OutgoingMessage, MessageBatch } from './src/schema/messages';
export type { CheckoutProvider, CheckoutRequest, PaymentRequest, PaymentOutcome, PaymentStatus } from './src/schema/checkout';
export type { VerificationMethod, VerificationStatus, VerificationRequest, VerificationHandler } from './src/schema/verification';
export type { SignatureAdapter, SignatureRequest, SignaturePadProps, PrepareSignature } from './src/schema/signature';
export type { AttachmentHandler, AttachmentRequest, PickedAttachment } from './src/schema/attachment';
export { defaultCapabilities as screenCapabilities, compatibilityIssue as screenCompatibilityIssue } from './src/schema/screen-contract';
export { iconRegistry, IconRegistry } from './src/schema/icons';
export { SVGIconProvider } from './src/schema/icons/SVGIconProvider';

// i18n (for host app locale control)
export { setLocale } from './src/i18n';

// Types
export type {
  SDKProviderProps,
  KernelConfig,
  KernelState,
  KernelStatus,
  ZoneConfig,
  ModuleFilter,
  DesignTokens,
} from './src/types';

export type {
  ModuleManifest,
  ModuleSummary,
  ModulePermissions,
} from './src/types';

export type {
  ScreenSchema,
  SchemaNode,
  ActionConfig,
  ActionType,
  DataSourceConfig,
  ValidationRule,
} from './src/types';

export type {
  IntentType,
  Intent,
  IIntentBridge,
} from './src/types';
