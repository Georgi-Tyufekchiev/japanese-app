import type { Segment } from '@/components/SegmentedControl';
import type { MetKind } from '@/utils/songCounts';

export const MET_SEGMENTS: readonly Segment<MetKind>[] = [
  { key: 'kanji', label: 'Kanji' },
  { key: 'words', label: 'Words' },
  { key: 'grammar', label: 'Grammar' },
];
