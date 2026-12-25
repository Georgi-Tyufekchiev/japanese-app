import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { PRESSED_OPACITY, Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { songsWithHints } from '@/services/db/songHints';
import type { Song } from '@/services/db/songs';
import { songsWithGaps, songsWithMachineTranslation, songsWithTranslation } from '@/services/db/songTranslations';
import { BUSY_MESSAGE, findTranslations, MACHINE_DOWNLOAD_MESSAGE } from '@/services/songBatch';
import { loadSongRequests } from '@/services/songRequests';

/**
 * The songs that have a translation, which of those have only a machine one, and which miss lines a new look may find.
 * `hints`: the ones with PC English, which is no translation: they are still looked up.
 */
export interface Translated {
  all: ReadonlySet<number>;
  machine: ReadonlySet<number>;
  gaps: ReadonlySet<number>;
  hints: ReadonlySet<number>;
}

const NONE: Translated = { all: new Set(), machine: new Set(), gaps: new Set(), hints: new Set() };

async function readTranslated(): Promise<Translated> {
  const all = await songsWithTranslation();
  const machine = await songsWithMachineTranslation().catch(() => new Set<number>());
  const gaps = await songsWithGaps().catch(() => new Set<number>());
  const hints = await songsWithHints().catch(() => new Set<number>());
  return { all, machine, gaps, hints };
}

/** Finding the songs' translations, one after another, from a tap (docs/songs.md 14): Reels and Library share it. */
export function useFindTranslations() {
  const [translated, setTranslated] = useState<Translated>(NONE);
  /** Whether it is known yet which songs have one. */
  const [known, setKnown] = useState(false);
  // Where it is ("3 / 12"), and how it ended.
  const [finding, setFinding] = useState<{ index: number; total: number } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const stop = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      stop.current = true;
    };
  }, []);

  const refresh = useCallback(async () => {
    const found = await readTranslated().catch(() => null);
    if (!found || !alive.current) return;
    setTranslated(found);
    setKnown(true);
  }, []);

  /** Starts with these songs; a tap while it runs stops it. */
  const find = (songs: readonly Song[]) => {
    if (finding) {
      stop.current = true;
      return;
    }
    if (songs.length === 0) return;
    stop.current = false;
    setNote(null);
    setFinding({ index: 0, total: songs.length });
    findTranslations(
      songs.map((s) => s.id),
      {
        isCancelled: () => stop.current,
        onProgress: (p) => {
          if (alive.current) setFinding(p);
        },
      },
    )
      .then((report) => {
        // A song with a human translation now need not be made on the PC.
        if (report.found > 0) void loadSongRequests().catch(() => undefined);
        if (!alive.current) return;
        setFinding(null);
        setNote(
          report.busy
            ? BUSY_MESSAGE
            : report.offline
              ? 'No connection. Try again when you’re online.'
              : report.machineNotDownloaded
                ? MACHINE_DOWNLOAD_MESSAGE
                : report.found < report.done
                  ? `${report.found} of ${report.done} had a translation`
                  : null,
        );
        return refresh();
      })
      .catch(() => {
        if (alive.current) setFinding(null);
      });
  };

  return { translated, known, finding, note, refresh, find };
}

/** "Find translations · 5 songs", or "Stop · 3 / 12" while it runs, with how it ended under it. */
export function FindTranslations({ songs, finder }: { songs: readonly Song[]; finder: ReturnType<typeof useFindTranslations> }) {
  const { colors } = useTheme();
  const { finding, note, find } = finder;
  return (
    <>
      {songs.length > 0 || finding ? (
        <TextAction
          label={finding ? 'Stop' : 'Find translations'}
          fact={finding ? `${finding.index} / ${finding.total}` : `${songs.length} ${songs.length === 1 ? 'song' : 'songs'}`}
          onPress={() => find(songs)}
        />
      ) : null}
      {note ? (
        <Text accessibilityLiveRegion="polite" style={[styles.note, { color: colors.amberText }]}>
          {note}
        </Text>
      ) : null}
    </>
  );
}

/** A quiet text action over a list: "Find translations · 5 songs". */
export function TextAction({ label, fact, onPress }: { label: string; fact: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${fact}`}
      style={({ pressed }) => [styles.action, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      <Text style={[styles.label, { color: colors.indigoText }]}>{label}</Text>
      <Text style={[styles.fact, { color: colors.textSecondary }]}>{fact}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  note: {
    ...TextStyles.rowDetail,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    minHeight: 44,
  },
  label: {
    ...TextStyles.rowDetail,
    flexShrink: 1,
  },
  fact: {
    ...TextStyles.meta,
    fontVariant: ['tabular-nums'],
  },
});
