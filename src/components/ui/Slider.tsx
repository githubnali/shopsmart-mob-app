import { Image } from 'expo-image';
import { useRef, useState } from 'react';
import { type GestureResponderEvent, StyleSheet, View } from 'react-native';

import { colors, radius } from '@/theme/tokens';

const THUMB = 26;
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** Follows a finger along a track. `onDrag` gets the distance from the left end and the track's width; `first` marks the first touch. */
function useTrack(onDrag: (x: number, width: number, first: boolean) => void) {
  const [width, setWidth] = useState(0);
  const start = useRef({ x: 0, page: 0 });

  const props = {
    onLayout: (event: { nativeEvent: { layout: { width: number } } }) => setWidth(event.nativeEvent.layout.width),
    onStartShouldSetResponder: () => true,
    onResponderTerminationRequest: () => false, // the page must not start scrolling during a drag
    onResponderGrant: ({ nativeEvent }: GestureResponderEvent) => {
      start.current = { x: nativeEvent.locationX, page: nativeEvent.pageX };
      onDrag(nativeEvent.locationX, width, true);
    },
    onResponderMove: ({ nativeEvent }: GestureResponderEvent) =>
      onDrag(start.current.x + nativeEvent.pageX - start.current.page, width, false),
  };
  return { width, props };
}

const adjustActions = [{ name: 'increment' }, { name: 'decrement' }];

type RangeSliderProps = {
  max: number;
  value: [number, number];
  onChange: (value: [number, number]) => void;
  /** Read aloud by screen readers, e.g. "price". */
  label: string;
};

/** Two round handles on a line, for a lowest and a highest number. */
export function RangeSlider({ max, value, onChange, label }: RangeSliderProps) {
  const [low, high] = value;
  const moving = useRef<0 | 1>(0);

  const change = (handle: 0 | 1, next: number) =>
    onChange(handle === 0 ? [clamp(next, 0, high), high] : [low, clamp(next, low, max)]);

  const { width, props } = useTrack((x, trackWidth, first) => {
    const next = Math.round(((x - THUMB / 2) / (trackWidth - THUMB)) * max);
    if (first) {
      // The nearest handle moves. When both are in one place, the side of the touch decides.
      const toLow = Math.abs(next - low);
      const toHigh = Math.abs(next - high);
      moving.current = toLow === toHigh ? (next > high ? 1 : 0) : toLow < toHigh ? 0 : 1;
    }
    change(moving.current, next);
  });

  const left = (number: number) => (number / max) * Math.max(0, width - THUMB);
  const step = Math.max(1, Math.round(max / 20));

  return (
    <View style={styles.area} {...props}>
      <View style={styles.track} pointerEvents="none">
        <View style={[styles.fill, { left: left(low) + THUMB / 2, width: left(high) - left(low) }]} />
      </View>
      {([0, 1] as const).map((handle) => (
        <View
          key={handle}
          pointerEvents="none"
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={`${handle === 0 ? 'Lowest' : 'Highest'} ${label}`}
          accessibilityValue={{ min: 0, max, now: value[handle] }}
          accessibilityActions={adjustActions}
          onAccessibilityAction={({ nativeEvent }) =>
            change(handle, value[handle] + (nativeEvent.actionName === 'increment' ? step : -step))
          }
          style={[styles.thumb, { left: left(value[handle]) }]}
        />
      ))}
    </View>
  );
}

type StepSliderProps = { steps: number[]; value: number; onChange: (value: number) => void; label: string };

/** A line with fixed stops and a drop-shaped handle below it. */
export function StepSlider({ steps, value, onChange, label }: StepSliderProps) {
  const last = steps.length - 1;
  const index = Math.max(0, steps.indexOf(value));
  const { width, props } = useTrack((x, trackWidth) => {
    const next = steps[clamp(Math.round(((x - DOT / 2) / (trackWidth - DOT)) * last), 0, last)];
    if (next !== value) onChange(next);
  });
  const center = (i: number) => DOT / 2 + (i / last) * Math.max(0, width - DOT);

  return (
    <View
      style={styles.stepArea}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: `${value}%` }}
      accessibilityActions={adjustActions}
      onAccessibilityAction={({ nativeEvent }) =>
        onChange(steps[clamp(index + (nativeEvent.actionName === 'increment' ? 1 : -1), 0, last)])
      }
      {...props}>
      <View style={styles.stepTrack} pointerEvents="none" />
      {steps.map((step, i) => (
        <View key={step} pointerEvents="none" style={[styles.dot, { left: center(i) - DOT / 2 }]} />
      ))}
      <View pointerEvents="none" style={[styles.handle, { left: center(index) - 17.5 }]}>
        <View style={styles.handleDot} />
        <Image source={require('@/assets/images/search/pin.png')} style={styles.pin} tintColor={colors.coral} />
      </View>
    </View>
  );
}

const DOT = 6;

const styles = StyleSheet.create({
  area: { height: 44, justifyContent: 'center' },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.track },
  fill: { position: 'absolute', height: 6, backgroundColor: colors.coral },
  thumb: {
    position: 'absolute',
    top: 9,
    width: THUMB,
    height: THUMB,
    borderWidth: 2,
    borderColor: colors.background,
    borderRadius: radius.pill,
    backgroundColor: colors.coral,
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.2)',
  },

  stepArea: { height: 72 },
  stepTrack: { height: 6, marginTop: 11, borderRadius: 3, backgroundColor: colors.track },
  dot: { position: 'absolute', top: 11, width: DOT, height: DOT, borderRadius: 3, backgroundColor: colors.codeBorder },
  handle: { position: 'absolute', top: 7, width: 35, alignItems: 'center' },
  handleDot: { width: 14, height: 14, borderRadius: 7, backgroundColor: colors.coral },
  pin: { width: 35, height: 44, marginTop: 2 },
});
