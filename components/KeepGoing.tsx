import { View } from 'react-native';

import { ListRow } from '@/components/ListRow';
import { Section } from '@/components/Section';

export interface KeepGoingOption {
  label: string;
  /** One line on what it does, e.g. "Doesn't move kanji up". */
  detail: string;
  onPress: () => void;
}

/** "Keep going" choices on a session summary: more practice, or more new items than the daily limit. */
export function KeepGoing({ options }: { options: KeepGoingOption[] }) {
  if (options.length === 0) return null;
  return (
    <Section title="Keep going">
      <View>
        {options.map((option, i) => (
          <ListRow
            key={option.label}
            title={option.label}
            detail={option.detail}
            accessibilityLabel={option.label}
            accessibilityHint={option.detail}
            onPress={option.onPress}
            last={i === options.length - 1}
          />
        ))}
      </View>
    </Section>
  );
}
