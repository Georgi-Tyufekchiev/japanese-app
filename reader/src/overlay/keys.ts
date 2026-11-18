import { useLyrics } from '../lyrics/store';
import { setSongsPanel, useSongsUi } from '../lyrics/ui';
import { jumpTarget } from '../subtitles/timing';
import type { OverlayContext } from './context';
import { setEnabled } from './enabled';
import { toggleEnglish } from './english';
import { togglePanel } from './panelState';
import { note } from './note';
import { closePopup } from './popup';
import { quickSave } from './SavePicker';
import { nudgeFileOffset, offsetLabel } from './subtitleFile';
import { player } from './player';
import { isMined, mineCue } from './mine';
import { useOverlay } from './store';
import { cycleFurigana, setKnown } from './track';

/** Seeking lands a moment into the line, so the same key again repeats it rather than going one back. */
const INTO_LINE_MS = 30;

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

/** Shadowing (H): the line on screen played this many times, with a pause to say it along before each repeat. */
const SHADOW_TIMES = 3;
const SHADOW_PAUSE_MS = 1500;
let shadow: { cue: number; left: number } | null = null;
let shadowTimer: ReturnType<typeof setTimeout> | undefined;

function stopShadow(): void {
  shadow = null;
  clearTimeout(shadowTimer);
}

/**
 * The keys of an open word popup, on a video and on any page: Esc closes it (the save picker first), V saves the word
 * (Shift+V chooses where), 1 / 3 mark it new / known. True when the key was taken (`handled` stops the page's own).
 */
export function popupKey(event: KeyboardEvent, handled: () => void): boolean {
  const state = useOverlay.getState();
  if (!state.popup) return false;
  const k = event.key.toLowerCase();
  const piece = state.lines[state.popup.cue]?.pieces[state.popup.piece];
  if (k === 'escape' && state.savePicker) return handled(), useOverlay.setState({ savePicker: false }), true;
  if (k === 'escape') return handled(), closePopup(), true;
  if (k === 'v' && piece?.kind === 'word') {
    handled();
    if (event.shiftKey) useOverlay.setState({ savePicker: true });
    else void quickSave([piece.match.word.id], state.popup.cue).then((saved) => !saved && useOverlay.setState({ savePicker: true }));
    return true;
  }
  if ((k === '1' || k === '3') && piece?.kind === 'word' && !state.savePicker) {
    handled();
    void setKnown(piece.match.word.id, k === '3');
    note(k === '3' ? 'Known' : 'Not known');
    return true;
  }
  return false;
}

/**
 * The overlay's keys on a video page (docs/pc-reader.md 7.5), none of them the sites' own: A / S / D previous,
 * same and next line; H the line three times for shadowing; Q auto-pause; R furigana; W hide the line until hovered; X save the line on its own; in the popup 1 / 3 new / known and
 * Esc; B opens the card of the line on screen in the panel and pauses the video, B again or Esc closes it and plays on; Alt+O turns the overlay on and off. They act only while a Japanese track is loaded (Alt+O always), and
 * never while typing (YouTube's search, comments).
 */
