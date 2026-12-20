import type { Stack } from 'expo-router';
import type { ComponentProps } from 'react';

import { useTheme } from '@/theme';

type Options = Extract<ComponentProps<typeof Stack>['screenOptions'], object>;

/** The same header in the root stack and in the tabs. */
export function useHeaderOptions() {
  const { colors } = useTheme();
  return {
    // An explicit background also keeps content below the header on iOS 26+.
    headerStyle: { backgroundColor: colors.background },
    headerTransparent: false,
    headerShadowVisible: false,
    headerTintColor: colors.accentText,
    headerTitleStyle: { color: colors.text },
    headerBackButtonDisplayMode: 'minimal',
    contentStyle: { backgroundColor: colors.background },
  } satisfies Options;
}
