import { useLocalSearchParams } from 'expo-router';

import { ComingSoon } from '@/components/ComingSoon';

// Placeholder until the client supplies the legal text.
export default function LegalScreen() {
  const { page } = useLocalSearchParams<{ page: string }>();
  return <ComingSoon title={page === 'privacy' ? 'Privacy policy' : 'User agreement'} note="Text to be supplied." />;
}
