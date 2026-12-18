import { useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, StepHeader, Text } from '@/components';
import { RemindersSection } from '@/reminders/RemindersSection';
import { radius, spacing, type, useTheme } from '@/theme';
import { useDayWeather } from '@/weather/useDayWeather';
import type { Category } from '@/wardrobe/types';

import { PRESETS, setCategories, tidy, type Preset } from './categories';
import { CategoryToggles } from './CategoryToggles';
import { setDisplayName } from './name';
import { setOccasionsEnabled } from './occasions';

const STEPS = ['name', 'start', 'categories', 'occasions', 'weather', 'reminders', 'clothes'] as const;
type Step = (typeof STEPS)[number];

const TITLES: Record<Step, string> = {
  name: 'Welcome',
  start: 'Start from',
  categories: 'Your categories',
  occasions: 'Occasions',
  weather: 'Weather',
  reminders: 'Reminders',
  clothes: 'First clothes',
};

const STARTS: { preset: Preset; label: string; about: string }[] = [
  { preset: 'menswear', label: 'Menswear', about: 'T-shirts, shirts, hoodies, pants, shorts, caps and beanies.' },
  { preset: 'womenswear', label: 'Womenswear', about: 'Tops, dresses, skirts, cardigans, tights, heels and handbags.' },
  { preset: 'everything', label: 'Everything', about: 'Every category there is. Switch off what you never wear.' },
];

const NO_OWNED = new Map<Category, number>();

/** Once per account, after the first sign-in. Every step can be skipped, and Settings changes it all later. */
export function OnboardingScreen() {
  const router = useRouter();
  const { colors, scheme } = useTheme();
  const { place } = useDayWeather();
  const [step, setStep] = useState<Step>('name');
  const [name, setName] = useState('');
  const [categories, setDraft] = useState<readonly Category[]>(PRESETS.everything);
  const [occasions, setOccasions] = useState(false);
  const index = STEPS.indexOf(step);
  const next = () => setStep(STEPS[Math.min(index + 1, STEPS.length - 1)]!);
  const back = () => setStep(STEPS[Math.max(index - 1, 0)]!);

  const finish = (addClothes: boolean) => {
    setDisplayName(name);
    // Choosing is what ends onboarding, so it never comes back for this account.
    setCategories(categories);
    setOccasionsEnabled(occasions);
    router.replace('/');
    if (addClothes) router.push('/add');
  };

  const choose = (preset: Preset) => {
    setDraft(PRESETS[preset]);
    setStep('categories');
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.fill, { backgroundColor: colors.background }]}>
      <StepHeader
        title={TITLES[step]}
        left={index > 0 ? <Button label="Back" variant="quiet" onPress={back} /> : null}
      />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {step === 'name' ? (
          <>
            <Text variant="title">Welcome to oevFits</Text>
            <Text color="textMuted">A few questions, and your wardrobe is ready for its first clothes. You can skip any of them.</Text>
            <Text style={styles.label}>What should we call you?</Text>
            <TextInput
              accessibilityLabel="Your name"
              placeholder="Your name"
              placeholderTextColor={colors.textMuted}
              keyboardAppearance={scheme}
              selectionColor={colors.accent}
              textContentType="givenName"
              returnKeyType="next"
              maxLength={40}
              value={name}
              onChangeText={setName}
              onSubmitEditing={next}
              style={[styles.input, { color: colors.text, backgroundColor: colors.surface }]}
            />
          </>
        ) : null}

        {step === 'start' ? (
          <>
            <Text color="textMuted">Which clothes do you wear? This only picks the categories to start with.</Text>
            {STARTS.map(({ preset, label, about }) => (
              <Pressable
                key={preset}
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityHint={about}
                onPress={() => choose(preset)}
                style={({ pressed }) => [styles.card, { backgroundColor: colors.surface, opacity: pressed ? 0.6 : 1 }]}
              >
                <Text variant="heading">{label}</Text>
                <Text color="textMuted">{about}</Text>
              </Pressable>
            ))}
          </>
        ) : null}

        {step === 'categories' ? (
          <>
            <Text color="textMuted">These are the kinds of clothes you can add. Settings can change them later.</Text>
            <CategoryToggles
              enabled={categories}
              owned={NO_OWNED}
              onToggle={(category, on) =>
                setDraft(tidy(on ? [...categories, category] : categories.filter((other) => other !== category)))}
            />
          </>
        ) : null}

        {step === 'occasions' ? (
          <>
            <Text variant="heading">Do you dress differently for work, sport or going out?</Text>
            <Text color="textMuted">
              Yes lets you tag clothes with occasions and pick one each morning. Settings can change it later.
            </Text>
            {[true, false].map((answer) => (
              <Pressable
                key={String(answer)}
                accessibilityRole="radio"
                accessibilityState={{ checked: occasions === answer }}
                accessibilityLabel={answer ? 'Yes' : 'No'}
                onPress={() => {
                  setOccasions(answer);
                  next();
                }}
                style={({ pressed }) => [
                  styles.card,
                  { backgroundColor: colors.surface, opacity: pressed ? 0.6 : 1 },
                  occasions === answer && { borderColor: colors.accent, borderWidth: 2 },
                ]}
              >
                <Text variant="heading">{answer ? 'Yes' : 'No'}</Text>
                <Text color="textMuted">{answer ? 'Tag clothes by occasion.' : 'Every outfit uses all my clothes.'}</Text>
              </Pressable>
            ))}
          </>
        ) : null}

        {step === 'weather' ? (
          <>
            <Text color="textMuted">Outfits follow the forecast for where you are.</Text>
            <Text>{place ? `The forecast is for ${place.name}.` : 'No place chosen yet.'}</Text>
            <Button
              label={place ? 'Change the place' : 'Choose your place'}
              variant="secondary"
              onPress={() => router.push('/weather')}
            />
          </>
        ) : null}

        {step === 'reminders' ? (
          <>
            <Text color="textMuted">Both are off unless you switch them on.</Text>
            <RemindersSection />
          </>
        ) : null}

        {step === 'clothes' ? (
          <>
            <Text color="textMuted">
              An outfit needs a top, a bottom and shoes, or a dress and shoes. Add those first, and the
              suggestions start right away.
            </Text>
            <Text color="textMuted">The camera shows an outline for each kind of garment, so the photos all line up.</Text>
          </>
        ) : null}
      </ScrollView>
      <SafeAreaView edges={['bottom']} style={styles.footer}>
        {step === 'clothes' ? (
          <>
            <Button label="Add your first garment" onPress={() => finish(true)} />
            <Button label="Later" variant="quiet" onPress={() => finish(false)} />
          </>
        ) : step === 'start' || step === 'occasions' ? (
          <Button label="Skip" variant="quiet" onPress={next} />
        ) : (
          <>
            <Button label="Next" onPress={next} />
            <Button label="Skip" variant="quiet" onPress={next} />
          </>
        )}
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: spacing.md, gap: spacing.lg },
  label: { fontWeight: '600' },
  input: { fontSize: type.body.fontSize, padding: spacing.md, borderRadius: radius.md },
  card: { padding: spacing.md, borderRadius: radius.md, gap: spacing.xs },
  footer: { padding: spacing.md, gap: spacing.sm },
});
