describe('kanji-translate without the native module', () => {
  it('is unsupported and throws a typed error', async () => {
    const { machineTranslationAvailability, machineTranslate, MachineTranslateError } = require('../src') as typeof import('../src');
    expect(await machineTranslationAvailability()).toBe('unsupported');
    await expect(machineTranslate(['一'])).rejects.toBeInstanceOf(MachineTranslateError);
  });
});

describe('kanji-translate with a native module', () => {
  const load = async (native: unknown): Promise<typeof import('../src')> => {
    let loaded: typeof import('../src') | undefined;
    jest.isolateModules(() => {
      jest.doMock('expo', () => ({ requireOptionalNativeModule: () => native }));
      loaded = require('../src') as typeof import('../src');
    });
    return loaded as typeof import('../src');
  };

  it('passes the availability through and treats anything else as unsupported', async () => {
    expect(await (await load({ availability: async () => 'installed' })).machineTranslationAvailability()).toBe('installed');
    expect(await (await load({ availability: async () => 'supported' })).machineTranslationAvailability()).toBe('supported');
    expect(await (await load({ availability: async () => 'weird' })).machineTranslationAvailability()).toBe('unsupported');
    expect(await (await load({ availability: async () => Promise.reject(new Error('x')) })).machineTranslationAvailability()).toBe('unsupported');
  });

  it('says which model translates; a build without the question has the older one', async () => {
    expect(await (await load({ model: async () => 'fluent' })).machineTranslationModel()).toBe('fluent');
    expect(await (await load({ model: async () => Promise.reject(new Error('x')) })).machineTranslationModel()).toBe('standard');
    expect(await (await load({})).machineTranslationModel()).toBe('standard');
  });

  it('keeps the order and the count, and rejects a short answer', async () => {
    const ok = await load({ translate: async (lines: string[]) => lines.map((l) => (l === '' ? '' : `E ${l}`)) });
    expect(await ok.machineTranslate(['一', '', '二'])).toEqual(['E 一', '', 'E 二']);
    const short = await load({ translate: async () => ['only one'] });
    await expect(short.machineTranslate(['一', '二'])).rejects.toBeInstanceOf(short.MachineTranslateError);
    const failing = await load({ translate: async () => Promise.reject(new Error('not installed')) });
    await expect(failing.machineTranslate(['一'])).rejects.toThrow('not installed');
  });
});
