import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { ClipboardPaste } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { InfoButton } from '@/components/InfoButton';
import { Fonts, Radius, SECTION_TITLE_STYLE, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { parseYouTubeId } from '@/utils/youtubeId';

interface VideoLinkFormProps {
  /** The video the song has now; shown as a link in the field. */
  initialVideoId?: string | null;
  /** Save with the video's id, or null for "No video". The parent leaves the screen. */
  onSave: (videoId: string | null) => void;
  busy?: boolean;
}

/** The Video step of Add a song and Video link: a link field with Paste, Save and No video. */
export function VideoLinkForm({ initialVideoId = null, onSave, busy = false }: VideoLinkFormProps) {
  const { colors } = useTheme();
  const [text, setText] = useState(initialVideoId ? `https://youtu.be/${initialVideoId}` : '');
  const videoId = parseYouTubeId(text);
  const invalid = text.trim() !== '' && videoId === null;

  const paste = async () => {
    try {
      setText((await Clipboard.getStringAsync()).trim());
    } catch {
      // No clipboard access: the learner types or long-presses the field instead.
    }
  };

  return (
    <View style={styles.form}>
      <View style={styles.titleRow}>
        <Text accessibilityRole="header" style={[SECTION_TITLE_STYLE, { color: colors.textSecondary }]}>
          Video
        </Text>
        <InfoButton title="Video link" text="YouTube app → Share → Copy link" />
      </View>
      <View style={styles.linkRow}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="YouTube link"
          placeholderTextColor={colors.textSecondary}
          style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          clearButtonMode="while-editing"
          accessibilityLabel="YouTube link"
        />
        <FilledButton label="Paste" icon={ClipboardPaste} variant="outline" size="small" onPress={() => void paste()} />
      </View>
      {invalid ? (
        <Text accessibilityLiveRegion="polite" style={[styles.note, { color: colors.amberText }]}>
          Not a YouTube link
        </Text>
      ) : null}
      <FilledButton
        label="Save"
        disabled={busy || videoId === null}
        onPress={() => {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          onSave(videoId);
        }}
      />
      <FilledButton label="No video" variant="outline" disabled={busy} onPress={() => onSave(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  form: {
    gap: Spacing.sm,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  input: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    fontFamily: Fonts.ui,
    fontSize: Type.md,
  },
  note: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 18,
  },
});
