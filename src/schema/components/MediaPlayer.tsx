import React, { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { SDKView, SDKText, SDKImage, SDKTouchableOpacity } from '../../adapters';
import type { SchemaComponentProps } from '../../types';
import { usePlayback, clockText } from '../media-player';
import { mediaIssue } from '../screen-contract';
import { emitChange } from './field-change';

export function MediaPlayer(props: SchemaComponentProps) {
  const { node, context } = props;
  const key = JSON.stringify([
    context.tenantId,
    context.user.id,
    context.moduleId,
    context.screenId,
    node.id,
    node.mediaKind,
    node.source,
    node.captions,
  ]);
  return <Session key={key} {...props} />;
}

function Session({ node, context }: SchemaComponentProps) {
  const m = usePlayback((event, value) => emitChange(context, node[event], value));
  const [active, setActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      setActive(state === 'active');
      if (state !== 'active') m.pause();
    });
    return () => listener.remove();
  }, []);
  const adapter = context.mediaPlayer;
  const Player = adapter?.Player;
  const { tenantId, moduleId, screenId } = context;
  let allowed = false;
  try {
    allowed =
      !!Player &&
      !mediaIssue(node) &&
      [node.source, node.poster, node.captions].every(
        (url) => !url || adapter?.allows(url, { tenantId, moduleId, screenId }) === true
      );
  } catch {
    allowed = false;
  }
  useEffect(() => {
    if (!allowed) m.pause();
    return m.pause;
  }, [adapter, allowed]);
  const { primary, text, border } = context.designTokens.colors;
  const button = (title: string, press: () => void, locked = false) => (
    <SDKTouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={press}
      disabled={locked}
      accessibilityState={{ disabled: locked }}
      style={{
        minHeight: 48,
        justifyContent: 'center',
        paddingHorizontal: 12,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: border ?? '#CBD5E1',
        opacity: locked ? 0.5 : 1,
      }}
    >
      <SDKText style={{ color: primary, fontWeight: '600' }}>{title}</SDKText>
    </SDKTouchableOpacity>
  );
  return (
    <SDKView style={{ ...node.style, gap: 8 }}>
      <SDKText style={{ fontWeight: '600', fontSize: 17, color: text }}>{node.label}</SDKText>
      {active && allowed && Player && m.session ? (
        <Player
          key={m.session.id}
          source={node.source!}
          mediaKind={node.mediaKind!}
          label={node.label!}
          captions={node.captions}
          captionLanguage={node.captionLanguage}
          startSeconds={m.session.start}
          showCaptions={m.showCaptions}
          {...m.callbacks}
        />
      ) : allowed && node.poster ? (
        <SDKImage
          source={{ uri: node.poster }}
          resizeMode="cover"
          style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: 12 }}
        />
      ) : null}
      {(!allowed || m.error) && (
        <SDKText accessibilityRole="alert" style={{ color: text }}>
          {!Player ? 'Playback unavailable' : !allowed ? 'Media access denied' : m.error}
        </SDKText>
      )}
      {allowed && (
        <>
          <SDKText style={{ color: text }}>
            {clockText(m.position)} / {m.duration ? clockText(m.duration) : '–:––'}
          </SDKText>
          <SDKView style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {button(m.title, m.press, !active)}
            {button('−10 s', () => m.seek(-10), !m.duration || !m.position)}
            {button('+10 s', () => m.seek(10), !m.duration)}
            {!!node.captions &&
              button(m.showCaptions ? 'Hide captions' : 'Show captions', () =>
                m.toggleCaptions(!m.showCaptions)
              )}
          </SDKView>
        </>
      )}
      {!!node.transcript &&
        button(m.expanded ? 'Hide transcript' : 'Show transcript', () => m.toggleTranscript(!m.expanded))}
      {m.expanded && <SDKText style={{ color: text, lineHeight: 22 }}>{node.transcript}</SDKText>}
    </SDKView>
  );
}
