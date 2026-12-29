import React from 'react';
import { AppState } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { MediaPlayer } from '../../../src/schema/components/MediaPlayer';
import { hostedCapabilities } from '../../../src/schema/screen-contract';
import type { PlaybackProps } from '../../../src/schema/media-player';
import type { SchemaNode, RenderContext } from '../../../src/types';

jest.mock('react-native');
jest.mock('../../../src/adapters', () => ({
  SDKView: 'View',
  SDKTouchableOpacity: 'Button',
  SDKText: 'Text',
  SDKImage: 'Image',
}));

function fixture(allowed = true) {
  let state!: (value: 'active' | 'background') => void;
  const remove = jest.fn();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener: any) => {
    state = listener;
    return { remove };
  });
  const release = jest.fn();
  function Player(_props: PlaybackProps) {
    React.useEffect(
      () => () => {
        release();
      },
      []
    );
    return null;
  }
  const context = {
    tenantId: 't',
    moduleId: 'm',
    screenId: 's',
    user: { id: 'a' },
    designTokens: { colors: {} },
    onAction: jest.fn(),
    mediaPlayer: { Player, allows: () => allowed },
  } as unknown as RenderContext;
  const node: SchemaNode = {
    type: 'media_player',
    label: 'Clip',
    mediaKind: 'video',
    source: 'https://media.example/clip.mp4',
    transcript: 'A guided tour',
    captions: 'https://media.example/subs.vtt',
    captionLanguage: 'en',
    onComplete: { action: 'go_back' },
    onError: { action: 'go_back' },
  };
  let tree!: ReactTestRenderer;
  const render = () => <MediaPlayer node={node} context={context} />;
  act(() => {
    tree = create(render());
  });
  const press = (title: string) =>
    act(() => {
      tree.root.findByProps({ accessibilityLabel: title }).props.onPress();
    });
  const player = () => tree.root.findByType(Player).props as PlaybackProps;
  return {
    tree,
    release,
    remove,
    context,
    press,
    player,
    state,
    rerender: () => act(() => tree.update(render())),
  };
}
afterEach(() => jest.restoreAllMocks());

it('denies unapproved playback and keeps a readable transcript', () => {
  const f = fixture(false);
  expect(() => f.player()).toThrow();
  expect(JSON.stringify(f.tree.toJSON())).toContain('Media access denied');
  f.press('Show transcript');
  expect(JSON.stringify(f.tree.toJSON())).toContain('A guided tour');
  act(() => f.tree.unmount());
});

it('releases on background, waits for manual resume and retains position and captions', () => {
  const f = fixture();
  expect(() => f.player()).toThrow();
  f.press('Play');
  const first = f.player();
  act(() => first.progress(12.25, 40));
  f.press('Hide captions');
  act(() => f.state('background'));
  expect(f.release).toHaveBeenCalledTimes(1);
  act(() => f.state('active'));
  expect(() => f.player()).toThrow();
  f.press('Resume');
  expect(f.player().startSeconds).toBe(12.25);
  expect(f.player().showCaptions).toBe(false);
  act(() => {
    first.complete();
    first.fail();
    first.interrupt();
  });
  expect(f.context.onAction).not.toHaveBeenCalled();
  const last = f.player();
  act(() => last.interrupt());
  expect(f.release).toHaveBeenCalledTimes(2);
  f.press('Resume');
  const active = f.player();
  act(() => f.tree.unmount());
  expect(f.remove).toHaveBeenCalled();
  expect(f.release).toHaveBeenCalledTimes(3);
  act(() => active.complete());
  expect(f.context.onAction).not.toHaveBeenCalled();
});

it('retries denial, ignores stale callbacks on user change and completes once', () => {
  const f = fixture();
  f.press('Play');
  act(() => f.player().fail('denied'));
  expect(f.context.onAction).toHaveBeenLastCalledWith(
    expect.objectContaining({ payload: { value: 'denied' } })
  );
  f.press('Retry');
  const previous = f.player();
  f.context.user = { id: 'b' };
  f.rerender();
  act(() => previous.complete());
  expect(f.context.onAction).toHaveBeenCalledTimes(1);
  f.press('Play');
  const current = f.player();
  act(() => {
    current.complete();
    current.complete();
  });
  expect(f.context.onAction).toHaveBeenCalledTimes(2);
  expect(f.context.onAction).toHaveBeenLastCalledWith(
    expect.objectContaining({ payload: { value: 'completed' } })
  );
  act(() => f.tree.unmount());
});

it('gates the media adapter independently of attachment support and staged exclusions', () => {
  expect(hostedCapabilities(true, false)).not.toContain('mediaPlayer.v1');
  expect(hostedCapabilities(false, true)).not.toContain('attachments.v1');
  expect(hostedCapabilities(false, true)).toContain('mediaPlayer.v1');
  expect(hostedCapabilities(true, true, [])).toEqual([]);
});
