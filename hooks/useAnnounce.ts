import { useEffect } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Says a result to VoiceOver when it appears or changes (`accessibilityLiveRegion` is Android only). Null says nothing;
 * the same line is said again only after it has gone.
 */
export function useAnnounce(text: string | null): void {
  useEffect(() => {
    if (text) AccessibilityInfo.announceForAccessibility(text);
  }, [text]);
}
