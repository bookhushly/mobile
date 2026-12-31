import { ArrowLeft } from 'lucide-react-native';

import { IconButton } from '@/shared/ui';

export function BackButton({ onPress }: { onPress: () => void }) {
  return <IconButton icon={ArrowLeft} accessibilityLabel="Back" onPress={onPress} />;
}
