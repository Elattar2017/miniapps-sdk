import { useState, useEffect, useRef, type ComponentType } from 'react';

export type PlaybackProps = {
  source: string;
  mediaKind: 'audio' | 'video';
  label: string;
  startSeconds: number;
  captions?: string;
  captionLanguage?: string;
  showCaptions: boolean;
  progress: (seconds: number, duration: number) => void;
  interrupt: () => void;
  complete: () => void;
  fail: (code?: 'denied' | 'playback_failed') => void;
};
export type MediaPlayerAdapter = {
  allows: (url: string, scope: { tenantId: string; moduleId: string; screenId: string }) => boolean;
  Player: ComponentType<PlaybackProps>;
};

export function clockText(seconds: number) {
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
}

// The parent keys this hook by session and source. Each play owns a new player
// instance, and callbacks from a released instance cannot affect its successor.
export function usePlayback(emit: (event: 'onComplete' | 'onError', value: string) => void) {
  const generation = useRef(0);
  const [session, setSession] = useState<{ id: number; start: number }>();
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState('');
  const [ended, setEnded] = useState(false);
  const [showCaptions, toggleCaptions] = useState(true);
  const [expanded, toggleTranscript] = useState(false);
  useEffect(
    () => () => {
      generation.current++;
    },
    []
  );
  function pause() {
    generation.current++;
    setSession(undefined);
  }
  function start(seconds: number) {
    setError('');
    setEnded(false);
    setSession({ id: ++generation.current, start: seconds });
  }
  function seek(delta: number) {
    const next = Math.max(0, Math.min(Math.max(0, duration - 0.1), position + delta));
    setPosition(next);
    setEnded(false);
    if (session) start(next);
  }
  const live = () => session && generation.current === session.id;
  const callbacks = {
    progress: (seconds: number, total: number) => {
      if (!live() || !Number.isFinite(seconds) || seconds < 0) return;
      if (Number.isFinite(total) && total > 0) setDuration(total);
      setPosition(seconds);
    },
    interrupt: () => {
      if (live()) pause();
    },
    complete: () => {
      if (!live()) return;
      pause();
      setPosition(0);
      setEnded(true);
      emit('onComplete', 'completed');
    },
    fail: (code?: 'denied' | 'playback_failed') => {
      if (!live()) return;
      pause();
      setError(code === 'denied' ? 'Media access denied' : 'Playback failed');
      emit('onError', code === 'denied' ? 'denied' : 'playback_failed');
    },
  };
  return {
    session,
    position,
    duration,
    error,
    callbacks,
    pause,
    seek,
    showCaptions,
    toggleCaptions,
    expanded,
    toggleTranscript,
    title: session ? 'Pause' : error ? 'Retry' : ended ? 'Replay' : position ? 'Resume' : 'Play',
    press: () => (session ? pause() : start(position)),
  };
}
