import { PITCH_NAMES, pitchPattern } from '@/utils/pitch';

/**
 * The reading with a line over the high morae and a tick where the pitch drops, then a faint が for the particle
 * after it, as KanjiApp's PitchAccent (utils/pitch.ts decides the pattern).
 */
export function PitchAccent({ reading, accents }: { reading: string; accents: number[] }) {
  if (accents.length === 0) return null;
  const pattern = pitchPattern(reading, accents[0]);
  const name = PITCH_NAMES[pattern.name];
  const others = accents.slice(1);
  return (
    <p className="pitch" aria-label={`Pitch accent: ${name.english}`}>
      <span lang="ja" className="pitch-morae">
        {pattern.morae.map((mora, i) => (
          <span key={i} className={`mora${pattern.high[i] ? ' high' : ''}${pattern.dropAfter === i ? ' drop' : ''}`}>
            {mora}
          </span>
        ))}
        <span className={`mora particle${pattern.particleHigh ? ' high' : ''}`}>が</span>
      </span>
      <span className="muted">
        {name.japanese} · {name.english}
        {others.length > 0 ? ` · also [${others.join(', ')}]` : ''}
      </span>
    </p>
  );
}
