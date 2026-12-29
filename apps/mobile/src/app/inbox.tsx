import { Image, type ImageProps } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { messageOf } from '@/api/client';
import { EmptyState } from '@/components/EmptyState';
import { FormScreen } from '@/components/FormScreen';
import { LoadGate } from '@/components/LoadGate';
import { ScreenHeader } from '@/components/ScreenHeader';
import { showToast } from '@/components/Toast';
import { inboxStore, markAllRead, markRead, type Notice, type NotificationCategory, useNotices, useUnreadCount } from '@/features/inbox/inbox';
import { colors, fonts, radius, spacing, typography } from '@/theme/tokens';
import { dayFromNow, formatTimeAndDay } from '@/utils/date';

const icons: Record<NotificationCategory, ImageProps['source']> = {
  ACCOUNT_ALERTS: require('@/assets/images/notifications/account.png'),
  SHIPMENTS: require('@/assets/images/notifications/shipments.png'),
  RECOMMENDATIONS: require('@/assets/images/notifications/recommendations.png'),
  WAITLISTED_DEALS: require('@/assets/images/notifications/deals.png'),
  SHOPPING: require('@/assets/images/notifications/shopping.png'),
  COMMUNITY: require('@/assets/images/notifications/community.png'),
};

/** Messages about orders, offers and the account, opened with the bell. No design: made in the same style. */
export default function InboxScreen() {
  return (
    <LoadGate store={inboxStore} title="Notifications" failed="Your messages did not open">
      <Inbox />
    </LoadGate>
  );
}

function Inbox() {
  const notices = useNotices();
  const unread = useUnreadCount();
  const midnight = dayFromNow(0, 0);
  const groups = [
    { title: 'Today', items: notices.filter((notice) => notice.at >= midnight) },
    { title: 'Earlier', items: notices.filter((notice) => notice.at < midnight) },
  ].filter((group) => group.items.length > 0);

  const readAll = () =>
    markAllRead().catch((problem) => showToast({ title: 'Could not save', message: messageOf(problem), tone: 'error' }));
  const settings = () => router.push('/notifications');

  if (notices.length === 0) {
    return (
      <FormScreen header={<ScreenHeader title="Notifications" />}>
        <EmptyState
          title="Nothing new"
          message="Messages about your orders and offers will show up here."
          action={{ title: 'Choose what to receive', onPress: settings }}
        />
      </FormScreen>
    );
  }

  return (
    <FormScreen header={<ScreenHeader title="Notifications" />}>
      <View style={styles.actions}>
        {unread > 0 ? (
          <Link title="Mark all as read" onPress={readAll} />
        ) : (
          <Text style={styles.upToDate}>You are up to date</Text>
        )}
        <Link title="Settings" onPress={settings} />
      </View>
      {groups.map((group) => (
        <View key={group.title}>
          <Text style={styles.heading} accessibilityRole="header">
            {group.title}
          </Text>
          {group.items.map((notice) => (
            <Row key={notice.id} notice={notice} />
          ))}
        </View>
      ))}
    </FormScreen>
  );
}

function Link({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" hitSlop={12} onPress={onPress}>
      <Text style={styles.link}>{title}</Text>
    </Pressable>
  );
}

function Row({ notice }: { notice: Notice }) {
  const open = () => {
    if (!notice.read) markRead(notice.id);
    if (notice.link) router.push(notice.link);
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${notice.read ? '' : 'Unread. '}${notice.title}. ${notice.text}`}
      onPress={open}
      style={({ pressed }) => [styles.row, !notice.read && styles.unread, pressed && styles.pressed]}>
      <Image source={icons[notice.category]} style={styles.icon} />
      <View style={styles.text}>
        <Text style={[styles.title, !notice.read && styles.bold]}>{notice.title}</Text>
        <Text style={styles.message}>{notice.text}</Text>
        <Text style={styles.time}>{formatTimeAndDay(notice.at)}</Text>
      </View>
      {!notice.read && <View style={styles.dot} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.md },
  link: { ...typography.body, fontFamily: fonts.semibold, color: colors.primary },
  upToDate: { ...typography.body, color: colors.textMuted },
  heading: {
    fontFamily: fonts.bold,
    fontSize: 18,
    lineHeight: 24,
    color: colors.textPrimary,
    marginTop: 21,
    marginBottom: spacing.sm,
  },
  // Reaches 12 further out than the text, so the tinted box of an unread message has room around it.
  row: { flexDirection: 'row', gap: spacing.md, marginHorizontal: -12, marginBottom: 4, padding: 12, borderRadius: radius.lg },
  unread: { backgroundColor: colors.surface },
  pressed: { opacity: 0.7 },
  icon: { width: 28, height: 28, borderRadius: radius.pill },
  text: { flex: 1 },
  title: { ...typography.button, fontFamily: fonts.medium, color: colors.textPrimary },
  bold: { fontFamily: fonts.bold },
  message: { ...typography.body, color: colors.textSecondary, marginTop: 3 },
  time: { ...typography.caption, color: colors.textMuted, marginTop: 5 },
  dot: { width: 8, height: 8, marginTop: 6, borderRadius: 4, backgroundColor: colors.google },
});
