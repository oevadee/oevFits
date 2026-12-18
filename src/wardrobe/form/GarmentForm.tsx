import { useState, type ReactNode } from 'react';
import { StyleSheet, Switch, TextInput, View, type TextInputProps } from 'react-native';

import { Button, Text } from '@/components';
import { OCCASION_LABELS, useOccasionsEnabled } from '@/profile/occasions';
import { useEnabledCategories } from '@/profile/useCategories';
import { radius, spacing, type, useTheme } from '@/theme';

import { CATEGORY_INFO, isAllYear } from '../categories';
import { CATEGORIES, OCCASIONS, PATTERNS, SEASONS, type Category, type GarmentDetails } from '../types';
import { Choices } from './Choices';
import { ColorList } from './ColorList';
import { toggled, type Edits } from './details';
import { LEVELS, PATTERN_LABELS, SEASON_LABELS, WARMTH_LABELS } from './labels';

const CATEGORY_LABELS = Object.fromEntries(
  CATEGORIES.map((category) => [category, CATEGORY_INFO[category].label]),
) as Record<Category, string>;

type Props = {
  value: GarmentDetails;
  onChange: (change: Edits) => void;
  /** Present when the colours were changed and can be put back. */
  onResetColors?: () => void;
  disabled?: boolean;
};

/** Shared by adding and editing. Nothing in it is required. */
export function GarmentForm({ value, onChange, onResetColors, disabled = false }: Props) {
  const { colors } = useTheme();
  const [choosingCategory, setChoosingCategory] = useState(false);
  const enabled = useEnabledCategories();
  const occasionsOn = useOccasionsEnabled();
  // The garment's own category stays on offer, also when it is switched off.
  const categories = CATEGORIES.filter((category) => category === value.category || enabled.includes(category));

  return (
    <View style={styles.form}>
      <Field title="Name">
        <Input
          label="Name, optional"
          placeholder={CATEGORY_INFO[value.category].label}
          value={value.name}
          onChangeText={(name) => onChange({ name })}
          maxLength={80}
          returnKeyType="done"
          disabled={disabled}
        />
      </Field>

      <Field title="Category">
        {choosingCategory ? (
          <Choices
            label="Category"
            options={categories}
            labels={CATEGORY_LABELS}
            selected={[value.category]}
            onPress={(category) => {
              setChoosingCategory(false);
              if (category !== value.category) onChange({ category });
            }}
            disabled={disabled}
          />
        ) : (
          <View style={styles.row}>
            <Text style={styles.grow}>{CATEGORY_LABELS[value.category]}</Text>
            <Button
              label="Change"
              variant="quiet"
              accessibilityLabel="Change category"
              onPress={() => setChoosingCategory(true)}
              disabled={disabled}
            />
          </View>
        )}
      </Field>

      <Field title="Colours">
        <ColorList
          colors={value.colors}
          onChange={(next) => onChange({ colors: next })}
          onReset={onResetColors}
          disabled={disabled}
        />
      </Field>

      {isAllYear(value.category) ? null : (
        <Field title="Seasons">
          <Choices
            label="Season"
            options={SEASONS}
            labels={SEASON_LABELS}
            selected={value.seasons}
            onPress={(season) => onChange({ seasons: toggled(SEASONS, value.seasons, season) })}
            disabled={disabled}
          />
        </Field>
      )}

      <Field title="Warmth">
        <Choices
          label="Warmth"
          options={LEVELS}
          labels={WARMTH_LABELS}
          selected={[value.warmth]}
          onPress={(warmth) => onChange({ warmth })}
          disabled={disabled}
        />
      </Field>

      <Field title="Pattern">
        <Choices
          label="Pattern"
          options={PATTERNS}
          labels={PATTERN_LABELS}
          selected={[value.pattern]}
          onPress={(pattern) => onChange({ pattern })}
          disabled={disabled}
        />
      </Field>

      {occasionsOn ? (
        <Field title="Occasions">
          <Choices
            label="Occasion"
            options={OCCASIONS}
            labels={OCCASION_LABELS}
            selected={value.occasions}
            onPress={(occasion) => onChange({ occasions: toggled(OCCASIONS, value.occasions, occasion) })}
            disabled={disabled}
          />
        </Field>
      ) : null}

      <View style={styles.row}>
        <Text variant="heading" style={styles.grow}>
          Fine in rain
        </Text>
        <Switch
          accessibilityLabel="Fine in rain"
          accessibilityRole="switch"
          accessibilityState={{ checked: value.rainOk, disabled }}
          value={value.rainOk}
          onValueChange={(rainOk) => onChange({ rainOk })}
          disabled={disabled}
          trackColor={{ true: colors.accent, false: colors.line }}
          ios_backgroundColor={colors.line}
        />
      </View>

      <Field title="Note">
        <Input
          label="Note, optional"
          placeholder="Anything worth remembering (optional)"
          value={value.note}
          onChangeText={(note) => onChange({ note })}
          maxLength={500}
          multiline
          submitBehavior="blurAndSubmit"
          returnKeyType="done"
          disabled={disabled}
          style={styles.note}
        />
      </Field>
    </View>
  );
}

function Field({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.field}>
      <Text variant="heading">{title}</Text>
      {children}
    </View>
  );
}

function Input({ label, disabled, style, ...rest }: TextInputProps & { label: string; disabled: boolean }) {
  const { colors, scheme } = useTheme();
  return (
    <TextInput
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      editable={!disabled}
      placeholderTextColor={colors.textMuted}
      keyboardAppearance={scheme}
      selectionColor={colors.accent}
      {...rest}
      style={[styles.input, { color: colors.text, backgroundColor: colors.surface }, style]}
    />
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.lg },
  field: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  grow: { flex: 1 },
  input: { fontSize: type.body.fontSize, padding: spacing.md, borderRadius: radius.md },
  note: { minHeight: 88, paddingTop: spacing.md, textAlignVertical: 'top' },
});
