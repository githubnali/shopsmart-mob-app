import { useLocalSearchParams } from 'expo-router';

import { ComingSoon } from '@/components/ComingSoon';

/** Shown for links on Home that have no real screen yet. */
export default function ComingSoonScreen() {
  const { title = 'Coming soon' } = useLocalSearchParams<{ title?: string }>();
  return <ComingSoon title={title} note="This screen is coming soon." fallback="/home" />;
}
