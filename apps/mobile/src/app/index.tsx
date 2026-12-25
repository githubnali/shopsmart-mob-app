import { Redirect } from 'expo-router';

/**
 * App entry point.
 * Next step: show onboarding only on first launch, send logged-in users to Home,
 * and everyone else to Login.
 */
export default function Index() {
  return <Redirect href="/onboarding" />;
}
