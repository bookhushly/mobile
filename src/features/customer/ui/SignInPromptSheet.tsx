import { useRef, useState } from 'react';
import { Linking, Platform } from 'react-native';

import { useSignInPrompt, type SignInReason } from '@/features/customer/hooks/useSignInPrompt';
import { EMAIL_SUPPORT, SUPPORT_EMAIL } from '@/features/customer/ui/noraWords';
import { Button, Sheet, Text, TextLink, useAnnounce } from '@/shared/ui';

const COPY: Record<SignInReason, { title: string; body: string }> = {
  book: {
    title: 'Sign in to book',
    body: 'We keep your booking and tickets in your account. Your choices stay as you made them.',
  },
  save: {
    title: 'Sign in to save',
    body: 'We’ll save this to your account as soon as you’ve signed in.',
  },
  help: {
    title: 'Sign in to chat with Nora',
    body: 'Nora answers questions about bookings, payments and your account, and can get you to a person.',
  },
  waitlist: {
    title: 'Sign in to join the waitlist',
    body: 'We’ll let you know in your account if tickets come back.',
  },
  follow: {
    title: 'Sign in to follow',
    body: 'We’ll tell you in your account when they post a new event.',
  },
};

function emailSupport() {
  void Linking.openURL(`mailto:${SUPPORT_EMAIL}`).catch(() => undefined);
}

type Props = { onCreateAccount: () => void; onSignIn: () => void };

export function SignInPromptSheet({ onCreateAccount, onSignIn }: Props) {
  const reason = useSignInPrompt((s) => s.reason);
  const dismiss = useSignInPrompt((s) => s.dismiss);
  const proceed = useSignInPrompt((s) => s.proceed);
  // The copy stays on the sheet while it slides away.
  const [shown, setShown] = useState<SignInReason>(reason ?? 'save');
  if (reason !== null && reason !== shown) setShown(reason);
  const afterDismiss = useRef<(() => void) | null>(null);
  useAnnounce(reason === null ? null : COPY[reason].title, true);

  // iOS can't present the next screen while this modal is closing; Android has no dismiss event.
  const leaveTo = (navigate: () => void) => {
    proceed();
    if (Platform.OS === 'ios') afterDismiss.current = navigate;
    else navigate();
  };

  const copy = COPY[shown];
  return (
    <Sheet
      visible={reason !== null}
      title={copy.title}
      onClose={dismiss}
      onDismissed={() => {
        const navigate = afterDismiss.current;
        afterDismiss.current = null;
        navigate?.();
      }}
      testID="sign-in-prompt"
      footer={
        <>
          <Button
            label="Create account"
            onPress={() => {
              leaveTo(onCreateAccount);
            }}
          />
          <Button
            label="Sign in"
            variant="secondary"
            onPress={() => {
              leaveTo(onSignIn);
            }}
          />
          <Button label="Not now" variant="ghost" onPress={dismiss} />
        </>
      }
    >
      <Text variant="body">{copy.body}</Text>
      {shown === 'help' ? (
        <TextLink
          label={EMAIL_SUPPORT}
          accessibilityLabel={`${EMAIL_SUPPORT}, opens your email app`}
          onPress={emailSupport}
          testID="sign-in-email-support"
        />
      ) : null}
    </Sheet>
  );
}
