import * as ImagePicker from 'expo-image-picker';
import { ImageIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Alert } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { hasNativeInput, recognizeText } from '@/services/nativeInput';

interface PhotoTextButtonProps {
  /** The lines found, in reading order. */
  onText: (lines: string[]) => void;
  /** The button's label; "Text from a photo" by default. */
  label?: string;
  /** Filled for the screen's main action (Words from a photo); outline by default. */
  variant?: 'filled' | 'outline';
}

/**
 * "Text from a photo": pick a photo or screenshot and read its Japanese text on the device. Only in the
 * installed app (without the native module it can't read images); renders nothing then.
 */
export function PhotoTextButton({ onText, label = 'Text from a photo', variant = 'outline' }: PhotoTextButtonProps) {
  const [busy, setBusy] = useState(false);
  if (!hasNativeInput) return null;

  const pick = async () => {
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    const uri = picked.canceled ? null : picked.assets[0]?.uri;
    if (!uri) return;
    setBusy(true);
    try {
      const lines = await recognizeText(uri);
      if (lines.length === 0) Alert.alert('No Japanese text found', 'Try a sharper or closer picture.');
      else onText(lines);
    } catch (e) {
      Alert.alert('Could not read the picture', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <FilledButton
      label={busy ? 'Reading…' : label}
      icon={ImageIcon}
      variant={variant}
      disabled={busy}
      onPress={() => void pick()}
    />
  );
}
