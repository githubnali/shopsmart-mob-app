import { Tabs } from 'expo-router/js-tabs';

import { TabBar } from '@/components/TabBar';
import { useInboxUpdates } from '@/features/inbox/inbox';
import { colors } from '@/theme/tokens';

/** The main screens. Search and Cart are also in the bottom menu, but open as pages of their own. */
export default function TabsLayout() {
  useInboxUpdates();
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.background } }}>
      <Tabs.Screen name="home" />
      <Tabs.Screen name="orders" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
