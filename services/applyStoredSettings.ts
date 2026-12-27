import { getSpeechSettings, getUiSettings, getWritingSettings } from '@/services/db';
import { useCanvasStore } from '@/store/canvasStore';
import { useDisplayStore } from '@/store/displayStore';
import { setSpeechOptions } from '@/utils/speech';

/**
 * The stored settings that live in memory while the app runs (speech, stroke feedback, how words are shown), read from
 * user.db: at start-up, and again after a restore, a merge or a sync has changed it. Call it once that transaction is
 * over, never inside one. A setting that can't be read keeps its value; it never throws.
 */
export async function applyStoredSettings(): Promise<void> {
  await Promise.all([
    (async () => setSpeechOptions(await getSpeechSettings()))(),
    (async () => useCanvasStore.getState().setStrokeFeedback((await getWritingSettings()).strokeFeedback))(),
    (async () => {
      const ui = await getUiSettings();
      const display = useDisplayStore.getState();
      display.setPoliteVerbs(ui.politeVerbs);
      display.setListFurigana(ui.listFurigana);
      display.setCardFrontReading(ui.cardFrontReading);
    })(),
  ].map((read) => read.catch(() => undefined)));
}
