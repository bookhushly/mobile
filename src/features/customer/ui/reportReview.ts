import { Alert, Linking } from 'react-native';

import { SUPPORT_EMAIL } from '@/features/customer/ui/noraWords';

/** A review that shouldn't be there: an email to support that already says which one it is. */
export function reportReview(id: string): void {
  const subject = encodeURIComponent(`Report a review ${id}`);
  Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=${subject}`).catch(() => {
    // No mail app (common on iPads): say where to write instead of doing nothing.
    Alert.alert('Report this review', `Email ${SUPPORT_EMAIL} and mention review ${id}.`);
  });
}
