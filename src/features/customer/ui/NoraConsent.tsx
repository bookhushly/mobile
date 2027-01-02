import type { ReactElement } from 'react';
import { Alert, Linking } from 'react-native';

import {
  CONSENT_AGREE,
  CONSENT_LINES,
  CONSENT_TITLE,
  EMAIL_INSTEAD,
  SUPPORT_EMAIL,
} from '@/features/customer/ui/noraWords';
import { Button, PageTitle, Screen, Stack, Text } from '@/shared/ui';

function emailInstead() {
  Linking.openURL(`mailto:${SUPPORT_EMAIL}`).catch(() => {
    Alert.alert(EMAIL_INSTEAD, `Write to ${SUPPORT_EMAIL}.`);
  });
}

/** Before the first chat: what happens to what they write, and a way to us that isn't an AI. */
export function NoraConsent({ header, onAgree }: { header: ReactElement; onAgree: () => void }) {
  return (
    <Screen
      scroll
      gap="section"
      header={header}
      footer={
        <>
          <Button label={CONSENT_AGREE} onPress={onAgree} testID="nora-agree" />
          <Button variant="tonal" label={EMAIL_INSTEAD} onPress={emailInstead} />
        </>
      }
    >
      <PageTitle title={CONSENT_TITLE} />
      <Stack gap="s5">
        {CONSENT_LINES.map((l) => (
          <Text key={l} variant="body">
            {l}
          </Text>
        ))}
      </Stack>
    </Screen>
  );
}
