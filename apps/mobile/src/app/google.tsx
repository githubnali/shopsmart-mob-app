import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { colors, spacing, typography } from '@/theme/tokens';

/**
 * Only for the preview in a browser: Google's window ends here, gives its answer to the app and closes.
 * On a phone this page never opens, see +native-intent.ts.
 */
export default function GoogleScreen() {
  const [alone, setAlone] = useState(false);
  useEffect(() => {
    const { type } = WebBrowser.maybeCompleteAuthSession();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the answer is only known in the browser
    if (type === 'failed') setAlone(true); // someone opened this address by hand
  }, []);

  return (
    <View style={styles.screen}>
      <Text style={styles.text}>{alone ? 'This page has nothing to show.' : 'One moment…'}</Text>
      {alone && <Button title="Go to login" onPress={() => router.replace('/login')} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'center', gap: spacing.md, padding: spacing.screen, backgroundColor: colors.background },
  text: { ...typography.body, textAlign: 'center' },
});
