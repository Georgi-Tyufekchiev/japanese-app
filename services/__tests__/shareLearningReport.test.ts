const mockWrite = jest.fn();
const mockCreate = jest.fn();
const mockDelete = jest.fn();
const mockShareAsync = jest.fn();
const mockIsAvailableAsync = jest.fn();
const mockBuildLearningReport = jest.fn();

jest.mock('expo-file-system', () => ({
  File: jest.fn().mockImplementation((_path, name) => ({
    uri: `file:///cache/${name}`,
    create: mockCreate,
    write: mockWrite,
    delete: mockDelete,
  })),
  Paths: { cache: '/cache' },
}));
jest.mock('expo-sharing', () => ({
  __esModule: true,
  isAvailableAsync: mockIsAvailableAsync,
  shareAsync: mockShareAsync,
}));
jest.mock('../learningReport', () => ({ buildLearningReport: mockBuildLearningReport }));

const { shareLearningReport } = jest.requireActual<typeof import('../shareLearningReport')>('../shareLearningReport');

describe('shareLearningReport', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsAvailableAsync.mockResolvedValue(true);
    mockBuildLearningReport.mockResolvedValue({ version: 1, dailyMetrics: [] });
    mockShareAsync.mockResolvedValue(undefined);
    mockWrite.mockResolvedValue(undefined);
  });

  it('writes the report JSON locally and opens the native share sheet', async () => {
    const now = new Date('2026-03-20T12:30:00.000Z');
    await shareLearningReport(now);

    expect(mockBuildLearningReport).toHaveBeenCalledWith(now);
    expect(mockCreate).toHaveBeenCalledWith({ overwrite: true });
    expect(mockWrite).toHaveBeenCalledWith(JSON.stringify({ version: 1, dailyMetrics: [] }, null, 2));
    expect(mockDelete).toHaveBeenCalledTimes(1);
    expect(mockShareAsync).toHaveBeenCalledWith('file:///cache/kanjiapp-learning-report-2026-03-20.json', {
      mimeType: 'application/json',
      UTI: 'public.json',
      dialogTitle: 'Share learning report',
    });
  });

  it('fails clearly when sharing is unavailable', async () => {
    mockIsAvailableAsync.mockResolvedValue(false);
    await expect(shareLearningReport()).rejects.toThrow('Sharing is not available on this device.');
    expect(mockBuildLearningReport).not.toHaveBeenCalled();
  });

  it('uses the local calendar day in the filename', async () => {
    const now = new Date(2026, 2, 20, 0, 30);
    await shareLearningReport(now);
    expect(mockShareAsync).toHaveBeenCalledWith(expect.stringContaining('2026-03-20'), expect.anything());
  });

  it('propagates report, file and share errors to the settings screen', async () => {
    mockBuildLearningReport.mockRejectedValueOnce(new Error('database unavailable'));
    await expect(shareLearningReport()).rejects.toThrow('database unavailable');

    mockBuildLearningReport.mockResolvedValueOnce({});
    mockWrite.mockRejectedValueOnce(new Error('disk full'));
    await expect(shareLearningReport()).rejects.toThrow('disk full');

    mockWrite.mockResolvedValueOnce(undefined);
    mockShareAsync.mockRejectedValueOnce(new Error('share failed'));
    await expect(shareLearningReport()).rejects.toThrow('share failed');
  });
});
