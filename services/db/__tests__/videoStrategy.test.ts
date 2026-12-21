import { getVideoStrategy, setVideoStrategy } from '../deviceState';

const mockRows = new Map<string, string>();
const mockDb = {
  execAsync: jest.fn(async () => undefined),
  getFirstAsync: jest.fn(async (_sql: string, key: string) => (mockRows.has(key) ? { value: mockRows.get(key) } : null)),
  runAsync: jest.fn(async (_sql: string, key: string, value: string) => {
    mockRows.set(key, value);
  }),
};
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));

beforeEach(() => mockRows.clear());

describe('the stored video strategy (device_state)', () => {
  it('is the default until one is chosen', async () => {
    expect(await getVideoStrategy()).toBe('html-local');
  });

  it('keeps the chosen strategy', async () => {
    await setVideoStrategy('embed-top');
    expect(mockRows.get('videoStrategy')).toBe('embed-top');
    expect(await getVideoStrategy()).toBe('embed-top');
  });

  it('falls back to the default for a value it does not know, or hosted without an address', async () => {
    mockRows.set('videoStrategy', 'gone');
    expect(await getVideoStrategy()).toBe('html-local');
    mockRows.set('videoStrategy', 'hosted');
    expect(await getVideoStrategy()).toBe('html-local');
  });
});
