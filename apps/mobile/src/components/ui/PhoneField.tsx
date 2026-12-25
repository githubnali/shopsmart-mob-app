import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { fieldStyles } from '@/components/ui/TextField';
import { colors, fonts } from '@/theme/tokens';
import { cleanPhone, formatPhone } from '@/utils/phone';

type PhoneFieldProps = {
  label: string;
  /** Digits only, without +91. */
  value: string;
  onChange: (digits: string) => void;
  onBlur?: () => void;
  error?: string;
  /** Lets the phone suggest the owner's number. Turn off when asking for someone else's. */
  suggestOwn?: boolean;
};

/** Mobile number box with a fixed +91. The digits are grouped for reading once typing is finished. */
export function PhoneField({ label, value, onChange, onBlur, error, suggestOwn = true }: PhoneFieldProps) {
  const [focused, setFocused] = useState(false);

  return (
    <View>
      <Text style={fieldStyles.label}>{label}</Text>
      <View style={[fieldStyles.input, styles.box, focused && fieldStyles.focused, !!error && fieldStyles.invalid]}>
        <Text style={styles.code}>+91</Text>
        <View style={styles.divider} />
        <TextInput
          accessibilityLabel={label}
          placeholder="Enter phone number"
          placeholderTextColor={colors.textMuted}
          value={focused ? value : formatPhone(value)}
          onChangeText={(text) => onChange(cleanPhone(text))}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            onBlur?.();
          }}
          inputMode="tel"
          autoComplete={suggestOwn ? 'tel-national' : 'off'}
          style={styles.input}
        />
      </View>
      {!!error && (
        <Text style={fieldStyles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', paddingRight: 0 },
  code: { fontFamily: fonts.semibold, fontSize: 16, color: colors.inputBorder },
  divider: { width: 1, height: 24, backgroundColor: colors.dotInactive, marginHorizontal: 15 },
  input: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    padding: 0,
    paddingRight: 16,
    fontFamily: fonts.regular,
    fontSize: 16,
    color: colors.textPrimary,
    outlineStyle: 'solid',
    outlineWidth: 0,
  },
});
