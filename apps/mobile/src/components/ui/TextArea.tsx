import { StyleSheet, Text, TextInput, View } from 'react-native';

import { fieldStyles } from '@/components/ui/TextField';
import { colors, typography } from '@/theme/tokens';

type TextAreaProps = {
  label: string;
  placeholder: string;
  value: string;
  onChangeText: (text: string) => void;
  maxLength: number;
};

/** A labelled box for several lines of text, with a count of the letters used. */
export function TextArea({ label, value, maxLength, ...inputProps }: TextAreaProps) {
  return (
    <View>
      <Text style={fieldStyles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.textMuted}
        {...inputProps}
        value={value}
        maxLength={maxLength}
        multiline
        style={[fieldStyles.input, styles.area]}
      />
      <Text style={styles.count}>
        {value.length}/{maxLength}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  area: { height: 132, paddingVertical: 12, lineHeight: 22, textAlignVertical: 'top' },
  count: { ...typography.caption, color: colors.textMuted, textAlign: 'right', marginTop: 4 },
});
