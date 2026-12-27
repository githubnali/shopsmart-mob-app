import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from '@expo-google-fonts/inter';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';

import { ToastHost } from '@/components/Toast';
import { restoreLogin } from '@/features/auth/authApi';
import { useLoggedIn } from '@/features/auth/session';
import { CatalogGate } from '@/features/catalog/CatalogGate';
import { colors } from '@/theme/tokens';

// Keep the splash screen visible until the fonts are ready and we know whether someone is logged in.
SplashScreen.preventAutoHideAsync();

/** Pages that open only for someone who is logged in. Add every new page here, unless it is for everyone. */
const privatePages = [
  '(tabs)',
  'about',
  'account/delete',
  'account/index',
  'account/recovery-phone',
  'account/verify',
  'brands',
  'cart',
  'categories',
  'checkout/add-address',
  'checkout/add-card',
  'checkout/address',
  'checkout/payment',
  'checkout/success',
  'inbox',
  'listing/[tag]',
  'notifications',
  'offers',
  'order/[id]',
  'payment-methods',
  'product/[id]',
  'rate',
  'request/[id]',
  'reviews/[id]',
  'reviews/write/[id]',
  'search/camera',
  'search/index',
  'search/matches',
  'search/results',
  'trending',
  'wishlist',
];

/** Root layout: loads fonts, looks for the login from last time and sets up stack navigation for every screen in src/app. */
export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  const [loginChecked, setLoginChecked] = useState(false);
  const loggedIn = useLoggedIn();
  const ready = (fontsLoaded || !!fontError) && loginChecked;

  useEffect(() => {
    restoreLogin().finally(() => setLoginChecked(true));
  }, []);

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenLayout={({ route, children }) =>
          privatePages.includes(route.name) ? <CatalogGate>{children}</CatalogGate> : children
        }
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
        }}>
        <Stack.Protected guard={loggedIn}>
          {privatePages.map((name) => (
            <Stack.Screen key={name} name={name} />
          ))}
        </Stack.Protected>
      </Stack>
      <ToastHost />
    </>
  );
}
