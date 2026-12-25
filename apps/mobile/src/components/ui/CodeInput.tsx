import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { colors, fonts, radius } from '@/theme/tokens';

type CodeInputProps = {
  value: string;
  onChange: (code: string) => void;
  length?: number;
  invalid?: boolean;
};

/**
 * The row of boxes for a verification code.
 * One see-through text input lies over all the boxes, so pasting, deleting and the
 * phone's "fill code from message" suggestion all work normally.
 */
export function CodeInput({ value, onChange, length = 4, invalid }: CodeInputProps) {
  const [focused, setFocused] = useState(false);
  const activeBox = Math.min(value.length, length - 1);

  return (
    <View style={styles.row}>
      {Array.from({ length }, (_, i) => (
        <View key={i} style={[styles.box, focused && i === activeBox && styles.active, invalid && styles.invalid]}>
          <Text style={styles.digit}>{value[i] ?? ''}</Text>
        </View>
      ))}
      <TextInput
        accessibilityLabel={`${length}-digit code`}
        value={value}
        onChangeText={(text) => onChange(text.replace(/\D/g, '').slice(0, length))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        inputMode="numeric"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        caretHidden
        style={styles.input}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 20 },
  box: {
    flex: 1,
    aspectRatio: 1,
    maxHeight: 88,
    borderWidth: 1,
    borderColor: colors.codeBorder,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  active: { borderColor: colors.primary },
  invalid: { borderColor: colors.danger },
  digit: { fontFamily: fonts.bold, fontSize: 24, color: colors.textPrimary },
  // Not fully 0: iOS ignores taps on completely invisible views.
  input: { ...StyleSheet.absoluteFill, opacity: 0.02, color: 'transparent', outlineStyle: 'solid', outlineWidth: 0 },
});
