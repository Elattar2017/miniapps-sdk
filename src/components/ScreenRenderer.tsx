/**
 * ScreenRenderer - Renders a single module screen from its schema
 * @module components/ScreenRenderer
 *
 * Fetches the screen schema via ModuleLoader, builds a RenderContext,
 * and passes everything to SchemaInterpreter for rendering.
 *
 * Handles:
 * - Screen loading states
 * - Action dispatch (navigate, go_back, api_call, update_state, emit_intent)
 * - Data source fetching with auth injection
 * - Module-scoped state management via ModuleContext
 * - State persistence via StorageAdapter
 * - DataBus event publication for screen lifecycle and actions
 */

import {useSnackbar,localUndo} from '../schema/feedback';
import { ConfirmationDialog } from '../schema/components/ActionPanel';
import React, { useEffect, useState, useCallback, useRef } from 'react';
import { sameApiOrigin } from '../kernel/network/origin';
import { logger } from '../utils/logger';
import { useKernel, useSDKServices } from '../kernel/KernelContext';
import { useSDK } from './SDKProvider';
import { DEFAULT_DESIGN_TOKENS } from '../constants/defaults';
import { SDKView, SDKText, SDKScrollView, SDKKeyboardAvoidingView, SDKActivityIndicator, SDKTouchableOpacity, getSafeAreaInsets, getDefaultSafeAreaInsets } from '../adapters';
import { AppState, Platform } from 'react-native';
import { checkoutSession, supportsCheckout, type PaymentStatus } from '../schema/checkout';
import { handoffSession } from '../schema/handoff-session';
import { handoffBranch } from '../schema/handoff';
import { verificationSession } from '../schema/verification';
import { inferredCapabilities, sequence, screenRegions } from '../schema/screen-contract';
import { mergeFieldErrors } from '../schema/form-scope';
import { hasRecords, readFailure, useRegionOwners } from '../schema/data-region';
import {inboxSource,confirmsRead} from '../schema/collection';
import {textDestination} from '../schema/screen-contract';
import { submissionErrors,formatError,inputDecimal,validInput,fieldIndex } from '../schema/field-model';
import { ValidationEngine } from '../schema/ValidationEngine';
import { i18n, useTranslation } from '../i18n';
import { ModuleContext } from '../modules/ModuleContext';
import { createStorageAdapter } from '../adapters/StorageAdapter';
import { getNativeModule } from '../adapters/BridgeAdapter';
import type { ScreenSchema, SchemaNode, ActionConfig, RenderContext, DataSourceConfig, DataSourceCachePolicy, IntentType, DesignTokens, MediaResult } from '../types';

const screenLogger = logger.child({ component: 'ScreenRenderer' });

/**
 * Check if a schema tree contains a tab navigator (bottom or top).
 * When present, the outer SDKScrollView must be skipped so the tab bar stays fixed.
 */
function containsTabNavigator(node: SchemaNode | undefined, depth = 0): boolean {
  if (!node || depth > 5) return false;
  if (node.type === 'collection_view' || node.type === 'comparison_list' || node.type === 'bottom_tab_navigator' || node.type === 'top_tab_navigator') return true;
  if (Array.isArray(node.children)) {
    return node.children.some(child => containsTabNavigator(child as SchemaNode, depth + 1));
  }
  return false;
}

/**
 * Merge module-level designTokens (from manifest.designTokens.colors) over
 * host-provided tokens.  Module colors win; everything else stays from host.
 */
function mergeDesignTokens(
  base: DesignTokens,
  moduleColors?: Record<string, string>,
): DesignTokens {
  if (!moduleColors || Object.keys(moduleColors).length === 0) return base;
  return {
    ...base,
    colors: { ...base.colors, ...moduleColors },
  };
}

const TOAST_COLORS = {
  success: { bg: '#DCFCE7', text: '#166534' },
  error: { bg: '#FEE2E2', text: '#991B1B' },
  warning: { bg: '#FEF3C7', text: '#92400E' },
  info: { bg: '#DBEAFE', text: '#1E40AF' },
};

// --- Error screen icons built from View primitives ---

/** Shared outer circle container for all error icons */
function iconCircle(bgColor: string, children: React.ReactNode): React.JSX.Element {
  return React.createElement(
    SDKView,
    { style: { width: 80, height: 80, borderRadius: 40, backgroundColor: bgColor, justifyContent: 'center', alignItems: 'center', marginBottom: 20 } },
    children,
  );
}

