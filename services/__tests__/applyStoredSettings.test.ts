import { useCanvasStore } from '@/store/canvasStore';
import { useDisplayStore } from '@/store/displayStore';

import { applyStoredSettings } from '../applyStoredSettings';

jest.mock('@/services/db', () => ({
  getSpeechSettings: jest.fn(),
  getUiSettings: jest.fn(),
  getWritingSettings: jest.fn(),
}));
jest.mock('@/utils/speech', () => ({ setSpeechOptions: jest.fn() }));

const db = jest.requireMock('@/services/db') as Record<'getSpeechSettings' | 'getUiSettings' | 'getWritingSettings', jest.Mock>;
const { setSpeechOptions } = jest.requireMock('@/utils/speech') as { setSpeechOptions: jest.Mock };

it('puts the stored settings in memory, and keeps a value it cannot read', async () => {
  db.getSpeechSettings.mockResolvedValue({ autoPlay: false });
  db.getUiSettings.mockResolvedValue({ politeVerbs: false, listFurigana: false, cardFrontReading: true });
  db.getWritingSettings.mockRejectedValue(new Error('closed'));
  useCanvasStore.getState().togglePencilMode();

  await applyStoredSettings();

  expect(setSpeechOptions).toHaveBeenCalledWith({ autoPlay: false });
  expect(useDisplayStore.getState()).toMatchObject({ politeVerbs: false, listFurigana: false, cardFrontReading: true });
  expect(useCanvasStore.getState()).toMatchObject({ strokeFeedback: true, pencilMode: true });
});
