import { displayText, segments } from '@/features/customer/domain/nora';
import { openWeb } from '@/features/customer/ui/links';
import { Text } from '@/shared/ui';
import type { ColorRole } from '@/shared/theme';

type Props = {
  text: string;
  tone?: ColorRole;
  /**
   * Long-press to copy. Off for replies: on iOS a selectable Text becomes a text view that
   * swallows taps on links nested in it.
   */
  selectable?: boolean;
  testID?: string;
};

// A reply's text: line breaks kept, only bookhushly.com https links tappable (in-app browser),
// every other link shown as plain text with its real URL.
export function NoraText({ text, tone = 'textPrimary', selectable = false, testID }: Props) {
  return (
    <Text variant="body" tone={tone} selectable={selectable} testID={testID}>
      {segments(displayText(text)).map((s, i) =>
        s.type === 'text' ? (
          s.text
        ) : (
          <Text
            // Segments never move: the index is their identity.
            key={i}
            variant="body"
            tone={tone === 'textPrimary' ? 'linkText' : tone}
            accessibilityRole="link"
            style={{ textDecorationLine: 'underline' }}
            onPress={() => {
              openWeb(s.url);
            }}
          >
            {s.text}
          </Text>
        ),
      )}
    </Text>
  );
}
