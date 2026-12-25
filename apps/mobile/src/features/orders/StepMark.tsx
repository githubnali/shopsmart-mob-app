import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { colors } from '@/theme/tokens';

/** Marks how far a step is: done (green tick), current (open purple ring) or still to come (pale ring). */
export function StepMark({ state, size = 20 }: { state: 'done' | 'current' | 'next'; size?: number }) {
  if (state === 'next') return <View style={[styles.next, { width: size, height: size }]} />;
  const done = state === 'done';
  return (
    <View style={{ width: size, height: size }}>
      <Image
        source={
          done ? require('@/assets/images/icons/check-filled.png') : require('@/assets/images/icons/progress.png')
        }
        // The ring's picture has a 2pt empty edge.
        style={done ? { width: size, height: size } : { width: size + 4, height: size + 4, margin: -2 }}
        tintColor={done ? colors.success : colors.progress}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  next: { borderWidth: 2, borderColor: colors.progressPale, borderRadius: 999 },
});
