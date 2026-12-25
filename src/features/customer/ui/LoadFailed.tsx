import { View } from 'react-native';

import { loadFailedMessage } from '@/features/customer/ui/discoverLabels';
import { openWeb } from '@/features/customer/ui/links';
import type { ApiError } from '@/shared/lib/errors';
import { Button, ErrorState, Stack, useAnnounce } from '@/shared/ui';

type Props = { title: string; url: string; error: ApiError | null; onRetry: () => void };

const READ_ON_WEB = 'Read it on bookhushly.com';

/** A page of the website's words didn't load: try again, or read it on the website. */
export function LoadFailed({ title, url, error, onRetry }: Props) {
  // An answer this version of the app can't read: trying again brings the same one.
  const unreadable = error?.kind === 'validation';
  const message = unreadable
    ? 'This version of the app can’t show it. You can read it on our website.'
    : loadFailedMessage(error);
  useAnnounce(`${title}. ${message}`, true);
  const readOnWeb = () => {
    openWeb(url);
  };
  if (unreadable)
    return (
      <ErrorState title={title} message={message} retryLabel={READ_ON_WEB} onRetry={readOnWeb} />
    );
  return (
    <Stack gap="s3">
      <ErrorState title={title} message={message} onRetry={onRetry} />
      <View style={{ alignItems: 'center' }}>
        <Button variant="tonal" label={READ_ON_WEB} onPress={readOnWeb} />
      </View>
    </Stack>
  );
}
