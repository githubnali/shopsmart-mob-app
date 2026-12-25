import { router } from 'expo-router';

/** Opens a "coming soon" page for something that has no real screen yet. */
export function openComingSoon(title: string) {
  router.push({ pathname: '/coming-soon', params: { title } });
}
