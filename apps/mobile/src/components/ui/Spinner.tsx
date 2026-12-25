import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

// Bar colours from the design, clockwise starting at the top.
const BARS = ['#264653', '#4B6570', '#81949B', '#A6B3B8', '#E9EDEE', '#264653', '#264653', '#264653'];

/** The 8-bar loading spinner. */
export function Spinner() {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setStep((s) => (s + 1) % BARS.length), 100);
    return () => clearInterval(timer);
  }, []);

  return (
    <View style={styles.spinner} accessibilityRole="progressbar" accessibilityLabel="Loading">
      {BARS.map((_, i) => (
        <View key={i} style={[styles.spoke, { transform: [{ rotate: `${i * 45}deg` }] }]}>
          <View style={[styles.bar, { backgroundColor: BARS[(i - step + BARS.length) % BARS.length] }]} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  spinner: { width: 40, height: 40 },
  spoke: { ...StyleSheet.absoluteFill, alignItems: 'center' },
  bar: { width: 4, height: 8, borderRadius: 2 },
});