/** Network error: disconnected Wi-Fi — three arcs + a small cross */
function networkIcon(): React.JSX.Element {
  return iconCircle('#DBEAFE',
    React.createElement(SDKView, { style: { alignItems: 'center' } },
      // Top arc
      React.createElement(SDKView, { style: { width: 32, height: 16, borderTopLeftRadius: 16, borderTopRightRadius: 16, borderWidth: 3, borderBottomWidth: 0, borderColor: '#3B82F6', marginBottom: 2 } }),
      // Middle arc
      React.createElement(SDKView, { style: { width: 22, height: 11, borderTopLeftRadius: 11, borderTopRightRadius: 11, borderWidth: 3, borderBottomWidth: 0, borderColor: '#3B82F6', marginBottom: 2 } }),
      // Bottom dot
      React.createElement(SDKView, { style: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#3B82F6', marginTop: 2 } }),
      // Slash overlay (diagonal line via rotated thin view)
      React.createElement(SDKView, { style: { position: 'absolute', top: 4, width: 36, height: 3, backgroundColor: '#EF4444', borderRadius: 1.5, transform: [{ rotate: '-45deg' }] } }),
    ),
  );
}

/** Timeout error: clock face with hands */
function timeoutIcon(): React.JSX.Element {
  return iconCircle('#FEF3C7',
    React.createElement(SDKView, { style: { width: 40, height: 40, borderRadius: 20, borderWidth: 3, borderColor: '#D97706', justifyContent: 'center', alignItems: 'center' } },
      // Hour hand (vertical, pointing up)
      React.createElement(SDKView, { style: { position: 'absolute', width: 3, height: 12, backgroundColor: '#D97706', borderRadius: 1.5, bottom: 17 } }),
      // Minute hand (horizontal, pointing right)
      React.createElement(SDKView, { style: { position: 'absolute', width: 10, height: 3, backgroundColor: '#D97706', borderRadius: 1.5, left: 17 } }),
      // Center dot
      React.createElement(SDKView, { style: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: '#D97706' } }),
    ),
  );
}

/** Not-found error: document with question mark */
function notFoundIcon(): React.JSX.Element {
  return iconCircle('#F3F4F6',
    React.createElement(SDKView, { style: { width: 32, height: 40, backgroundColor: '#FFFFFF', borderRadius: 4, borderWidth: 2, borderColor: '#9CA3AF', justifyContent: 'center', alignItems: 'center' } },
      // Folded corner
      React.createElement(SDKView, { style: { position: 'absolute', top: -1, right: -1, width: 10, height: 10, backgroundColor: '#F3F4F6', borderBottomLeftRadius: 2, borderLeftWidth: 2, borderBottomWidth: 2, borderColor: '#9CA3AF' } }),
      // Question mark
      React.createElement(SDKText, { style: { fontSize: 20, fontWeight: '700', color: '#9CA3AF', marginTop: 4 } }, '?'),
    ),
  );
}

/** Server error: warning triangle with exclamation */
function serverErrorIcon(): React.JSX.Element {
  return iconCircle('#FEE2E2',
    React.createElement(SDKView, { style: { alignItems: 'center' } },
      // Triangle (approximated with borders)
      React.createElement(SDKView, { style: { width: 0, height: 0, borderLeftWidth: 22, borderRightWidth: 22, borderBottomWidth: 38, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: '#DC2626', borderRadius: 4 } }),
      // Exclamation mark (positioned over triangle)
      React.createElement(SDKView, { style: { position: 'absolute', top: 12, alignItems: 'center' } },
        React.createElement(SDKView, { style: { width: 3, height: 14, backgroundColor: '#FFFFFF', borderRadius: 1.5, marginBottom: 3 } }),
        React.createElement(SDKView, { style: { width: 4, height: 4, borderRadius: 2, backgroundColor: '#FFFFFF' } }),
      ),
    ),
  );
}

/** Generic error: circle with exclamation */
function genericErrorIcon(): React.JSX.Element {
  return iconCircle('#FEE2E2',
    React.createElement(SDKView, { style: { alignItems: 'center' } },
      React.createElement(SDKView, { style: { width: 4, height: 20, backgroundColor: '#DC2626', borderRadius: 2, marginBottom: 6 } }),
      React.createElement(SDKView, { style: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#DC2626' } }),
    ),
  );
}

/** Categorize an error message into a user-friendly error type with icon */
function categorizeError(message: string): { title: string; description: string; canRetry: boolean; icon: React.JSX.Element } {
  if (message.includes('404')) {
    return {
      title: i18n.t('screen.error.notFound.title'),
      description: i18n.t('screen.error.notFound.description'),
      canRetry: false,
      icon: notFoundIcon(),
    };
  }
  if (message.includes('timed out') || message.includes('timeout') || message.includes('Timeout')) {
    return {
      title: i18n.t('screen.error.timeout.title'),
      description: i18n.t('screen.error.timeout.description'),
      canRetry: true,
      icon: timeoutIcon(),
    };
  }
  if (message.includes('500') || message.includes('502') || message.includes('503')) {
    return {
      title: i18n.t('screen.error.server.title'),
      description: i18n.t('screen.error.server.description'),
      canRetry: true,
      icon: serverErrorIcon(),
    };
  }
  if (/network|fetch|Network|Failed to fetch/i.test(message)) {
    return {
      title: i18n.t('screen.error.network.title'),
      description: i18n.t('screen.error.network.description'),
      canRetry: true,
      icon: networkIcon(),
    };
  }
  return {
    title: i18n.t('screen.error.generic.title'),
    description: i18n.t('screen.error.generic.description'),
    canRetry: true,
    icon: genericErrorIcon(),
  };
}

export interface ScreenRendererProps {
  moduleId: string;
  screenId: string;
  onNavigate: (screenId: string) => void;
  onBack: () => void;
  /** Override header visibility (from zone/host config). Manifest headerMode takes priority. */
  showHeader?: boolean;
}

export function ScreenRenderer({
  moduleId,
  screenId,
  onNavigate,
  onBack,
  showHeader,
}: ScreenRendererProps): React.JSX.Element {
  const { config, kernel } = useKernel();
  const { moduleLoader, moduleRegistry, schemaInterpreter, expressionEngine, assetResolver } = useSDK();
  const { navigator, intentBridge, dataBus, apiProxy, syncEngine: hostSync } = useSDKServices();
  const syncEngine = kernel?.getSyncEngine?.(moduleId) ?? hostSync;
  const { isRTL: i18nIsRTL, locale: i18nLocale } = useTranslation();

  const [linkScreens,setLinkScreens]=useState<readonly string[]>([]);
  const [schema, setSchema] = useState<ScreenSchema | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [data, setData] = useState<Record<string, unknown>>({});
  const restoreConfirmationFocus = useRef<null | (()=>void)>(null);
  const confirmationId = useRef(0);
  const [confirmation, setConfirmation] = useState<{id:number;action:ActionConfig} | null>(null);
  const [uncertain, setUncertain] = useState(false);
  const submission = React.useMemo(() => ({ active: true, held: false }),
    [moduleId, screenId, config.tenantId, config.userId]);
  const reads = React.useMemo(() => new Map<string, number>(), [submission]);
  const {owners,register} = useRegionOwners();
  const acceptedPaths = React.useMemo(()=>new Map<string,string>(),[reads]);
  const [sourceStatus, setSourceStatus] = useState<Record<string, string>>({});
  useEffect(() => {
    submission.active = true;
    setUncertain(false);
    restoreConfirmationFocus.current=null;
    setConfirmation(null);
    setScreenLoading(false);
    return () => { submission.active = false; };
  }, [submission]);
  const [screenLoading, setScreenLoading] = useState(false);
  const [validationErrors, setValidationErrors] = useState<Record<string, string[]>>({});
  const [toast, setToast] = useState<{
    message: string;
    title?: string;
    variant: 'success' | 'error' | 'warning' | 'info';
  } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [moduleDesignColors, setModuleDesignColors] = useState<Record<string, string> | undefined>(undefined);
  const [headerMode, setHeaderMode] = useState<'sdk' | 'host' | 'none'>('sdk');

  // Module state isolation via ModuleContext
  const moduleContext = React.useMemo(
    () => new ModuleContext(config.tenantId, moduleId),
    [config.tenantId, config.userId, moduleId],
  );
  const [moduleState, setModuleState] = useState<Record<string, unknown>>({});
  // Synchronously-updated refs — avoids stale closure when sequential actions
  // read state/data set by a preceding action in the same dispatch cycle.
  const feedbackScope=React.useMemo(()=>({active:true}),[submission,config.authToken]);
  React.useLayoutEffect(()=>{
    feedbackScope.active=true;
    setToast(null);
    if(toastTimerRef.current) clearTimeout(toastTimerRef.current);
    return ()=>{feedbackScope.active=false;};
  },[feedbackScope]);
  const handoff = React.useMemo(handoffSession, [feedbackScope, config.handoff, retryCount]);
  React.useLayoutEffect(() => handoff.cancel, [handoff]);
  const verification = React.useMemo(verificationSession, [feedbackScope, config.verifyIdentity, retryCount]);
  React.useLayoutEffect(() => verification.cancel, [verification]);
  const {notice,show:showSnack,finish:finishSnack,dismiss:dismissSnack}=useSnackbar(feedbackScope,moduleState);
  const signatureKeys=useRef(new Set<string>());
  const moduleStateRef = useRef(moduleState);
  moduleStateRef.current = moduleState;
  const dataRef = useRef(data);
  dataRef.current = data;

  // Accessible only to validation. No expression context, actions, logs or persistence.
  const sensitiveValues = React.useMemo(() => new Map<string, string>(), [moduleContext, screenId, retryCount]);
  useEffect(() => () => sensitiveValues.clear(), [sensitiveValues]);
  const validationEngineRef = useRef(new ValidationEngine());
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [readyScreen, setReadyScreen] = useState<ScreenSchema | null>(null);

  // State persistence via StorageAdapter
  const storage = React.useMemo(() => createStorageAdapter({
    tenantId: config.tenantId, userId: config.userId, moduleId,
    encryptionKey: config.encryptionKey,
    // Never open a previous plaintext file with a new encryption key.
    storageNamespace: config.encryptionKey
      ? 'encrypted-screens:' + (config.storageNamespace ?? '')
      : config.storageNamespace,
  }), [config.tenantId, config.userId, moduleId, config.encryptionKey, config.storageNamespace]);

  const [payment, setPayment] = useState<{owner: object; status: PaymentStatus}>();
  const checkout = React.useMemo(() => {
    if (!schema || !storage.persistent || !supportsCheckout(config.checkout) || !inferredCapabilities(schema).includes('checkout.v1'))
      return undefined;
    const owner = {};
    const session = checkoutSession(config.checkout, {
      moduleId, screenId, tenantId: config.tenantId, userId: config.userId,
    }, storage, status => setPayment({owner, status}));
    return {owner, session};
  }, [config.checkout, feedbackScope, storage, schema, moduleId, screenId, config.tenantId, config.userId]);
  React.useLayoutEffect(() => {
    if (!checkout) return;
    const {session} = checkout;
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') session.resume();
      else session.pause();
    });
    if (!AppState.currentState || AppState.currentState === 'active') session.resume();
    return () => { subscription.remove(); session.dispose(); };
  }, [checkout]);

  useEffect(() => {
    // Restore persisted state on mount
    setModuleState({});
    const savedState = storage.getString('__module_state__');
    if (savedState) {
      try {
        const parsed = JSON.parse(savedState);
        Object.entries(parsed).forEach(([k, v]) => {
          moduleContext.setState(k, v);
        });
        setModuleState(parsed);
      } catch {
        // Ignore corrupt persisted data
      }
    }

    // Persist state on unmount
    return () => {
      const currentState = moduleContext;
      const allKeys = currentState.getAllKeys();
      if (allKeys.length > 0) {
        const stateObj: Record<string, unknown> = {};
        for (const key of allKeys) {
          stateObj[key] = currentState.getState(key);
        }
        const json = JSON.stringify(stateObj);
        storage.setString('__module_state__', json);
      }
    };
  }, [storage, moduleContext]);

  // Fetch the screen schema
  useEffect(() => {
    let cancelled = false;

    async function loadScreen() {
      setLoading(true);
      setError(null);
      setData({});
      acceptedPaths.clear();
      for (const [key,revision] of reads) reads.set(key,revision+1);
      setSourceStatus({});
      setReadyScreen(null);

      // Merge navigation params into moduleContext so data source URL expressions
      // resolve correctly. This avoids the stale-closure issue where the useState
      // moduleState is still {} on the initial render of a newly mounted screen.
      const navParams = navigator.getCurrentRoute()?.params;
      if (navParams) {
        for (const [k, v] of Object.entries(navParams)) {
          moduleContext.setState(k, v);
        }
        setModuleState((prev) => ({ ...prev, ...navParams }));
      }

      try {
        screenLogger.info('Loading screen', { moduleId, screenId });

        // The active instance owns its release even when the catalog refreshes.
        const active = moduleRegistry?.get?.(moduleId);
        const manifest = active?.state === 'active' && active.manifest
          ? active.manifest
          : await moduleLoader.loadManifest(moduleId);
        if (cancelled) return;
        const screenSchema = manifest?.version
          ? await moduleLoader.loadScreen(moduleId, screenId, manifest.version)
          : await moduleLoader.loadScreen(moduleId, screenId);

        if (cancelled) return;

        // Extract module-specific design token colors from manifest
        if (manifest?.designTokens?.colors) {
          setModuleDesignColors(manifest.designTokens.colors);
        }

        // Read navigation config from manifest
        if (manifest?.navigation?.headerMode) {
          setHeaderMode(manifest.navigation.headerMode);
        }

        // Load module i18n string tables if present (namespaced by moduleId)
        if (manifest?.i18n) {
          for (const [locale, strings] of Object.entries(manifest.i18n)) {
            // Prefix each key with moduleId: to prevent cross-module collisions
            const namespacedStrings: Record<string, string> = {};
            for (const [key, value] of Object.entries(strings)) {
              namespacedStrings[`${moduleId}:${key}`] = value;
            }
            i18n.addStrings(locale, namespacedStrings);
          }
        }

        // Configure sync engine from manifest sync config
        if (manifest?.sync?.enabled && syncEngine) {
          let minIntervalMs = 0;
          for (const [collection, collectionConfig] of Object.entries(manifest.sync.collections)) {
            syncEngine.registerCollection(collection);
            if (collectionConfig.syncIntervalMs && collectionConfig.syncIntervalMs > 0) {
              minIntervalMs = minIntervalMs === 0
                ? collectionConfig.syncIntervalMs
                : Math.min(minIntervalMs, collectionConfig.syncIntervalMs);
            }
            screenLogger.debug('Sync collection registered from manifest', {
              moduleId, collection, strategy: collectionConfig.conflictStrategy,
            });
          }
          if (minIntervalMs > 0) {
            syncEngine.start(minIntervalMs);
          }
        }

        // Forget values saved by an older release under now-sensitive keys.
        const { sensitive, formats, bindings, segmentDefaults, quantityDefaults, sliderDefaults } = fieldIndex(screenSchema.body);
        signatureKeys.current=new Set([...formats].filter(([,field])=>field.type==='signature_capture').map(([id])=>bindings.get(id)??id));
        for(const key of signatureKeys.current)sensitive.add(key);
        for (const [key,value] of [...segmentDefaults,...quantityDefaults,...sliderDefaults]) {
          if (moduleContext.getState(key) !== undefined) continue;
          moduleContext.setState(key,value);
          moduleStateRef.current={...moduleStateRef.current,[key]:value};
          setModuleState(prev=>({...prev,[key]:value}));
        }
        if (sensitive.size) {
          const clean: Record<string, unknown> = Object.create(null);
          for (const key of moduleContext.getAllKeys()) {
            if (sensitive.has(key)) moduleContext.setState(key, undefined);
            else clean[key] = moduleContext.getState(key);
          }
          moduleStateRef.current = clean;
          setModuleState(clean);
          storage.setString('__module_state__', JSON.stringify(clean));
        }
        setValidationErrors({});
        setLinkScreens(Array.isArray(manifest?.screens)?[...manifest.screens]:[]);
        setSchema(screenSchema);
        setLoading(false);

        dataBus.publish('sdk:screen:loaded', { moduleId, screenId });

        // Fetch data sources if defined
        if (screenSchema.dataSources) {
          // Build state snapshot from moduleContext (avoids stale closure over moduleState)
          const stateSnapshot: Record<string, unknown> = {};
          for (const key of moduleContext.getAllKeys()) {
            stateSnapshot[key] = moduleContext.getState(key);
          }
          await fetchDataSources(screenSchema.dataSources, stateSnapshot);
        }

        if (!cancelled) setReadyScreen(screenSchema);
      } catch (err: unknown) {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : String(err);
        screenLogger.error('Failed to load screen', { moduleId, screenId, error: message });
        setError(message);
        setLoading(false);
      }
    }

    loadScreen();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moduleId, screenId, moduleLoader, moduleRegistry, moduleContext, retryCount]);

  // Cancel timers on unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Data source cache TTL: 5 minutes
  const DS_CACHE_TTL = 300_000;

  // Fetch data sources for a screen with auth injection and optional caching
  async function fetchDataSources(
    dataSources: Record<string, DataSourceConfig | { api: string; method: string }>,
    stateSnapshot?: Record<string, unknown>,
    refresh = false,
  ): Promise<boolean | undefined> {
    let success = true;
    const effectiveState = stateSnapshot ?? moduleState;

    for (const [key, ds] of Object.entries(dataSources)) {
      const revision = (reads.get(key) ?? 0) + 1;
      reads.set(key, revision);
      const current = () => submission.active && reads.get(key) === revision;
      const status = (value: string) => {
        if (current()) setSourceStatus(prev => ({ ...prev, [key]: value }));
      };
      let path = '';
      let retained = false;
      const accept = (value: unknown) => {
        if (!current()) return false;
        acceptedPaths.set(key,path);
        dataRef.current = { ...dataRef.current, [key]: value };
        setData(dataRef.current);
        status(hasRecords(value) ? '' : 'Empty');
        return true;
      };
      try {
        const resolvedApi = ds.api.includes('${')
          ? expressionEngine.resolveExpressions(ds.api, { state: effectiveState, data:dataRef.current })
          : ds.api;
        path = resolvedApi;
        retained = ds.method === 'GET' && acceptedPaths.get(key) === path && hasRecords(dataRef.current[key]);
        status(retained ? 'Refreshing' : 'Loading');
        // Check if this data source uses sync-on-load
        const dsTypedSync = ds as DataSourceConfig;
        if (dsTypedSync.sync?.syncOnLoad && dsTypedSync.sync.collection && syncEngine) {
          const collection = dsTypedSync.sync.collection;
          const result = await syncEngine.sync(collection);
          const local = syncEngine.getCollectionData(collection);
          if (local.length || !result.errors) {
            if (!accept(local)) return undefined;
            continue;
          }
          screenLogger.warn('Sync unavailable and collection empty. Trying data source.', { key, collection });
        }

        const isAbsoluteUrl = resolvedApi.startsWith('http://') || resolvedApi.startsWith('https://');
        const url = isAbsoluteUrl ? resolvedApi : `${config.apiBaseUrl}${resolvedApi}`;
        const cacheKey = ds.method === 'GET' && !dsTypedSync.body && !dsTypedSync.transform
          ? `__ds_cache__:${url}`
          : '__ds_cache__:' + JSON.stringify([ds.method, url, dsTypedSync.body, dsTypedSync.transform]);
        const policy: DataSourceCachePolicy = ('cachePolicy' in ds && ds.cachePolicy) ? ds.cachePolicy : 'cache-first';

        // Check cache for cache-first policy
        if (!refresh && policy === 'cache-first') {
          const cached = storage.getString(cacheKey);
          if (cached) {
            try {
              const parsed = JSON.parse(cached) as { data: unknown; timestamp: number };
              const effectiveTTL = ('cache' in ds && (ds as DataSourceConfig).cache?.ttl)
                ? (ds as DataSourceConfig).cache!.ttl * 1000
                : DS_CACHE_TTL;
              if (parsed.timestamp + effectiveTTL > Date.now()) {
                if (!accept(parsed.data)) return undefined;
                continue;
              }
            } catch {
              // Corrupt cache, proceed to fetch
            }
          }
        }

        if (ds.method === 'GET' && config.isOffline?.() === true) {
          if (!current()) return undefined;
          success = false;
          status(readFailure(true,retained));
          continue;
        }
        // Skip fetch only for cache-first with fresh cache (handled above)
        // For no-cache and network-first, always fetch
        // Helper: apply transform expression to fetched data if defined
        const applyTransform = (rawData: unknown): unknown => {
          const dsTyped = ds as DataSourceConfig;
          if (dsTyped.transform) {
            try {
              return expressionEngine.evaluate(dsTyped.transform, { data: rawData });
            } catch (err: unknown) {
              screenLogger.warn('Data source transform failed', {
                key,
                transform: dsTyped.transform,
                error: err instanceof Error ? err.message : String(err),
              });
              return rawData;
            }
          }
          return rawData;
        };

        if (apiProxy) {
          // Use APIProxy for all requests (auth injection, retries, telemetry)
          // Absolute URLs use requestAbsolute() to skip baseUrl prepending
          const proxyResponse = isAbsoluteUrl
            ? await apiProxy.requestAbsolute(resolvedApi, { moduleId,
                method: ds.method,
                ...('body' in ds && ds.body ? { body: ds.body } : {}),
              })
            : await apiProxy.request(resolvedApi, { moduleId,
                method: ds.method,
                ...('body' in ds && ds.body ? { body: ds.body } : {}),
              });
          if (proxyResponse.ok) {
            const transformed = applyTransform(proxyResponse.data);
            if (!accept(transformed)) return undefined;

            // Update cache (except for no-cache policy)
            if (policy !== 'no-cache') {
              storage.setString(cacheKey, JSON.stringify({ data: transformed, timestamp: Date.now() }));
            }
          } else {
            if (!current()) return undefined;
            success = false;
            status(readFailure(false,retained));
            screenLogger.warn('Data source response not ok', {
              key, status: proxyResponse.status, api: resolvedApi,
            });
          }
        } else {
          // Fallback to raw fetch (for backwards compatibility)
          const fetchOptions: RequestInit = {
            method: ds.method,
            headers: {
              Accept: 'application/json',
              ...(sameApiOrigin(config.apiBaseUrl, url) ? { Authorization: `Bearer ${config.authToken}` } : {}),
            },
          };
          if ('body' in ds && ds.body && ds.method !== 'GET') {
            fetchOptions.headers = { ...fetchOptions.headers as Record<string, string>, 'Content-Type': 'application/json' };
            fetchOptions.body = JSON.stringify(ds.body);
          }
          const response = await fetch(url, fetchOptions);
          if (response.ok) {
            const result = await response.json();
            const transformed = applyTransform(result);
            if (!accept(transformed)) return undefined;

            // Update cache (except for no-cache policy)
            if (policy !== 'no-cache') {
              storage.setString(cacheKey, JSON.stringify({ data: transformed, timestamp: Date.now() }));
            }
          } else {
            if (!current()) return undefined;
            success = false;
            status(readFailure(false,retained));
          }
        }
      } catch (err: unknown) {
        if (!current()) return undefined;
        success = false;
        status(readFailure((err as {code?:string} | null)?.code === 'OFFLINE',retained));
        screenLogger.warn('Failed to fetch data source', {
          key,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
    return success;
  }

  // Handle action dispatch from schema components
  const handleAction = useCallback(
    (action: ActionConfig | ActionConfig[]) => {
      // Handle array of actions (e.g. onChange: [update_state, api_call])
      if (Array.isArray(action)) {
        for (const a of sequence(action)) handleAction(a);
        return;
      }
      // Helper: execute one or many actions in sequence
      const executeActions = (actions: ActionConfig | ActionConfig[]) => {
        handleAction(actions);
      };

      dataBus.publish('sdk:action:dispatched', { moduleId, screenId, action: action.action });

      switch (action.action) {
        case 'share_link':
        case 'call':
        case 'open_directions': {
          if (!submission.active || !feedbackScope.active) break;
          void handoff.start(config.handoff, {
            tenantId:config.tenantId, userId:config.userId, moduleId, screenId,
          }, action, handoffStatus => {
            if(!submission.active||!feedbackScope.active)return;
            const branch=handoffBranch(handoffStatus);
            const next=branch && action[branch];
            if(next)handleAction((Array.isArray(next)?next:[next]).map(step=>({
              ...step,payload:{handoffStatus},
            })));
            else if(handoffStatus==='copied')showSnack(i18nIsRTL?'تم النسخ':'Copied',3000);
            else if(handoffStatus==='unconfirmed')showSnack(i18nIsRTL?'لم يتم تأكيد المشاركة':'Sharing not confirmed',3000);
            else if(branch==='onError')showSnack(i18nIsRTL?'الإجراء غير متاح':'Action unavailable',3000);
          });
          break;
        }
        case 'checkout': {
          if (!submission.active || !feedbackScope.active || !checkout) break;
          checkout.session.start(paymentStatus => {
            if (!submission.active || !feedbackScope.active) return;
            const next = paymentStatus === 'success' ? action.onSuccess :
              paymentStatus === 'cancelled' ? action.onCancel : action.onError;
            if (next) handleAction((Array.isArray(next) ? next : [next]).map(step => ({
              ...step, payload: { paymentStatus },
            })));
          });
          break;
        }
        case 'verify_identity': {
          if (!submission.active || !feedbackScope.active) break;
          verification.start(config.verifyIdentity, {
            tenantId: config.tenantId, userId: config.userId, moduleId, screenId,
          }, action.challengeMethod, verificationStatus => {
            if (!submission.active || !feedbackScope.active) return;
            const next = verificationStatus === 'verified' ? action.onSuccess :
              verificationStatus === 'cancelled' ? action.onCancel : action.onError;
            if (next) handleAction((Array.isArray(next) ? next : [next]).map(step => ({
              ...step, payload: { verificationStatus },
            })));
          });
          break;
        }
        case 'navigate':
          if (action.screen) {
            // Resolve $event expressions in params when payload is present (e.g. onChartPress, table onPress)
            let resolvedParams = action.params;
            if (action.payload) {
              if (action.params) {
                resolvedParams = expressionEngine.resolveObjectExpressions(
                  action.params,
                  { data: dataRef.current, state: moduleStateRef.current, user: { id: config.userId, tenantId: config.tenantId }, event: action.payload },
                );
              } else {
                // No explicit params — auto-forward payload as params
                resolvedParams = action.payload;
              }
            }
            // Merge navigate params into module state so the target screen can access them
            if (resolvedParams) {
              for (const [k, v] of Object.entries(resolvedParams)) {
                moduleContext.setState(k, v);
              }
              moduleStateRef.current = { ...moduleStateRef.current, ...resolvedParams };
              setModuleState((prev) => ({ ...prev, ...resolvedParams }));
            }
            // Push to navigator (ZoneRenderer re-renders via listener)
            navigator.navigate({ moduleId, screenId: action.screen, params: resolvedParams, transition: action.transition });
          }
          break;

        case 'go_back': {
          const wentBack = navigator.goBack();
          if (!wentBack) {
            // No internal history — tell host to navigate back
            onBack();
          }
          // If wentBack is true, navigator state change triggers ZoneRenderer re-render
          break;
        }

        case 'update_state':
          if (action.key && submission.active && feedbackScope.active) {
            // Always resolve expressions in the value ($data, $state, $event, etc.)
            let resolvedValue = action.value;
            if (typeof resolvedValue === 'string' && expressionEngine.isExpression(resolvedValue)) {
              const exprCtx: Record<string, unknown> = {
                data: dataRef.current, state: moduleStateRef.current,
                user: { id: config.userId, tenantId: config.tenantId },
              };
              if (action.payload) exprCtx.event = action.payload;
              resolvedValue = expressionEngine.evaluate(resolvedValue, exprCtx);
            }

            // Toggle array mode: add/remove value from array stored at key
            // Usage: { action: "update_state", key: "selectedItems", value: "$item.id", mode: "toggle_array" }
            if ((action as unknown as Record<string, unknown>).mode === 'toggle_array') {
              const currentArr = Array.isArray(moduleStateRef.current[action.key!])
                ? [...(moduleStateRef.current[action.key!] as unknown[])]
                : [];
              const idx = currentArr.indexOf(resolvedValue);
              if (idx >= 0) {
                currentArr.splice(idx, 1);
              } else {
                currentArr.push(resolvedValue);
              }
              resolvedValue = currentArr;
            }

            // Update ref synchronously so subsequent actions in the same cycle see it
            const key=action.key;
            const before=moduleStateRef.current;
            const next={...before,[key]:resolvedValue};
            moduleStateRef.current=next;
            moduleContext.setState(key,resolvedValue);
            if(!action.undoMessage) setModuleState(prev=>({...prev,[key]:resolvedValue}));
            else {
              setModuleState(next);
              const undo=localUndo(key,before,next,()=>moduleStateRef.current,restored=>{
                if(Object.prototype.hasOwnProperty.call(restored,key)) moduleContext.setState(key,restored[key]);
                else delete moduleContext.createStateProxy()[key];
                moduleStateRef.current=restored;
                setModuleState(restored);
              });
              if(undo) {
                setToast(null);
                showSnack(action.undoMessage,action.duration,undo,next);
              }
            }
          }
          break;

        case 'confirm':
          setConfirmation({id:++confirmationId.current,action});
          break;

        case 'api_call':
          if (!action.dataSource || !schema?.dataSources?.[action.dataSource]) {
            if (action.onError) executeActions(action.onError);
          } else {
            const ds = schema.dataSources[action.dataSource];
            // Use moduleStateRef.current (synchronously updated) instead of stale moduleState
            const complete = (ok?: boolean) => {
              if (!submission.active || ok === undefined) return;
              const callbacks = ok ? action.onSuccess : action.onError;
              if (callbacks) executeActions(callbacks);
            };
            const apiCallState = { ...moduleStateRef.current };
            if (action.params) {
              const resolvedParams = expressionEngine.resolveObjectExpressions(
                typeof action.params === 'string' ? JSON.parse(action.params) : action.params,
                { data: dataRef.current, state: apiCallState, user: { id: config.userId, tenantId: config.tenantId } },
              );
              const paramStr = new URLSearchParams(
                Object.entries(resolvedParams).map(([k, v]) => [k, String(v)]),
              ).toString();
              const apiWithParams = ds.api.includes('?') ? `${ds.api}&${paramStr}` : `${ds.api}?${paramStr}`;
              fetchDataSources({ [action.dataSource]: { ...ds, api: apiWithParams } }, apiCallState).then(complete);
            } else {
              fetchDataSources({ [action.dataSource]: ds }, apiCallState).then(complete);
            }
          }
          break;

        case 'api_submit': {
          const errors=submissionErrors(schema?.body,action.bodyTemplate,moduleStateRef.current,i18nLocale,dataRef.current);
          if(Object.keys(errors).length){
            setValidationErrors(previous=>({...previous,...errors}));
            break;
          }
          if (!action.api) {
            screenLogger.warn('api_submit action missing api path', { moduleId });
            if (action.onError) executeActions(action.onError);
            break;
          }

          const submitMethod = action.method ?? 'POST';

          // Resolve $state/$data/$event expressions in API URL (e.g. "/usage/day/${$state.selectedDay}")
          const exprCtx: Record<string, unknown> = { data: dataRef.current, state: moduleStateRef.current, user: { id: config.userId, tenantId: config.tenantId } };
          if (action.payload) exprCtx.event = action.payload;
          let resolvedApi = action.api;
          if (expressionEngine.isExpression(resolvedApi)) {
            resolvedApi = expressionEngine.resolveExpressions(resolvedApi, exprCtx);
          }

          // Resolve body template expressions (includes $event when payload present)
          let resolvedBody: Record<string, unknown> = {};
          if (action.bodyTemplate) {
            resolvedBody = expressionEngine.resolveObjectExpressions(action.bodyTemplate, exprCtx);
          }

          if (submission.held || !submission.active) break;
          submission.held = true;
          // Execute the API call
          (async () => {
            try {
              setScreenLoading(true);
              dataBus.publish('sdk:api:submit', { moduleId, screenId, api: resolvedApi, method: submitMethod });

              const isAbsoluteApi = resolvedApi.startsWith('http://') || resolvedApi.startsWith('https://');
              let response: { ok: boolean; status: number; data: unknown };

              if (apiProxy) {
                response = isAbsoluteApi
                  ? await apiProxy.requestAbsolute(resolvedApi, { moduleId,
                      method: submitMethod,
                      body: resolvedBody,
                    })
                  : await apiProxy.request(resolvedApi, { moduleId,
                      method: submitMethod,
                      body: resolvedBody,
                    });
              } else {
                const fetchUrl = isAbsoluteApi ? resolvedApi : `${config.apiBaseUrl}${resolvedApi}`;
                // Fallback to raw fetch when apiProxy is not available
                const fetchOptions: RequestInit = {
                  method: submitMethod,
                  headers: {
                    Accept: 'application/json',
                    ...(sameApiOrigin(config.apiBaseUrl, fetchUrl) ? { Authorization: `Bearer ${config.authToken}` } : {}),
                  },
                };
                if (resolvedBody && Object.keys(resolvedBody).length > 0 && submitMethod !== 'GET') {
                  fetchOptions.headers = { ...fetchOptions.headers as Record<string, string>, 'Content-Type': 'application/json' };
                  fetchOptions.body = JSON.stringify(resolvedBody);
                }
                const rawResponse = await fetch(fetchUrl, fetchOptions);
                let data: unknown = null;
                try { data = await rawResponse.json(); } catch { /* non-JSON response */ }
                response = { ok: rawResponse.ok, status: rawResponse.status, data };
              }

              if (!submission.active) return;
              const pending = submitMethod !== 'GET' && [408, 502, 503, 504].includes(response.status);
              submission.held = pending;
              setUncertain(pending);
              setScreenLoading(false);

              // Store response data only on success (error responses should not pollute $data)
              const storeKey = action.responseKey ?? action.dataSource;

              const inbox=storeKey && inboxSource(schema?.body,storeKey);
              if (response.ok && (!inbox || confirmsRead(response.data,resolvedBody.id))) {
                if (inbox && storeKey) {
                  reads.set(storeKey,(reads.get(storeKey)??0)+1);
                  setSourceStatus(prev=>({...prev,[storeKey]:'Ready'}));
                }
                if (storeKey) {
                  dataRef.current = { ...dataRef.current, [storeKey]: response.data };
                  setData((prev) => ({ ...prev, [storeKey]: response.data }));
                }

                // Track change for sync if configured
                if (action.sync?.trackChanges && action.sync.collection && syncEngine) {
                  const responseData = response.data as Record<string, unknown> | null;
                  const entryId = (responseData?.id as string) ?? `${Date.now()}`;
                  syncEngine.trackChange(action.sync.collection, entryId, {
                    ...resolvedBody,
                    ...(responseData ?? {}),
                  });
                  screenLogger.debug('Tracked change for sync', {
                    collection: action.sync.collection, entryId,
                  });
                }

                // Execute onSuccess action(s)
                if (action.onSuccess) {
                  executeActions(action.onSuccess);
                }

                screenLogger.info('api_submit succeeded', { moduleId, api: resolvedApi, status: response.status });
              } else {
                // Never replay rejected or indeterminate writes through offline sync.
                if (action.onError) executeActions(action.onError);
                screenLogger.warn('api_submit failed', { moduleId, status: response.status });
              }
            } catch {
              if (!submission.active) return;
              setScreenLoading(false);
              submission.held = submitMethod !== 'GET';
              setUncertain(submission.held);
              screenLogger.error('api_submit could not be confirmed', { moduleId });
              if (action.onError) executeActions(action.onError);
            }
          })();
          break;
        }

        case 'emit_intent':
          if (action.event) {
            intentBridge.emit({
              type: action.event as IntentType,
              payload: action.payload ?? {},
              source: 'sdk',
              timestamp: Date.now(),
            }).catch((err: unknown) => {
              screenLogger.error('Intent emission failed', {
                event: action.event,
                error: err instanceof Error ? err.message : String(err),
              });
            });
          }
          break;

        case 'validate': {
          const rules = schema?.validation ?? {};
          const { sensitive, bindings, formats } = fieldIndex(schema?.body,moduleStateRef.current,dataRef.current);
          const fieldsToValidate = action.fields ?? Array.from(new Set([...Object.keys(rules), ...formats.keys()]));
          const newErrors: Record<string, string[]> = {};
          let allValid = true;
          for (const fieldId of fieldsToValidate) {
            const key = bindings.get(fieldId) ?? fieldId;
            const fieldValue = sensitive.has(key) ? sensitiveValues.get(key) : moduleStateRef.current[key];
            const format=formats.get(fieldId);
            if(format && !validInput(format,fieldValue)){
              newErrors[fieldId]=[formatError(format,i18nLocale)];
              allValid=false;
              continue;
            }
            const fieldRules=rules[fieldId];
            if(!Array.isArray(fieldRules)) continue;
            const result = validationEngineRef.current.validate(format?inputDecimal(format,fieldValue):fieldValue,fieldRules);
          if (!result.valid) {
              newErrors[fieldId] = result.errors;
              allValid = false;
            }
          }

          setValidationErrors(prev => mergeFieldErrors(prev,action.fields,newErrors));

          if (allValid) {
            // Execute onValid callback(s) — the primary chaining mechanism
            if (action.onValid) {
              executeActions(action.onValid);
            }
            // Legacy: navigate directly if screen is set (backward compatible)
            else if (action.screen) {
              navigator.navigate({ moduleId, screenId: action.screen });
            }
          } else {
            // Execute onInvalid callback(s) — e.g. show_toast with error
            if (action.onInvalid) {
              executeActions(action.onInvalid);
            }
          }
          break;
        }

        case 'show_loading':
          setScreenLoading(true);
          break;

        case 'hide_loading':
          setScreenLoading(false);
          break;

        case 'track_screen_view':
          dataBus.publish('sdk:analytics:screen_view', { moduleId, screenId, timestamp: Date.now() });
          screenLogger.debug('Screen view tracked', { moduleId, screenId });
          break;

        case 'track_interaction':
          dataBus.publish('sdk:analytics:interaction', {
            moduleId, screenId,
            action: action.event ?? 'unknown',
            elementId: action.key,
            timestamp: Date.now(),
          });
          screenLogger.debug('Interaction tracked', { moduleId, screenId, event: action.event });
          break;

        case 'analytics':
          screenLogger.info('Analytics event', {
            event: action.event,
            payload: action.payload,
          });
          break;

        case 'run_action': {
          // Named action sequences: look up schema.actions[ref] and execute each
          const ref = action.ref;
          if (!ref) {
            screenLogger.warn('run_action missing ref', { moduleId });
            break;
          }
          const actionSequence = schema?.actions?.[ref];
          if (!actionSequence) {
            screenLogger.warn('run_action ref not found', { moduleId, ref });
            break;
          }
          handleAction(actionSequence.map(item => action.payload ? { ...item, payload: action.payload } : item));
          break;
        }

        case 'show_toast': {
          if(!submission.active || !feedbackScope.active) break;
          const toastMessage = action.message ?? '';
          if (!toastMessage) {
            screenLogger.warn('show_toast missing message', { moduleId });
            break;
          }
          // Build expression context with $t for i18n support in toast messages
          const toastExprCtx: Record<string, unknown> = {
            data: dataRef.current, state: moduleStateRef.current, user: { id: config.userId, tenantId: config.tenantId },
            $t: (key: string) => {
              if (moduleId) {
                const namespaced = `${moduleId}:${key}`;
                const result = i18n.t(namespaced);
                if (result !== namespaced) return result;
              }
              return i18n.t(key);
            },
          };
          let resolvedMessage = toastMessage;
          if (expressionEngine.isExpression(toastMessage)) {
            resolvedMessage = expressionEngine.resolveExpressions(toastMessage, toastExprCtx);
          }
          let resolvedTitle = action.title;
          if (resolvedTitle && expressionEngine.isExpression(resolvedTitle)) {
            resolvedTitle = expressionEngine.resolveExpressions(resolvedTitle, toastExprCtx);
          }

          if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
          if(action.snackbar) {
            setToast(null);
            showSnack([resolvedTitle,resolvedMessage].filter(Boolean).join(' · '),action.duration);
            dataBus.publish('sdk:toast:shown',{moduleId,screenId,variant:action.toastVariant ?? 'info'});
            break;
          }
          dismissSnack();
          const toastDuration = action.duration ?? 3000;
          setToast({
            message: resolvedMessage,
            title: resolvedTitle,
            variant: action.toastVariant ?? 'info',
          });
          toastTimerRef.current = setTimeout(() => setToast(null), toastDuration);
          dataBus.publish('sdk:toast:shown', { moduleId, screenId, variant: action.toastVariant ?? 'info' });
          break;
        }

        case 'media_pick': {
          if (!action.mediaSource) {
            screenLogger.warn('media_pick action missing mediaSource', { moduleId });
            break;
          }
          (async () => {
            try {
              dataBus.publish('sdk:media:request', { moduleId, screenId, source: action.mediaSource });
              const mediaModule = getNativeModule('MediaModule');

              // Request permissions based on source
              if (action.mediaSource === 'camera' || action.mediaSource === 'camera_or_library') {
                const camPerm = await mediaModule.requestCameraPermission();
                if (camPerm !== 'granted') {
                  screenLogger.warn('Camera permission denied', { moduleId });
                  if (action.onError) executeActions(action.onError);
                  return;
                }
              }
              if (action.mediaSource === 'photo_library' || action.mediaSource === 'camera_or_library') {
                const libPerm = await mediaModule.requestLibraryPermission();
                if (libPerm !== 'granted') {
                  screenLogger.warn('Photo library permission denied', { moduleId });
                  if (action.onError) executeActions(action.onError);
                  return;
                }
              }

              // Build options from action config
              const options = {
                accept: action.mediaAccept ?? 'image/*',
                maxSize: action.mediaMaxSize,
                maxDimension: action.mediaMaxDimension,
                quality: action.mediaQuality ?? 0.8,
                includeBase64: action.mediaIncludeBase64 ?? false,
                multiple: action.mediaMultiple ?? false,
                maxCount: action.mediaMaxCount ?? 10,
                storage: action.mediaStorage ?? { location: 'temp', persist: false },
              };

              // Invoke native module
              const resultStr = action.mediaSource === 'camera'
                ? await mediaModule.captureImage(JSON.stringify(options))
                : await mediaModule.pickFromLibrary(JSON.stringify(options));
              const result: MediaResult | MediaResult[] = JSON.parse(resultStr);

              // Store in state
              const storeKey = action.responseKey ?? 'mediaPick';
              moduleStateRef.current = { ...moduleStateRef.current, [storeKey]: result };
              moduleContext.setState(storeKey, result);
              setModuleState(prev => ({ ...prev, [storeKey]: result }));

              dataBus.publish('sdk:media:captured', { moduleId, source: action.mediaSource });
              if (action.onSuccess) executeActions(action.onSuccess);
            } catch (err: unknown) {
              screenLogger.error('media_pick error', { moduleId, error: err instanceof Error ? err.message : String(err) });
              if (action.onError) executeActions(action.onError);
            }
          })();
          break;
        }

        case 'capture_camera': {
          if (!action.cameraId) {
            screenLogger.warn('capture_camera action missing cameraId', { moduleId });
            break;
          }
          (async () => {
            try {
              dataBus.publish('sdk:media:request', { moduleId, screenId, source: 'camera_view' });
              const mediaModule = getNativeModule('MediaModule');

              const options = {
                quality: action.mediaQuality ?? 0.8,
                maxDimension: action.mediaMaxDimension,
                includeBase64: action.mediaIncludeBase64 ?? false,
                storage: action.mediaStorage ?? { location: 'temp', persist: false },
              };

              const resultStr = await mediaModule.captureFromView(action.cameraId!, JSON.stringify(options));
              const result: MediaResult = JSON.parse(resultStr);

              const storeKey = action.responseKey ?? 'cameraCapture';
              moduleStateRef.current = { ...moduleStateRef.current, [storeKey]: result };
              moduleContext.setState(storeKey, result);
              setModuleState(prev => ({ ...prev, [storeKey]: result }));

              dataBus.publish('sdk:media:captured', { moduleId, source: 'camera_view' });
              if (action.onSuccess) executeActions(action.onSuccess);
            } catch (err: unknown) {
              screenLogger.error('capture_camera error', { moduleId, error: err instanceof Error ? err.message : String(err) });
              if (action.onError) executeActions(action.onError);
            }
          })();
          break;
        }

        default:
          screenLogger.warn('Unhandled action type', { action: action.action });
      }
    },
    [handoff, i18nIsRTL, checkout, verification, i18nLocale, submission, feedbackScope, showSnack, dismissSnack, moduleId, screenId, schema, config, sensitiveValues, moduleState, moduleContext, syncEngine, storage, onNavigate, onBack, navigator, intentBridge, dataBus, apiProxy, expressionEngine],
  );

  // Wait for the render that owns the loaded schema. Initial closures cannot see
  // its validation, named actions or data source definitions.
  useEffect(() => {
    if (!readyScreen || readyScreen !== schema) return;
    setReadyScreen(null);
    if (readyScreen.onLoad?.length) handleAction(readyScreen.onLoad);
  }, [readyScreen, schema, handleAction]);

  // Handle state changes from input components
  const handleStateChange = useCallback((key: string, value: unknown) => {
    if(!signatureKeys.current.has(key))moduleContext.setState(key, value);
    moduleStateRef.current = { ...moduleStateRef.current, [key]: value };
    setModuleState((prev) => ({ ...prev, [key]: value }));
  }, [moduleContext]);

  // Emit screen change info to host app (for host-controlled headers)
  const resolvedTitleRef = useRef('');
  useEffect(() => {
    if (schema && config.onScreenChange) {
      // Resolve title for emission — uses the same logic as render-time title resolution
      let emitTitle = schema.header?.title ?? schema.title ?? '';
      if (expressionEngine.isExpression(emitTitle)) {
        const titleCtx: Record<string, unknown> = {
          data,
          state: moduleState,
          user: { id: config.userId, tenantId: config.tenantId },
          $t: (key: string) => {
            const namespaced = `${moduleId}:${key}`;
            const result = i18n.t(namespaced);
            if (result !== namespaced) return result;
            return i18n.t(key);
          },
        };
        if (emitTitle.includes('${')) {
          emitTitle = expressionEngine.resolveExpressions(emitTitle, titleCtx);
        } else {
          try {
            const result = expressionEngine.evaluate(emitTitle, titleCtx);
            emitTitle = result == null ? '' : String(result);
          } catch { /* keep original */ }
        }
      }
      resolvedTitleRef.current = emitTitle;
      config.onScreenChange({
        moduleId,
        screenId,
        title: emitTitle,
        canGoBack: navigator.canGoBack(),
      });
    }
  }, [moduleId, screenId, schema, data, moduleState, config, navigator, expressionEngine]);

  // Loading state
  if (loading) {
    return React.createElement(
      SDKView,
      { style: { flex: 1, justifyContent: 'center', alignItems: 'center' } },
      React.createElement(SDKActivityIndicator, { size: 'large' }),
    );
  }

  // Compute design tokens early so the error screen can use them
  const baseTokens = config.designTokens ?? DEFAULT_DESIGN_TOKENS;
  const designTokens = mergeDesignTokens(baseTokens, moduleDesignColors);

  // Error state
  if (error || !schema) {
    const errorInfo = categorizeError(error ?? '');
    const primaryColor = designTokens?.colors?.primary ?? '#6366F1';

    return React.createElement(
      SDKView,
      { style: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32, backgroundColor: '#FAFAFA' } },
      // Icon
      errorInfo.icon,
      // Title
      React.createElement(
        SDKText,
        { style: { fontSize: 18, fontWeight: '600', color: '#1F2937', textAlign: 'center', marginBottom: 8 } },
        errorInfo.title,
      ),
      // Description
      React.createElement(
        SDKText,
        { style: { fontSize: 14, color: '#6B7280', textAlign: 'center', lineHeight: 20, marginBottom: 32, paddingHorizontal: 16 } },
        errorInfo.description,
      ),
      // Retry button (only for retryable errors)
      errorInfo.canRetry
        ? React.createElement(
            SDKTouchableOpacity,
            {
              onPress: () => { setError(null); setRetryCount((c) => c + 1); },
              style: {
                paddingHorizontal: 32, paddingVertical: 12,
                backgroundColor: primaryColor,
                borderRadius: 8, marginBottom: 12,
              },
            },
            React.createElement(SDKText, { style: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' } }, i18n.t('screen.action.retry')),
          )
        : null,
      // Go Back button
      React.createElement(
        SDKTouchableOpacity,
        { onPress: onBack, style: { paddingHorizontal: 24, paddingVertical: 12 } },
        React.createElement(SDKText, { style: { color: primaryColor, fontSize: 14, fontWeight: '500' } }, i18n.t('screen.action.goBack')),
      ),
    );
  }
  const renderContext: RenderContext = {
    tenantId: config.tenantId,
    moduleId,
    screenId,
    data,
    state: moduleState,
    user: {
      id: config.userId,
      tenantId: config.tenantId,
    },
    designTokens,
    sourceStatus,
    registerRegion:register,
    reloadSource:key=>{
      const ds = schema.dataSources?.[key];
      if (ds?.method === 'GET' && sourceStatus[key] !== 'Loading' && sourceStatus[key] !== 'Refreshing')
        void fetchDataSources({[key]:ds},moduleStateRef.current,true);
    },
    submitBlocked: screenLoading || uncertain,
    mapProvider:config.mapProvider,
    requestForegroundLocation:config.requestForegroundLocation,
    documentViewer:config.documentViewer,
    mediaPlayer:config.mediaPlayer,
    paymentStatus: checkout ? (payment && payment.owner===checkout.owner ? payment.status : 'checking') : 'unavailable',
    refreshPayment: checkout?.session.refresh,
    messaging:config.messaging,
    signatureCapture:config.signatureCapture,
    attachmentHandler:config.attachmentHandler,
    resolveTextLink:name=>{
      const targetScreenId=textDestination(name,schema.actions,linkScreens);
      if(!targetScreenId) return;
      try {
        if(config.allowTextLink && config.allowTextLink({moduleId,screenId,targetScreenId})!==true) return;
        return targetScreenId;
      } catch {return;}
    },
    onAction: handleAction,
    rememberConfirmationFocus:restore=>{restoreConfirmationFocus.current=restore;},
    onStateChange: handleStateChange,
    onSensitiveChange: (key, value) => { sensitiveValues.set(key, value); },
    validationRules: schema.validation,
    validationErrors,
    isRTL: i18nIsRTL,
    locale: i18nLocale,
    resolveAssetUrl: assetResolver
      ? (mid: string, ref: string) => assetResolver.resolveAssetUrl(mid, ref)
      : undefined,
  };

  // Resolve screen title (include $t for i18n expressions)
  // Per-screen header.title override takes priority
  let title = schema.header?.title ?? schema.title ?? '';
  if (expressionEngine.isExpression(title)) {
    const titleCtx: Record<string, unknown> = {
      data,
      state: moduleState,
      user: renderContext.user,
      $t: (key: string) => {
        if (moduleId) {
          const namespaced = `${moduleId}:${key}`;
          const result = i18n.t(namespaced);
          if (result !== namespaced) return result;
        }
        return i18n.t(key);
      },
    };
    if (title.includes('${')) {
      // Template expression: "Hello ${$data.name}"
      title = expressionEngine.resolveExpressions(title, titleCtx);
    } else {
      // Direct expression: "$t('dashboard.title')" or "$data.plan.name"
      try {
        const result = expressionEngine.evaluate(title, titleCtx);
        title = result == null ? '' : String(result);
      } catch {
        // Keep original title on evaluation failure
      }
    }
  }

  // Determine header visibility:
  // 1. Per-screen schema.header.visible overrides everything
  // 2. Manifest navigation.headerMode ('sdk' shows, 'host'/'none' hides)
  // 3. showHeader prop from parent (ZoneRenderer/host)
  const headerVisible = schema.header?.visible !== undefined
    ? schema.header.visible
    : headerMode === 'sdk' && showHeader !== false;

  const backVisible = schema.header?.backVisible !== false;

  // Pass header visibility so safe_area_view can avoid double top padding
  renderContext.headerVisible = headerVisible;

  const regions = screenRegions(schema.body.children ?? []);
  const hasBars = regions.top.length > 0 || regions.bottom.length > 0;
  const renderBar = (bar: SchemaNode, index: number) => {
    const element = schemaInterpreter.interpret(bar,renderContext);
    return element && React.cloneElement(element,{key:'bar-'+(bar.placement ?? 'bottom')+'-'+index});
  };
  const topBars = regions.top.map(renderBar).filter(Boolean);
  const bottomBars = regions.bottom.filter(node=>node.type === 'action_bar').map(renderBar).filter(Boolean);
  const floating = regions.bottom.find(node=>node.type === 'button');
  const action = floating && schemaInterpreter.interpret(floating,renderContext);
  if (action) {
    const insets = getSafeAreaInsets();
    bottomBars.unshift(React.createElement(SDKView,{key:'floating-action',pointerEvents:'box-none',
      style:{direction:renderContext.isRTL?'rtl':'ltr',paddingTop:8,
        paddingBottom:bottomBars.length?8:insets.bottom+12,paddingLeft:insets.left+16,paddingRight:insets.right+16}},
      action));
  }
  renderContext.topBarVisible = !!topBars.length;
  renderContext.bottomBarVisible = !!bottomBars.length;

  // Detect tab navigator to adjust layout strategy
  const body = hasBars ? {...schema.body, children:regions.body} : schema.body;
  const hasTabNavigator = containsTabNavigator(body);

  // For tab screens, inject flex: 1 into the body node so the root column
  // fills the container. Without this, ColumnComponent has auto height and
  // flex: 1 children (SafeAreaView, TabNavigator) collapse to 0.
  let effectiveSchema = hasBars ? {...schema,body} : schema;
  if (hasTabNavigator && schema.body) {
    const bodyStyle = (schema.body.style ?? {}) as Record<string, unknown>;
    if (!bodyStyle.flex) {
      effectiveSchema = {
        ...schema,
        body: { ...body, style: { ...bodyStyle, flex: 1 } },
      };
    }
  }

  // Render the screen
  const screenContent = schemaInterpreter.interpretScreen(effectiveSchema, renderContext);

  // Safe area insets for devices with notch/Dynamic Island
  const safeAreaInsets = getDefaultSafeAreaInsets();

  return React.createElement(
    SDKView,
    { style: { flex: 1 } },
    // Header with back button and title (conditionally rendered)
    headerVisible
      ? React.createElement(
          SDKView,
          {
            style: {
              flexDirection: i18nIsRTL ? 'row-reverse' : 'row',
              alignItems: 'center',
              paddingHorizontal: 16,
              paddingTop: safeAreaInsets.top + 12,
              paddingBottom: 12,
              borderBottomWidth: 1,
              borderBottomColor: designTokens.colors.border ?? '#E5E7EB',
              backgroundColor: designTokens.colors.primary,
            },
          },
          backVisible
            ? React.createElement(
                SDKTouchableOpacity,
                {
                  onPress: () => handleAction({ action: 'go_back' }),
                  style: { [i18nIsRTL ? 'paddingLeft' : 'paddingRight']: 12, paddingVertical: 4 },
                },
                React.createElement(
                  SDKText,
                  { style: { fontSize: 18, color: '#FFFFFF' } },
                  i18nIsRTL ? '\u2192' : '\u2190',
                ),
              )
            : null,
          React.createElement(
            SDKText,
            {
              numberOfLines: 1,
              style: {
                flex: 1,
                fontSize: 17,
                fontWeight: '600',
                color: '#FFFFFF',
              },
            },
            title,
          ),
        )
      : null,
    // Screen body with keyboard avoidance
    React.createElement(
      SDKKeyboardAvoidingView,
      {
        style: { flex: 1 },
        behavior: Platform.OS === 'ios' ? 'padding' as const : undefined,
        keyboardVerticalOffset: headerVisible ? 56 : 0,
      },
      ...topBars,
      // Tab screens: use plain SDKView (tab panes have their own inner scroll).
      // Non-tab screens: use SDKScrollView for normal page scrolling.
      hasTabNavigator
        ? React.createElement(
            SDKView,
            { style: { flex: 1 } },
            screenContent,
          )
        : React.createElement(
            SDKScrollView,
            {
              style: { flex: 1 },
              contentContainerStyle: { flexGrow: 1 },
              keyboardShouldPersistTaps: 'handled' as const,
            },
            screenContent,
          ),
      notice && <SDKView style={{backgroundColor:'#182337',marginHorizontal:12,marginVertical:6,borderRadius:14,
        paddingHorizontal:14,flexDirection:'row',alignItems:'center',direction:i18nIsRTL?'rtl':'ltr',
        marginBottom:bottomBars.length?6:safeAreaInsets.bottom+6}}>
        <SDKText accessibilityLiveRegion="polite" style={{flex:1,color:'#fff',paddingVertical:12}}>{notice.message}</SDKText>
        {notice.undo && <SDKTouchableOpacity accessibilityRole="button" onPress={()=>finishSnack(true)}
          style={{minWidth:48,minHeight:48,justifyContent:'center',paddingHorizontal:8}}>
          <SDKText style={{color:'#91F3D4',fontWeight:'700'}}>{i18nIsRTL?'تراجع':'Undo'}</SDKText>
        </SDKTouchableOpacity>}
        <SDKTouchableOpacity accessibilityRole="button" accessibilityLabel={i18nIsRTL?'إغلاق':'Dismiss'} onPress={()=>finishSnack()}
          style={{minWidth:48,minHeight:48,justifyContent:'center',alignItems:'center'}}>
          <SDKText style={{color:'#fff',fontSize:22}}>×</SDKText>
        </SDKTouchableOpacity>
      </SDKView>,
      ...bottomBars,
    ),
    ...Object.entries(sourceStatus).filter(([key, status]) => status && !owners.has(key)).map(([key, status]) =>
      React.createElement(SDKView, { key },
        React.createElement(SDKText, { accessibilityLiveRegion: 'polite' }, key + ' · ' + status),
        status !== 'Loading' && status !== 'Refreshing' && React.createElement(SDKTouchableOpacity, {
          accessibilityRole: 'button', onPress: () => handleAction({ action: 'api_call', dataSource: key }),
          style: { padding: 14 },
        }, React.createElement(SDKText, null, 'Retry')))),
    confirmation && React.createElement(ConfirmationDialog, {
      key:confirmation.id, action:confirmation.action, ar:!!i18nIsRTL,
      finish:actions=>{
        const restore=restoreConfirmationFocus.current;
        restoreConfirmationFocus.current=null;
        setConfirmation(null);
        restore?.();
        if(actions) handleAction(actions);
      },
    }),
    uncertain && React.createElement(SDKView, { style: { padding: 16 } },
      React.createElement(SDKText, { accessibilityRole: 'alert' },
        'Check the service for this request before retrying.'),
      React.createElement(SDKTouchableOpacity, {
        accessibilityRole: 'button', style: { paddingVertical: 14 },
        onPress: () => { submission.held = false; setUncertain(false); },
      }, React.createElement(SDKText, null, 'I confirmed it was not processed'))),
    // Loading overlay
    screenLoading
      ? React.createElement(
          SDKView,
          {
            style: {
              position: 'absolute' as const,
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: 'rgba(255,255,255,0.7)',
              justifyContent: 'center',
              alignItems: 'center',
            },
          },
          React.createElement(SDKActivityIndicator, { size: 'large' }),
        )
      : null,
    // Toast overlay
    toast
      ? React.createElement(
          SDKView,
          {
            style: {
              position: 'absolute' as const,
              bottom: 40,
              left: 16,
              right: 16,
              backgroundColor: TOAST_COLORS[toast.variant].bg,
              borderRadius: 8,
              padding: 12,
              flexDirection: i18nIsRTL ? 'row-reverse' as const : 'row' as const,
              alignItems: 'center',
            },
          },
          React.createElement(
            SDKView,
            { style: { flex: 1 } },
            toast.title
              ? React.createElement(SDKText, {
                  style: { fontSize: 13, fontWeight: '600', color: TOAST_COLORS[toast.variant].text, marginBottom: 2, textAlign: i18nIsRTL ? 'right' : 'left' },
                }, toast.title)
              : null,
            React.createElement(SDKText, {
              style: { fontSize: 13, color: TOAST_COLORS[toast.variant].text, textAlign: i18nIsRTL ? 'right' : 'left' },
            }, toast.message),
          ),
          React.createElement(
            SDKTouchableOpacity,
            { onPress: () => setToast(null), style: { [i18nIsRTL ? 'paddingRight' : 'paddingLeft']: 8 } },
            React.createElement(SDKText, { style: { fontSize: 16, color: TOAST_COLORS[toast.variant].text } }, '\u00D7'),
          ),
        )
      : null,
  );
}