export function startKeys(ctx: OverlayContext): void {
  const onKey = (event: KeyboardEvent) => {
    if (isTyping(event.target)) return;
    // Alt+O: on / off, the one key that also works while the overlay is off.
    if (event.altKey && !event.ctrlKey && !event.metaKey && event.code === 'KeyO') {
      const enabled = useOverlay.getState().enabled;
      if (enabled === null) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setEnabled(!enabled);
      if (!enabled) note('Onigi Reader on');
      return;
    }
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const state = useOverlay.getState();
    if (state.cues.length === 0) return;
    const video = player();
    const k = event.key.toLowerCase();
    const handled = () => {
      // Taken: the site's own handlers don't also see it (YouTube seeks to 10% / 30% on 1 / 3).
      event.preventDefault();
      event.stopImmediatePropagation();
    };

    if (k === 'escape' && state.keysShown) return void (handled(), useOverlay.setState({ keysShown: false }));
    if (state.popup && popupKey(event, handled)) return;
    // Esc closes the line's card too (the popup's Esc came first): the video plays on, as after B.
    if (k === 'escape' && state.explained !== null) return void (handled(), useOverlay.setState({ explained: null }));
    if (k === 'h' && !useLyrics.getState().song) {
      if (!video) return;
      handled();
      if (shadow) {
        stopShadow();
        return note('Shadowing off');
      }
      const target = jumpTarget(state.cues, video.time(), 0);
      const cue = state.index >= 0 ? state.index : state.cues.findIndex((c) => c.startMs === target);
      if (cue < 0) return note('No line to repeat');
      if (state.popup) closePopup();
      shadow = { cue, left: SHADOW_TIMES - 1 };
      video.seek(state.cues[cue].startMs + INTO_LINE_MS);
      if (video.paused()) video.play();
      return note(`This line ${SHADOW_TIMES} times: say it along`);
    }
    if (k === 'a' || k === 's' || k === 'd') {
      if (!video) return;
      stopShadow();
      // Lyrics carry the song's timing correction: the cues are on the lyrics' clock, the video on its own.
      const offset = useLyrics.getState().song ? useLyrics.getState().offsetMs : 0;
      const target = jumpTarget(state.cues, video.time() - offset, k === 'a' ? -1 : k === 's' ? 0 : 1);
      handled();
      if (target === null) return note(k === 'd' ? 'No next line' : 'No line before');
      if (state.popup) closePopup();
      video.seek(target + offset + INTO_LINE_MS);
      if (video.paused()) video.play();
      return;
    }
    if (k === 'l' && useLyrics.getState().song) {
      handled();
      if (document.fullscreenElement) {
        const fullShown = !useSongsUi.getState().fullShown;
        useSongsUi.setState({ fullShown });
        return note(fullShown ? 'Lyrics over the video' : 'Lyrics hidden');
      }
      const open = !useSongsUi.getState().open;
      setSongsPanel(open);
      return note(open ? 'Lyrics beside the video' : 'Lyrics closed');
    }
    // A subtitle file the learner gave (subtitleFile.ts): its timing, 0.1 s a press (Shift: 1 s).
    if ((k === '[' || k === ']' || k === '{' || k === '}') && state.file) {
      handled();
      nudgeFileOffset((k === '[' || k === '{' ? -1 : 1) * (event.shiftKey ? 1000 : 100));
      return note(`Subtitle timing: ${offsetLabel(useOverlay.getState().file?.offsetMs ?? 0)}`);
    }
    if (k === 'q') {
      handled();
      useOverlay.setState({ autoPause: !state.autoPause });
      return note(state.autoPause ? 'Auto-pause off' : 'Auto-pause at the end of each line');
    }
    if (k === 'r') {
      handled();
      cycleFurigana();
      const mode = useOverlay.getState().furigana;
      return note(mode === 'unknown' ? 'Furigana over new words' : mode === 'all' ? 'Furigana over every word' : 'Furigana off');
    }
    if (k === 'e') {
      handled();
      if (state.englishTrack === false) return note('No English subtitles made by people on this video');
      toggleEnglish();
      return note(useOverlay.getState().englishShown ? 'English line on' : 'English line off');
    }
    if (k === 'b') {
      handled();
      if (state.index < 0) return note('No line here');
      // A song's card opens in its lyrics, which are always there; a video's, in the transcript (opened if need be).
      const lyrics = useLyrics.getState().song !== null;
      const shown = lyrics || state.panelOpen;
      if (state.explained === state.index && shown) return void useOverlay.setState({ explained: null });
      if (!shown) togglePanel();
      useOverlay.setState({ explained: state.index });
      return note(`How this line is built: in the ${lyrics ? 'lyrics' : 'transcript'}`);
    }
    if (k === 'x') {
      handled();
      // The line whose word is open, else the line being said (a song's too).
      const cue = state.popup?.cue ?? state.index;
      if (cue < 0) return note('No line here');
      if (isMined(state.mined, cue)) return note('This line is saved');
      void mineCue(cue).then((saved) => !saved && note('This line could not be saved'));
      return;
    }
    if (k === 'g') {
      handled();
      // A song's lyrics take the transcript's place beside the video: G opens and closes them instead.
      if (useLyrics.getState().song) {
        const open = !useSongsUi.getState().open;
        setSongsPanel(open);
        return note(open ? 'Lyrics beside the video' : 'Lyrics closed');
      }
      togglePanel();
      return note(useOverlay.getState().panelOpen ? 'Transcript beside the video' : 'Transcript closed');
    }
    if (k === 'w') {
      handled();
      useOverlay.setState({ hidden: !state.hidden });
      return note(state.hidden ? 'Line shown' : 'Line hidden: point at it to read');
    }
  };
  // Capture, so a handled key never reaches the page's own shortcuts.
  ctx.addEventListener(window, 'keydown', onKey, { capture: true });

  // Auto-pause: when the line on screen ends (the next one starts, or a gap begins), the video waits. Shadowing: the
  // line that ended plays again after a pause, until its repeats are done.
  let previous = -1;
  const unsubscribe = useOverlay.subscribe((s) => {
    if (shadow && previous === shadow.cue && s.index !== shadow.cue) {
      const video = player();
      const cue = s.cues[shadow.cue];
      if (!video || !cue || shadow.left === 0) stopShadow();
      else {
        shadow.left -= 1;
        video.pause();
        const repeat = shadow.cue;
        clearTimeout(shadowTimer);
        shadowTimer = setTimeout(() => {
          if (shadow?.cue !== repeat) return;
          video.seek(cue.startMs + INTO_LINE_MS);
          video.play();
        }, SHADOW_PAUSE_MS);
      }
    }
    if (s.autoPause && previous >= 0 && s.index !== previous && !s.popup) {
      const video = player();
      if (video && !video.paused()) video.pause();
    }
    previous = s.index;
  });
  ctx.onInvalidated(unsubscribe);
}
