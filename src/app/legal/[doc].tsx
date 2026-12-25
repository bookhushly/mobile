import { Redirect, router, useLocalSearchParams } from 'expo-router';

import { LegalScreen } from '@/features/customer/screens/LegalScreen';
import { legalSlug } from '@/features/customer/schemas/content';
import { DensityProvider } from '@/shared/ui/DensityProvider';

export { ScreenError as ErrorBoundary } from '@/shared/ui/ScreenError';

// Outside every guard: people read these before they have an account, from Sign in and Create
// account, as well as from Account.
export default function LegalRoute() {
  const { doc } = useLocalSearchParams<{ doc: string }>();
  const slug = legalSlug.safeParse(doc);
  if (!slug.success) return <Redirect href="/" />;
  return (
    <DensityProvider density="customer">
      <LegalScreen
        slug={slug.data}
        onBack={() => {
          if (router.canGoBack()) router.back();
          else router.replace('/');
        }}
      />
    </DensityProvider>
  );
}
