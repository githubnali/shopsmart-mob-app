import { type Ref, useState } from 'react';
import { StyleSheet, Text, TextInput, type TextInputInstance, type TextInputProps, View } from 'react-native';

import { colors, fonts, radius, typography } from '@/theme/tokens';

type TextFieldProps = Omit<TextInputProps, 'style'> & {
  label: string;
  /** Leaves the label out of sight, but screen readers still read it. */
  hideLabel?: boolean;
  /** Message shown in red under the field. */
  error?: string;
  ref?: Ref<TextInputInstance>;
};

/** A labelled text box. Its border turns dark while typing and red when there is an error. */
export function TextField({ label, hideLabel, error, ref, onFocus, onBlur, ...inputProps }: TextFieldProps) {
  const [focused, setFocused] = useState(false);

  return (
    <View>
      {!hideLabel && <Text style={fieldStyles.label}>{label}</Text>}
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        placeholderTextColor={colors.textMuted}
        {...inputProps}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[fieldStyles.input, focused && fieldStyles.focused, !!error && fieldStyles.invalid]}
      />
      {!!error && (
        <Text style={fieldStyles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}
    </View>
  );
}

/** Shared with PhoneField so both look the same. */
export const fieldStyles = StyleSheet.create({
  label: { ...typography.body, marginBottom: 3 },
  input: {
    height: 48,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: radius.lg,
    paddingHorizontal: 16,
    fontFamily: fonts.regular,
    fontSize: 16,
    color: colors.textPrimary,
    // Hides the browser's own focus ring in the web preview.
    outlineStyle: 'solid',
    outlineWidth: 0,
  },
  focused: { borderColor: colors.primary },
  invalid: { borderColor: colors.danger },
  error: { ...typography.caption, color: colors.danger, marginTop: 4 },
});
