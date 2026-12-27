import { StyleSheet, Text, View } from 'react-native';

import { Chip } from '@/components/ui/Chip';
import { fieldStyles, TextField } from '@/components/ui/TextField';

export const OTHER = 'Other';

export type LabelChoice = { picked: string; custom: string };

/** The name to save, or '' while nothing is chosen. */
export const labelOf = ({ picked, custom }: LabelChoice) => (picked === OTHER ? custom.trim() : picked);

/** The other way round: the choice that gives this name. */
export const choiceOf = (label: string, options: string[]): LabelChoice =>
  options.includes(label) ? { picked: label, custom: '' } : { picked: OTHER, custom: label };

type LabelPickerProps = {
  title: string;
  /** Ready-made names. "Other" is added at the end and opens a text box. */
  options: string[];
  value: LabelChoice;
  onChange: (value: LabelChoice) => void;
  placeholder: string;
};

/** Names a card or an address, e.g. Personal, Business or a name of your own. */
export function LabelPicker({ title, options, value, onChange, placeholder }: LabelPickerProps) {
  return (
    <View>
      <Text style={fieldStyles.label}>{title}</Text>
      <View style={styles.chips} accessibilityRole="radiogroup">
        {[...options, OTHER].map((option) => (
          <Chip
            key={option}
            title={option}
            selected={value.picked === option}
            onPress={() => onChange({ ...value, picked: option })}
          />
        ))}
      </View>
      {value.picked === OTHER && (
        <View style={styles.custom}>
          <TextField
            label={`${title}: other`}
            hideLabel
            placeholder={placeholder}
            value={value.custom}
            onChangeText={(custom) => onChange({ ...value, custom })}
            maxLength={30}
            autoFocus
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginTop: 2 },
  custom: { marginTop: 14 },
});
