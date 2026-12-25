import { openWeb } from '@/features/customer/ui/links';
import { Button, ErrorState, Stack } from '@/shared/ui';

type Props = { title: string; url: string; onRetry: () => void };

/** A page of the website's words didn't load: try again, or read it on the website. */
export function LoadFailed({ title, url, onRetry }: Props) {
  return (
    <Stack gap="s3">
      <ErrorState title={title} message="Check your connection and try again." onRetry={onRetry} />
      <Button
        variant="tonal"
        label="Read it on bookhushly.com"
        onPress={() => {
          openWeb(url);
        }}
      />
    </Stack>
  );
}
