import { requireOptionalNativeModule } from 'expo';

/**
 * Apple's on-device translation of Japanese to English (docs/songs.md 14), for the song lines that have no human
 * translation. Native side: modules/kanji-translate (iOS 26, only in the installed app). Without it (Jest, the PC
 * reader, an older iOS) the availability is 'unsupported' and `machineTranslate` throws a `MachineTranslateError`.
 */
interface KanjiTranslateModule {
  availability(): Promise<string>;
  model?(): Promise<string>;
  translate(lines: string[]): Promise<string[]>;
}

/** 'installed': Japanese and English are on the device. 'supported': they could be downloaded in Settings. */
export type MachineAvailability = 'installed' | 'supported' | 'unsupported';

export class MachineTranslateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MachineTranslateError';
  }
}

const native = requireOptionalNativeModule<KanjiTranslateModule>('KanjiTranslate');

export async function machineTranslationAvailability(): Promise<MachineAvailability> {
  if (!native) return 'unsupported';
  try {
    const status = await native.availability();
    return status === 'installed' || status === 'supported' ? status : 'unsupported';
  } catch {
    return 'unsupported';
  }
}

/** 'fluent': Apple Intelligence translates (iOS 26.4, a phone that has it). 'standard': Apple's older models. */
export type MachineModel = 'fluent' | 'standard';

export async function machineTranslationModel(): Promise<MachineModel> {
  try {
    return (await native?.model?.()) === 'fluent' ? 'fluent' : 'standard';
  } catch {
    return 'standard';
  }
}

/** The English of each line in the same order (an empty line gives ""). */
export async function machineTranslate(lines: readonly string[]): Promise<string[]> {
  if (!native) throw new MachineTranslateError('Machine translation needs the installed app on iOS 26.');
  try {
    const result = await native.translate([...lines]);
    if (!Array.isArray(result) || result.length !== lines.length) throw new MachineTranslateError('The translation came back incomplete.');
    return result.map((t) => (typeof t === 'string' ? t : ''));
  } catch (error) {
    if (error instanceof MachineTranslateError) throw error;
    throw new MachineTranslateError(error instanceof Error ? error.message : 'The translation failed.');
  }
}
