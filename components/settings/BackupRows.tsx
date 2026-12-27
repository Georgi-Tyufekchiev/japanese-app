import { Download, History, Merge, Upload } from 'lucide-react-native';

import { ListRow } from '@/components/ListRow';
import { backupAgeText } from '@/utils/backupReminder';

export type BusyAction = 'export' | 'import' | 'merge' | 'report' | null;

interface BackupRowsProps {
  /** What is running: every row waits for it, and its own row says so. */
  busy: BusyAction;
  /** undefined while loading. */
  lastBackupAt: string | null | undefined;
  onExport: () => void;
  onMerge: () => void;
  onRestore: () => void;
  onSafetyCopies: () => void;
}

/**
 * Export, merge, restore and safety copies, each its own row; the two that replace data say so under their name.
 * The work and its confirmations stay in the Settings screen.
 */
export function BackupRows({ busy, lastBackupAt, onExport, onMerge, onRestore, onSafetyCopies }: BackupRowsProps) {
  const disabled = busy !== null;
  return (
    <>
      <ListRow
        icon={Download}
        title={busy === 'export' ? 'Exporting…' : 'Export progress'}
        detail={lastBackupAt !== undefined ? backupAgeText(lastBackupAt, new Date()) : undefined}
        disabled={disabled}
        onPress={onExport}
      />
      <ListRow
        icon={Merge}
        title={busy === 'merge' ? 'Merging…' : 'Merge a backup file'}
        detail="Nothing is replaced"
        disabled={disabled}
        onPress={onMerge}
      />
      <ListRow
        icon={Upload}
        title={busy === 'import' ? 'Restoring…' : 'Restore from backup'}
        detail="Replaces your data with the file"
        disabled={disabled}
        onPress={onRestore}
      />
      <ListRow
        icon={History}
        title="Restore a safety copy"
        detail="Replaces your data with an earlier copy"
        disabled={disabled}
        onPress={onSafetyCopies}
      />
    </>
  );
}
