import { Image, type ImageProps } from 'expo-image';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { messageOf } from '@/api/client';
import { LoadGate } from '@/components/LoadGate';
import { ScreenHeader } from '@/components/ScreenHeader';
import { showToast } from '@/components/Toast';
import { Toggle } from '@/components/ui/Toggle';
import { inboxStore, type NotificationCategory, saveChoice } from '@/features/inbox/inbox';
import { colors, fonts, radius, spacing, typography } from '@/theme/tokens';

const settings: { id: NotificationCategory; title: string; text: string; icon: ImageProps['source'] }[] = [
  {
    id: 'ACCOUNT_ALERTS',
    title: 'Account alerts',
    text: 'New logins, password changes and other security messages',
    icon: require('@/assets/images/notifications/account.png'),
  },
  {
    id: 'SHIPMENTS',
    title: 'Your shipments',
    text: 'When your orders are packed, on the way and delivered',
    icon: require('@/assets/images/notifications/shipments.png'),
  },
  {
    id: 'RECOMMENDATIONS',
    title: 'Recommendation for you',
    text: 'Products from the shop that we recommend',
    icon: require('@/assets/images/notifications/recommendations.png'),
  },
  {
    id: 'WAITLISTED_DEALS',
    title: 'Your waitlisted deals',
    text: 'Price drops and items you saved that are back in stock',
    icon: require('@/assets/images/notifications/deals.png'),
  },
  {
    id: 'SHOPPING',
    title: 'Shopping notification',
    text: 'Sales and offers',
    icon: require('@/assets/images/notifications/shopping.png'),
  },
  {
    id: 'COMMUNITY',
    title: 'Shopsmart community',
    text: 'News, tips and updates from the Shopsmart community',
    icon: require('@/assets/images/notifications/community.png'),
  },
];

/** Which messages to get (screen NOTIF-01). Each switch saves as soon as it is tapped. */
export default function NotificationsScreen() {
  return (
    <LoadGate store={inboxStore} title="Notifications" fallback="/profile" failed="Your choices did not open">
      <Choices />
    </LoadGate>
  );
}

function Choices() {
  const insets = useSafeAreaInsets();
  const saved = inboxStore.useState().value?.choices;
  /** Switches that were tapped but are not saved yet. They move at once. */
  const [tapped, setTapped] = useState<Partial<Record<NotificationCategory, boolean>>>({});

  const change = async (id: NotificationCategory, on: boolean) => {
    setTapped((current) => ({ ...current, [id]: on }));
    try {
      await saveChoice(id, on);
    } catch (problem) {
      showToast({ title: 'Could not save', message: messageOf(problem), tone: 'error' });
    }
    // The server's answer counts from now on, unless it was tapped again meanwhile.
    setTapped((current) => (current[id] === on ? { ...current, [id]: undefined } : current));
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <ScreenHeader title="Notifications" fallback="/profile" />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xl }]}
        showsVerticalScrollIndicator={false}>
        <View style={styles.note}>
          <Image
            source={require('@/assets/images/icons/info-filled.png')}
            style={styles.noteIcon}
            tintColor={colors.textPrimary}
          />
          <Text style={styles.noteText}>
            Choose which messages you get behind the bell in the app. Emails about your orders always come.
          </Text>
        </View>

        {settings.map(({ id, title, text, icon }) => (
          <View key={id} style={styles.row}>
            <Image source={icon} style={styles.icon} />
            <View style={styles.text}>
              <Text style={styles.title}>{title}</Text>
              <Text style={styles.description}>{text}</Text>
            </View>
            <Toggle label={title} value={tapped[id] ?? saved?.[id] ?? true} onChange={(on) => change(id, on)} />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center', backgroundColor: colors.background },
  content: { paddingHorizontal: spacing.screen, paddingTop: spacing.lg, gap: spacing.xxl },
  note: {
    flexDirection: 'row',
    gap: spacing.xs,
    paddingLeft: 9,
    paddingRight: spacing.md,
    paddingVertical: spacing.md,
    marginBottom: -4, // the first row sits a little closer than the rows do to each other
    borderRadius: radius.lg,
    backgroundColor: colors.promoBg,
  },
  noteIcon: { width: 24, height: 24, marginTop: -1 },
  noteText: { ...typography.body, lineHeight: 22, flex: 1 },
  row: { flexDirection: 'row', gap: spacing.md },
  icon: { width: 28, height: 28, borderRadius: radius.pill },
  text: { flex: 1 },
  title: { ...typography.button, fontFamily: fonts.medium, color: colors.textPrimary },
  description: { ...typography.caption, lineHeight: 19, marginTop: 2 },
});
