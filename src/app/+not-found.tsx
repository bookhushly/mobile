import { router } from 'expo-router';

import { EmptyState, Screen } from '@/shared/ui';

/** A link to a page this version doesn't have (an old link, or one for a newer version). */
export default function NotFoundRoute() {
  return (
    <Screen>
      <EmptyState
        title="This page isn’t in the app"
        titleRole="header"
        message="The link may be old, or the app may need an update."
        action={{
          label: 'Go to the start',
          onPress: () => {
            // The start sends each person to their own first page.
            router.replace('/');
          },
        }}
        testID="not-found"
      />
    </Screen>
  );
}
