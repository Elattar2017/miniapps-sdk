import React, { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { SDKView, SDKText, SDKTouchableOpacity } from '../../adapters';
import type { SchemaComponentProps } from '../../types';
import { useDisplayCode, type CodeGraphic } from '../display-code';

function Graphic({ code, label }: { code: CodeGraphic; label: string }) {
  let svg;
  try {
    svg = require('react-native-svg');
  } catch {
    return <SDKText>Code unavailable</SDKText>;
  }
  const { Svg, Path, Rect } = svg;
  const { width, height, path } = code;
  return (
    <SDKView
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={{
        width: '100%',
        maxWidth: width === height ? 232 : 400,
        aspectRatio: width / height,
        backgroundColor: '#fff',
      }}
    >
      <Svg width="100%" height="100%" viewBox={'0 0 ' + width + ' ' + height}>
        <Rect width={width} height={height} fill="#fff" />
        <Path d={path} fill="#000" />
      </Svg>
    </SDKView>
  );
}

export function CodeDisplay({ node, context }: SchemaComponentProps) {
  const [active, setActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => setActive(state === 'active'));
    return () => subscription.remove();
  }, []);
  const key = node.dataSource ?? '';
  useEffect(() => context.registerRegion?.(key), [key, context.registerRegion]);
  const model = useDisplayCode(node, context.data[key], context.sourceStatus?.[key], active);
  const { text, primary } = context.designTokens.colors;
  const label = node.label ?? 'Pass';
  return (
    <SDKView style={{ ...node.style, gap: 8, alignItems: 'center' }}>
      <SDKText style={{ fontWeight: '600', fontSize: 18, color: text }}>{label}</SDKText>
      {model.graphic && (
        <Graphic code={model.graphic} label={label + (node.codeFormat === 'qr' ? ' QR code' : ' barcode')} />
      )}
      {model.alternative && (
        <SDKText style={{ color: text, fontSize: 18, letterSpacing: 1 }}>{model.alternative}</SDKText>
      )}
      <SDKText accessibilityLiveRegion="polite" style={{ color: text }}>
        {model.message}
      </SDKText>
      {active && context.reloadSource && (
        <SDKTouchableOpacity
          accessibilityRole="button"
          disabled={model.busy}
          style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 16 }}
          onPress={() => context.reloadSource?.(key)}
        >
          <SDKText style={{ color: primary, fontWeight: '600' }}>
            {node.refreshLabel || 'Refresh code'}
          </SDKText>
        </SDKTouchableOpacity>
      )}
    </SDKView>
  );
}
