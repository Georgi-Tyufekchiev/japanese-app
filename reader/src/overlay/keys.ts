import { useLyrics } from '../lyrics/store';
import { setSongsPanel } from '../lyrics/ui';
import { jumpTarget } from '../subtitles/timing';
import type { OverlayContext } from './context';
import { toggleEnglish } from './english';
import { isTyping } from './inside';
import { KEY } from './keyMap';
import { isMined, mineCue } from './mine';
import { note } from './note';
import { INTO_LINE_MS, togglePanel } from './panelState';
import { player } from './player';
import { closePopup } from './popup';
import { repeatOn, stopRepeat } from './repeat';
import { quickSave } from './SavePicker';
import { useOverlay } from './store';

/**
 * The keys of an open word popup, on a video and on any page: Esc closes it (the save picker first), X saves the word.
 * True when the key was taken (`handled` stops the page's own).
 */
export function popupKey(event: KeyboardEvent, handled: () => void): boolean {
  const state = useOverlay.getState();
  if (!state.popup || event.isComposing) return false;
  const k = event.key.toLowerCase();
  if (k === 'escape') {
    handled();
    if (state.savePicker) useOverlay.setState({ savePicker: false });
    else closePopup();
    return true;
  }
  const piece = state.lines[state.popup.cue]?.pieces[state.popup.piece];
  if (k !== KEY.save || piece?.kind !== 'word') return false;
  handled();
  if (!state.savePicker) void quickSave([piece.match.word.id], state.popup.cue).then((saved) => !saved && useOverlay.setState({ savePicker: true }));
  return true;
}

/**
 * The overlay's keys on a video or song (docs/pc-reader.md 7.5), and no others: A / S / D previous, same and next line;
 * E the English; B the card of the line on screen (again or Esc: close; neither pauses nor plays); X saves the open
 * word, else the line; Esc closes. They act only while Japanese lines are loaded, and never while typing (the site's
 * search, comments, our own fields) or while an input method is composing: every other key stays the site's.
 */
export function startKeys(ctx: OverlayContext): void {
  const onKey = (event: KeyboardEvent) => {
    if (isTyping(event.target) || event.isComposing || event.ctrlKey || event.altKey || event.metaKey) return;
    const state = useOverlay.getState();
    if (state.cues.length === 0) return;
    const k = event.key.toLowerCase();
    const handled = () => {
      // Taken: the site's own handlers don't also see it.
      event.preventDefault();
      event.stopImmediatePropagation();
    };

    if (k === 'escape' && state.keysShown) return void (handled(), useOverlay.setState({ keysShown: false }));
    if (state.popup && popupKey(event, handled)) return;
    // Esc closes the line's card too (the popup's Esc came first); the video is left as it is.
    if (k === 'escape' && state.explained !== null) return void (handled(), useOverlay.setState({ explained: null }));
    if (k === KEY.previous || k === KEY.same || k === KEY.next) {
      const video = player();
      if (!video) return;
      stopRepeat();
      // Lyrics carry the song's timing correction: the cues are on the lyrics' clock, the video on its own.
      const offset = useLyrics.getState().song ? useLyrics.getState().offsetMs : 0;
      const target = jumpTarget(state.cues, video.time() - offset, k === KEY.previous ? -1 : k === KEY.same ? 0 : 1);
      handled();
      if (target === null) return note(k === KEY.next ? 'No next line' : 'No line before');
      if (state.popup) closePopup();
      video.seek(target + offset + INTO_LINE_MS);
      if (video.paused()) video.play();
      return;
    }
    if (k === KEY.english) {
      handled();
      if (state.englishTrack === false) return note(useLyrics.getState().song ? 'No English for this song' : 'No English subtitles made by people on this video');
      toggleEnglish();
      return note(useOverlay.getState().englishShown ? 'English line on' : 'English line off');
    }
    if (k === KEY.card) {
      handled();
      if (state.index < 0) return note('No line here');
      // A song's card opens in its lyrics (opened if they were closed); a video's, in the transcript.
      const lyrics = useLyrics.getState().song !== null;
      const shown = !lyrics && state.panelOpen;
      if (state.explained === state.index && (lyrics || shown)) return void useOverlay.setState({ explained: null });
      if (lyrics) setSongsPanel(true);
      else if (!shown) togglePanel();
      useOverlay.setState({ explained: state.index });
      return note(`How this line is built: in the ${lyrics ? 'lyrics' : 'transcript'}`);
    }
    if (k === KEY.save) {
      handled();
      // The line whose word card is open (a name, a grammar word), else the line being said.
      const cue = state.popup?.cue ?? state.index;
      if (cue < 0) return note('No line here');
      if (isMined(state.mined, cue)) return note('This line is saved');
      void mineCue(cue).then((saved) => !saved && note('This line could not be saved'));
    }
  };
  // Capture, so a handled key never reaches the page's own shortcuts.
  ctx.addEventListener(window, 'keydown', onKey, { capture: true });

  // "Pause at the end of each line": when the line on screen ends (the next one starts, or a gap begins), the video
  // waits. A repeated line plays again (repeat.ts).
  let previous = -1;
  const unsubscribe = useOverlay.subscribe((s) => {
    if (s.index === previous) return;
    const ended = previous;
    previous = s.index;
    repeatOn(ended);
    if (s.autoPause && ended >= 0 && !s.popup) {
      const video = player();
      if (video && !video.paused()) video.pause();
    }
  });
  ctx.onInvalidated(unsubscribe);
}
