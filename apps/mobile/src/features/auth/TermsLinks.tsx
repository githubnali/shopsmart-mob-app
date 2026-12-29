import { router } from 'expo-router';
import { StyleSheet, Text } from 'react-native';

/** "agreement and privacy policy", each opening its page. Use it inside a Text. */
export function TermsLinks() {
  const open = (page: string) => router.push({ pathname: '/legal/[page]', params: { page } });
  return (
    <>
      <Text style={styles.link} accessibilityRole="link" onPress={() => open('agreement')}>
        agreement
      </Text>{' '}
      and{' '}
      <Text style={styles.link} accessibilityRole="link" onPress={() => open('privacy')}>
        privacy policy
      </Text>
    </>
  );
}

const styles = StyleSheet.create({ link: { textDecorationLine: 'underline' } });
