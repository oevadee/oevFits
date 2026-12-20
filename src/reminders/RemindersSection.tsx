import DateTimePicker from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Linking, StyleSheet, Switch, View } from 'react-native';

import { Button, Text } from '@/components';
import { minTouch, spacing, useTheme } from '@/theme';

import { askPermission, usePermission } from './permission';
import { setReminder, useReminderSettings, type Reminder, type ReminderKind } from './settings';

const KINDS: { kind: ReminderKind; label: string; about: string }[] = [
  { kind: 'morning', label: 'Morning', about: 'When your outfits for the day are ready.' },
  { kind: 'evening', label: 'Evening', about: 'To rate what you wore, if you have not yet.' },
];

/** The reminders part of Settings, below its heading. */
export function RemindersSection() {
  const settings = useReminderSettings();
  const [granted, setGranted] = usePermission();
  const wanted = settings.morning.on || settings.evening.on;

  const change = async (kind: ReminderKind, on: boolean) => {
    // Kept also after a "no", so that the reminder starts once iPhone Settings allow it.
    setReminder(kind, { on });
    if (!on || granted) return;
    try {
      const allowed = await askPermission();
      setGranted(allowed);
      // Scheduling waited for this answer.
      if (allowed) setReminder(kind, { on });
    } catch (error) {
      console.warn('Could not ask for permission', error);
      setGranted(false);
    }
  };

  return (
    <>
      {KINDS.map(({ kind, label, about }) => (
        <ReminderRow
          key={kind}
          label={label}
          about={about}
          reminder={settings[kind]}
          blocked={granted === false}
          onToggle={(on) => void change(kind, on)}
          onTime={(hour, minute) => setReminder(kind, { hour, minute })}
        />
      ))}
      {granted === false && wanted ? (
        <>
          <Text accessibilityRole="alert">
            Your iPhone does not let oevFits send notifications. Allow them in iPhone Settings, and your
            reminders start.
          </Text>
          <Button
            label="Open iPhone Settings"
            variant="secondary"
            onPress={() => void Linking.openSettings().catch(() => {})}
          />
        </>
      ) : null}
    </>
  );
}

type RowProps = {
  label: string;
  about: string;
  reminder: Reminder;
  blocked: boolean;
  onToggle: (on: boolean) => void;
  onTime: (hour: number, minute: number) => void;
};

function ReminderRow({ label, about, reminder, blocked, onToggle, onTime }: RowProps) {
  const { colors, scheme } = useTheme();
  const active = reminder.on && !blocked;
  const name = `${label} reminder`;
  return (
    <View style={styles.reminder}>
      <View style={styles.row}>
        {/* The switch says the same. */}
        <View style={styles.words} accessibilityElementsHidden>
          <Text>{label}</Text>
          <Text variant="caption" color="textMuted">
            {about}
          </Text>
        </View>
        <Switch
          accessibilityLabel={name}
          accessibilityHint={about}
          value={active}
          onValueChange={onToggle}
          trackColor={{ true: colors.accent, false: colors.line }}
          ios_backgroundColor={colors.line}
        />
      </View>
      {active ? (
        <View style={styles.row}>
          <Text color="textMuted" style={styles.words}>
            Time
          </Text>
          <DateTimePicker
            accessibilityLabel={`Time of the ${name.toLowerCase()}`}
            mode="time"
            display="compact"
            value={at(reminder)}
            onValueChange={(_, date) => onTime(date.getHours(), date.getMinutes())}
            themeVariant={scheme}
            accentColor={colors.accentText}
          />
        </View>
      ) : null}
    </View>
  );
}

function at({ hour, minute }: Reminder): Date {
  const date = new Date();
  date.setHours(hour, minute, 0, 0);
  return date;
}

const styles = StyleSheet.create({
  reminder: { gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: minTouch },
  words: { flex: 1 },
});
