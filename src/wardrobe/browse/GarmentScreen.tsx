import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, useWindowDimensions, View } from 'react-native';

import { EmptyState, Screen, Text } from '@/components';
import { spacing, useTheme } from '@/theme';

import { fromParams, type FilterParams } from './filter';
import { GarmentActions } from './GarmentActions';
import { GarmentInfo } from './GarmentInfo';
import { GarmentPager } from './GarmentPager';
import { usePages } from './usePages';

export function GarmentScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const { id, ...params } = useLocalSearchParams<{ id: string } & FilterParams>();
  const [filter] = useState(() => fromParams(params));
  const { pages, current, show, loading, error } = usePages(id, filter);

  // After deleting or archiving the last garment there is nothing left to look at here.
  const hadPages = useRef(false);
  useEffect(() => {
    if (current) hadPages.current = true;
    else if (hadPages.current && !loading && !error) {
      hadPages.current = false;
      if (router.canGoBack()) router.back();
      else router.replace('/');
    }
  }, [current, loading, error, router]);

  if (!current) {
    return (
      <Screen>
        <Stack.Screen options={{ title: '' }} />
        {loading ? (
          <ActivityIndicator color={colors.textMuted} accessibilityLabel="Loading" style={styles.spinner} />
        ) : (
          <EmptyState
            title={error ? 'This garment could not be loaded' : 'This garment is gone'}
            body="Go back and open it again from your wardrobe."
          />
        )}
      </Screen>
    );
  }

  const index = pages.indexOf(current);
  return (
    <Screen scroll padded={false}>
      <Stack.Screen options={{ title: `${index + 1} of ${pages.length}` }} />
      <GarmentPager pages={pages} index={index} width={width} onShow={show} />
      <View style={styles.details}>
        {error ? (
          <Text color="danger" accessibilityRole="alert">
            This may be out of date. Close the app and open it again.
          </Text>
        ) : null}
        <GarmentInfo garment={current} />
        <GarmentActions key={current.id} garment={current} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  spinner: { flex: 1 },
  details: { gap: spacing.lg, padding: spacing.md },
});
