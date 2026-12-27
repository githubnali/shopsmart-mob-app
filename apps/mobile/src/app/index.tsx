import { Redirect } from 'expo-router';

import OnboardingScreen from '@/app/onboarding';
import { useLoggedIn } from '@/features/auth/session';

/**
 * The first page: Home for someone who is still logged in, and the welcome pages for everyone else.
 * The router also comes here when a private page is opened without a login. A redirect to /onboarding
 * is lost at that moment and leaves an empty page, so the welcome pages are shown here directly.
 */
export default function Index() {
  return useLoggedIn() ? <Redirect href="/home" /> : <OnboardingScreen />;
}
