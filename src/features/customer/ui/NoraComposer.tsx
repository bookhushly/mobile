import { ArrowUp } from 'lucide-react-native';
import { TextInput, View } from 'react-native';

import { NORA_COUNTER_FROM, NORA_MAX_CHARS } from '@/features/customer/domain/nora';
import { CharCounter } from '@/features/customer/ui/CharCounter';
import { COMPOSER_LABEL, COMPOSER_PLACEHOLDER, SEND } from '@/features/customer/ui/noraWords';
import { borderWidth, color, radius, space, typeVariants } from '@/shared/theme';
import { fontFamily } from '@/shared/theme/fonts';
import { IconButton, Text, TextLink } from '@/shared/ui';

type Props = {
  value: string;
  onChange: (text: string) => void;
  onSend: () => void;
  /** Sending is possible at all (not busy, not stopped by the limit). */
  enabled: boolean;
  /** Why sending is stopped, shown above the field. */
  note?: string | null;
  /** A quiet line above the field (the AI notice before the first message). */
  hint?: string | null;
  /** Another way to reach us, under the note (Nora switched off: email support). */
  noteLink?: { label: string; accessibilityLabel: string; onPress: () => void } | null;
};

const body = typeVariants.body;
// About five lines, then the field scrolls.
const MAX_FIELD = body.lineHeight * 5 + space.s5;

// The footer: a growing field, the counter after 400 characters, and Send, the screen's primary.
export function NoraComposer({
  value,
  onChange,
  onSend,
  enabled,
  note = null,
  hint = null,
  noteLink = null,
}: Props) {
  const empty = value.trim() === '';
  return (
    <View style={{ gap: space.s2 }}>
      {hint === null ? null : (
        <Text variant="caption" tone="textSecondary" testID="nora-ai-notice">
          {hint}
        </Text>
      )}
      {note === null ? null : (
        <Text variant="bodySm" tone="textSecondary" testID="nora-composer-note">
          {note}
        </Text>
      )}
      {noteLink === null ? null : (
        <TextLink
          label={noteLink.label}
          accessibilityLabel={noteLink.accessibilityLabel}
          onPress={noteLink.onPress}
          testID="nora-note-link"
        />
      )}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.s3 }}>
        <TextInput
          testID="nora-input"
          accessibilityLabel={COMPOSER_LABEL}
          placeholder={COMPOSER_PLACEHOLDER}
          placeholderTextColor={color.textMuted}
          value={value}
          onChangeText={onChange}
          maxLength={NORA_MAX_CHARS}
          multiline
          editable={enabled || note === null}
          maxFontSizeMultiplier={body.maxScale}
          style={{
            flex: 1,
            maxHeight: MAX_FIELD,
            minHeight: space.s10,
            paddingHorizontal: space.s5,
            paddingTop: space.s5,
            paddingBottom: space.s5,
            borderRadius: radius.r4,
            borderCurve: 'continuous',
            borderWidth: borderWidth.hairline,
            borderColor: color.borderStrong,
            backgroundColor: color.surface,
            color: color.textPrimary,
            fontFamily: fontFamily(body.font, body.weight),
            fontSize: body.size,
            lineHeight: body.lineHeight,
          }}
        />
        <IconButton
          testID="nora-send"
          icon={ArrowUp}
          variant="filled"
          accessibilityLabel={SEND}
          disabled={!enabled || empty}
          onPress={onSend}
        />
      </View>
      {value.length >= NORA_COUNTER_FROM ? (
        <View style={{ alignItems: 'flex-end' }}>
          <CharCounter length={value.length} max={NORA_MAX_CHARS} testID="nora-counter" />
        </View>
      ) : null}
    </View>
  );
}
