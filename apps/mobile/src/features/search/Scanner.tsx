import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

const corners = [
  { left: 0, top: 0 },
  { right: 0, top: 0 },
  { left: 0, bottom: 0 },
  { right: 0, bottom: 0 },
];

/** Rounded corners with a line that sweeps across them, drawn over the camera. */
export function Scanner() {
  const [width, setWidth] = useState(0);
  const reduceMotion = useReducedMotion();
  const sweep = useSharedValue(0.5);

  useEffect(() => {
    if (reduceMotion) return; // the phone is set to show less movement: the line stays in the middle
    sweep.set(0);
    sweep.set(withRepeat(withTiming(1, { duration: 2400, easing: Easing.inOut(Easing.quad) }), -1));
  }, [reduceMotion, sweep]);

  const lineStyle = useAnimatedStyle(() => ({
    opacity: interpolate(sweep.get(), [0, 0.08, 0.92, 1], [0, 1, 1, 0]),
    transform: [{ translateX: sweep.get() * width }],
  }));

  return (
    <View style={styles.area} pointerEvents="none" onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <View style={styles.trailWindow}>
        <Animated.View style={[styles.trail, lineStyle]} />
      </View>
      {corners.map((corner, index) => (
        // A small window onto one corner of a large rounded frame.
        <View key={index} style={[styles.corner, corner]}>
          <View style={[styles.frame, corner]} />
        </View>
      ))}
      <Animated.View style={[styles.line, lineStyle]} />
    </View>
  );
}

const styles = StyleSheet.create({
  // The same place on every phone, as a share of the screen.
  area: { position: 'absolute', left: '8.1%', right: '8.1%', top: '20.8%', bottom: '28.1%' },
  trailWindow: { ...StyleSheet.absoluteFill, top: 3, bottom: 3, overflow: 'hidden', borderRadius: 40 },
  trail: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: -110,
    width: 110,
    backgroundImage: 'linear-gradient(to right, rgba(160, 152, 245, 0), rgba(160, 152, 245, 1))',
  },
  line: { position: 'absolute', top: -32, bottom: -30, left: -1.5, width: 3, borderRadius: 2, backgroundColor: '#FFFFFF' },
  corner: { position: 'absolute', width: 52, height: 52, overflow: 'hidden' },
  frame: { position: 'absolute', width: 120, height: 120, borderWidth: 3, borderRadius: 42, borderColor: '#FFFFFF' },
});
