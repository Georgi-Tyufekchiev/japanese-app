import { useCallback, useRef, useState } from 'react';
import { AccessibilityInfo, Animated } from 'react-native';

import type { ReelSong } from '@/services/db/songImport';
import { playClear, playHit, playMiss } from '@/services/sfx';
import { GO_ON_MS, WORD_CARD_HOLD_MS, type RoundEvent } from '@/utils/gapRound';
import type { SongPiece } from '@/utils/reelsFeed';

import type { Reveal } from './GapChoices';
import type { PopData } from './GapFx';
import type { WrongTile } from './GapTask';
import type { Later } from './useLater';

/** The word card under the lyrics after an answer. */
export interface AnswerCard {
  n: number;
  /** null: a whole line was asked, only its English shows. */
  piece: SongPiece | null;
  ok: boolean;
  retry: boolean;
  /** The line in English, when the song has a translation. */
  line: string | null;
}

interface FxOptions {
  song: ReelSong;
  translation: Readonly<Record<number, string>> | null;
  reduceMotion: boolean;
  later: Later;
  /** The answer was seen for a moment (the card stays up longer, over the song): the round goes on. */
  onGoOn: () => void;
}

/** What the learner sees and hears of an answer: sounds, the Miss, the marked choices and the word card. */
export function useGapFx({ song, translation, reduceMotion, later, onGoOn }: FxOptions) {
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [card, setCard] = useState<AnswerCard | null>(null);
  const [pops, setPops] = useState<PopData[]>([]);
  const [shake, setShake] = useState<{ key: string; n: number } | null>(null);
  const [wrongTile, setWrongTile] = useState<WrongTile | null>(null);
  const [announce, setAnnounce] = useState('');
  const [flash] = useState(() => new Animated.Value(0));
  const revealToken = useRef(0);
  const cardToken = useRef(0);
  const popId = useRef(0);
  const shakeN = useRef(0);
  const dropPop = useCallback((id: number) => setPops((list) => list.filter((p) => p.id !== id)), []);

  const popMiss = () => {
    popId.current += 1;
    const pop: PopData = { id: popId.current };
    setPops((list) => [...list.slice(-2), pop]);
  };

  const say = (text: string) => {
    setAnnounce(text);
    void AccessibilityInfo.announceForAccessibility(text);
  };

  const cardGone = () => {
    cardToken.current += 1;
    setCard(null);
    onGoOn();
  };

  /** The card of an answer. The song goes on soon after, right or missed, while the card is still up. */
  const showCard = (next: Omit<AnswerCard, 'n'>, holdMs: number) => {
    cardToken.current += 1;
    const n = cardToken.current;
    setCard({ ...next, n });
    later(() => {
      if (cardToken.current === n) onGoOn();
    }, GO_ON_MS + holdMs);
    later(() => {
      if (cardToken.current === n) cardGone();
    }, WORD_CARD_HOLD_MS + holdMs);
  };

  const englishOf = (li: number): string | null => translation?.[song.lines[li]?.i ?? -1] ?? null;

  const showAnswer = (e: Extract<RoundEvent, { type: 'hit' | 'miss' }>) => {
    const ok = e.type === 'hit';
    revealToken.current += 1;
    if (e.holdMs > 0 && e.choices && e.picked !== null && e.correctIndex !== null) {
      const token = revealToken.current;
      setReveal({ choices: e.choices, picked: e.picked, correct: e.correctIndex, ok });
      later(() => {
        if (revealToken.current === token) setReveal(null);
      }, e.holdMs);
    } else {
      setReveal(null);
    }
    showCard({ piece: e.piece, ok, retry: e.retry, line: englishOf(e.li) }, e.holdMs);
  };

  /** Takes the marked choices and the word card away without the round going on by itself. */
  const clearAnswer = () => {
    revealToken.current += 1;
    cardToken.current += 1;
    setReveal(null);
    setCard(null);
    setWrongTile(null);
  };
  /** A new round. */
  const clearAll = () => {
    clearAnswer();
    setPops([]);
    setShake(null);
  };

  /** The events of one step of the round. */
  const show = (events: readonly RoundEvent[]) => {
    let lateHeard = false; // several gaps let go at once are one Miss
    for (const e of events) {
      switch (e.type) {
        case 'hit':
          playHit();
          say(`Right, ${e.piece.surface}`);
          showAnswer(e);
          break;
        case 'miss':
          if (e.reason === 'wrong') {
            playMiss();
            popMiss();
            shakeN.current += 1;
            setShake({ key: `${e.li}:${e.pi}`, n: shakeN.current });
            say(`Missed, ${e.piece.surface}`);
            showAnswer(e);
          } else if (!lateHeard) {
            lateHeard = true;
            playMiss();
            popMiss();
            say('Missed');
          }
          break;
        case 'tile':
          if (e.ok) playHit();
          else {
            playMiss();
            shakeN.current += 1;
            setWrongTile({ tile: e.tile, n: shakeN.current });
            say('Not that one');
          }
          break;
        case 'task':
          if (e.right) {
            playHit();
            say('Right');
          } else {
            playMiss();
            popMiss();
            say('Missed');
          }
          if (!e.late) showCard({ piece: null, ok: e.right, retry: false, line: englishOf(e.li) }, e.holdMs);
          break;
        case 'lineClear':
          playClear();
          if (!reduceMotion) {
            flash.setValue(0);
            Animated.sequence([
              Animated.timing(flash, { toValue: 1, duration: 140, useNativeDriver: true }),
              Animated.timing(flash, { toValue: 0, duration: 380, useNativeDriver: true }),
            ]).start();
          }
          break;
        case 'ended':
          playClear();
          break;
        default:
          break;
      }
    }
  };

  return { reveal, card, pops, shake, wrongTile, announce, flash, dropPop, show, cardGone, clearAnswer, clearAll };
}
