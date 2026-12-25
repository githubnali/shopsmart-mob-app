import Constants from 'expo-constants';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { FormScreen } from '@/components/FormScreen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Logo } from '@/components/ui/Logo';
import { MenuRow } from '@/features/profile/MenuRow';
import { colors, spacing, typography } from '@/theme/tokens';

const openLegal = (page: string) => router.push({ pathname: '/legal/[page]', params: { page } });

/** About the app, opened from Profile. No design: made in the same style. */
export default function AboutScreen() {
  return (
    <FormScreen header={<ScreenHeader title="About" fallback="/profile" />}>
      <View style={styles.intro}>
        <Logo height={30} />
        <Text style={styles.text}>Products from many shops, in one place and one cart.</Text>
        <Text style={styles.version}>Version {Constants.expoConfig?.version}</Text>
      </View>
      <View style={styles.menu}>
        <MenuRow
          icon={require('@/assets/images/icons/info.png')}
          title="User agreement"
          onPress={() => openLegal('agreement')}
        />
        <MenuRow
          icon={require('@/assets/images/icons/info.png')}
          title="Privacy policy"
          onPress={() => openLegal('privacy')}
        />
        <MenuRow
          icon={require('@/assets/images/icons/star.png')}
          title="Rate our App"
          last
          onPress={() => router.push('/rate')}
        />
      </View>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  intro: { alignItems: 'center', paddingVertical: 40 },
  text: { ...typography.body, color: colors.textSecondary, textAlign: 'center', marginTop: spacing.lg },
  version: { ...typography.caption, color: colors.textMuted, marginTop: spacing.sm },
  menu: { marginHorizontal: -spacing.screen },
});
