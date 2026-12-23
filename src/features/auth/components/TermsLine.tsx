import { PRIVACY_URL, TERMS_URL } from '@/shared/config/store';
import { Text } from '@/shared/ui';

// Footer line under the Sign in and Create account forms, where the agreement happens: one centred
// paragraph of fine print with the two links nested in it, so it wraps like a sentence. (As separate
// 48 pt link boxes in a wrapping row, "Privacy policy" dropped to its own line with a gap above it.)
// Inline links in a sentence are WCAG 2.5.8's own exception to the target size. A no-break space
// keeps "Privacy policy" on one line.
export function TermsLine({ onOpenLink }: { onOpenLink: (url: string) => void }) {
  return (
    <Text variant="bodySm" tone="textSecondary" align="center">
      By continuing you agree to our{' '}
      <Text
        variant="bodySm"
        tone="linkText"
        accessibilityRole="link"
        style={{ textDecorationLine: 'underline' }}
        onPress={() => {
          onOpenLink(TERMS_URL);
        }}
      >
        Terms
      </Text>{' '}
      and{' '}
      <Text
        variant="bodySm"
        tone="linkText"
        accessibilityRole="link"
        style={{ textDecorationLine: 'underline' }}
        onPress={() => {
          onOpenLink(PRIVACY_URL);
        }}
      >
        {'Privacy\u00A0policy'}
      </Text>
      .
    </Text>
  );
}
