import type { LucideIcon } from 'lucide-react-native';

import { ListRow } from '@/components/ListRow';

interface ReviewRowProps {
  icon: LucideIcon;
  title: string;
  /** One line under the title, e.g. "3 to revisit: 日 月 火" or "4 lists". */
  detail?: string;
  disabled?: boolean;
  accessibilityLabel: string;
  onPress: () => void;
}

/** One row of the Review tab's Practice list. */
export function ReviewRow({ icon, title, detail, disabled, accessibilityLabel, onPress }: ReviewRowProps) {
  return (
    <ListRow
      icon={icon}
      title={title}
      detail={detail}
      disabled={disabled}
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
    />
  );
}
