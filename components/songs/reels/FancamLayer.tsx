import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { YouTubePlayer, type PlayerState, type YouTubePlayerHandle } from '@/components/songs/YouTubePlayer';
import { LOOP_LEAD_MS } from '@/utils/footage';
import { SEEK_GRACE_MS } from '@/utils/reelsPlay';
import type { Rect } from '@/utils/reelsView';

import { R } from './palette';

/** The page is laid out this much larger than it shows: YouTube gives a large player a sharper video, and its own marks stay small. */
const LAYOUT = 2;
/** The clip has to have moved this far before its poster goes, so a black first moment never shows. */
const MOVING_MS = 250;
/** iOS may hold a silent video when the song starts beside it: it is started again, this often per card. */
const RESTARTS = 3;
const RESTART_MS = 350;

interface FancamLayerProps {
  /** The clip of the card on screen. */
  clipId: string;
  /** False on a card with a picture of its own: the page waits behind it. */
  visible: boolean;
  /** False while the learner has paused, or something is over the screen. */
  playing: boolean;
  /** Round and round; once under Reduce Motion. */
  loop: boolean;
  /** Where it stands on the screen (`clipFrame`). */
  frame: Rect;
  /** What is behind it shows round it; else black. */
  clear?: boolean;
  /** The clip that is really moving now, so its card can take the poster away; null: none. */
  onShown: (clipId: string | null) => void;
  /** The clip cannot play here; `all`: the player itself does not work. */
  onFailed: (clipId: string, all: boolean) => void;
}

/** The silent vertical clip behind the cards of a song that has only its album cover (docs/songs.md 11.9); the song's sound comes from the reels' own player. */
export function FancamLayer({ clipId, visible, playing, loop, frame, clear = false, onShown, onFailed }: FancamLayerProps) {
  const player = useRef<YouTubePlayerHandle>(null);
  const [firstId] = useState(clipId);
  /** What the player has now, and how far it is; a clip that comes back goes on where it was. */
  const now = useRef({ id: firstId, started: false, shown: false, fromMs: 0, ms: 0, durationMs: 0, restarts: 0, againAt: 0 });
  const places = useRef(new Map<string, number>());
  const wants = useRef({ playing, loop });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    wants.current = { playing, loop };
  });

  const hide = () => {
    if (now.current.shown) onShown(null);
    now.current.shown = false;
  };

  /** Plays on from where it is. Loaded anew, not resumed: a video that goes on after a pause shows YouTube's title bar and marks for seconds. */
  const goOn = () => {
    const at = now.current;
    at.fromMs = at.ms;
    at.started = false;
    player.current?.load(at.id, at.ms / 1000);
  };

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    if (now.current.id !== clipId) {
      hide();
      places.current.set(now.current.id, now.current.ms);
      const fromMs = places.current.get(clipId) ?? 0;
      now.current = { id: clipId, started: false, shown: false, fromMs, ms: fromMs, durationMs: 0, restarts: 0, againAt: 0 };
      if (playing) player.current?.load(clipId, fromMs / 1000);
      else player.current?.cue(clipId, fromMs / 1000);
      return;
    }
    now.current.restarts = 0;
    if (playing) {
      goOn();
    } else {
      hide();
      now.current.started = false;
      player.current?.pause();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clipId, playing]);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const again = () => {
    now.current.againAt = Date.now();
    now.current.ms = 0;
    now.current.fromMs = 0;
    if (wants.current.loop) {
      player.current?.seek(0);
      player.current?.play();
    } else {
      hide();
      now.current.started = false;
      player.current?.pause();
    }
  };

  const onState = (state: PlayerState) => {
    const at = now.current;
    if (state === 'playing') at.started = wants.current.playing;
    else if (state === 'ended') again();
    else if (state === 'paused' && at.started && wants.current.playing && at.restarts < RESTARTS) {
      at.restarts += 1;
      hide();
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        if (!wants.current.playing) return;
        goOn();
        now.current.started = true; // held again before it plays: that counts too
      }, RESTART_MS);
    } else if (state === 'paused') hide();
  };

  const onTime = (ms: number) => {
    const at = now.current;
    if (!at.started) return;
    const over = at.durationMs > 0 && ms >= at.durationMs - LOOP_LEAD_MS;
    // The page answers a seek at once, with the time from before it: jumping again for that could go on without end and freeze the phone.
    if (over && Date.now() - at.againAt < SEEK_GRACE_MS) return;
    at.ms = ms;
    if (over) {
      again();
      return;
    }
    if (!at.shown && ms >= at.fromMs + MOVING_MS) {
      at.shown = true;
      onShown(at.id);
    }
  };

  return (
    <View style={[StyleSheet.absoluteFill, styles.layer, clear && styles.clear, !visible && styles.waiting]} pointerEvents="none">
      <YouTubePlayer
        ref={player}
        videoId={firstId}
        strategy="html-local"
        muted
        startVolume={null}
        style={{
          position: 'absolute',
          left: frame.x - (frame.width * (LAYOUT - 1)) / 2,
          top: frame.y - (frame.height * (LAYOUT - 1)) / 2,
          width: frame.width * LAYOUT,
          height: frame.height * LAYOUT,
          transform: [{ scale: 1 / LAYOUT }],
        }}
        onState={onState}
        onTime={onTime}
        onDuration={(sec) => {
          now.current.durationMs = sec * 1000;
        }}
        onError={(code) => onFailed(now.current.id, code < 0)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  waiting: {
    opacity: 0,
  },
  clear: {
    backgroundColor: 'transparent',
  },
  layer: {
    overflow: 'hidden',
    backgroundColor: R.background,
  },
});
