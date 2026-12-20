import { Text } from '@/components';

import { toggleCategory } from './categories';
import { CategoryToggles } from './CategoryToggles';
import { SuggestCategory } from './requests/SuggestCategory';
import { useEnabledCategories, useOwnedCounts } from './useCategories';

/** Settings > Categories. */
export function CategoriesSection() {
  const enabled = useEnabledCategories();
  const owned = useOwnedCounts();
  return (
    <>
      <Text color="textMuted">The kinds of clothes you add. Switching one off keeps the clothes you have in it.</Text>
      <CategoryToggles
        enabled={enabled}
        owned={owned}
        onToggle={(category, on) => toggleCategory(category, on, owned.keys())}
      />
      <SuggestCategory />
    </>
  );
}
