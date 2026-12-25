import { CATEGORY_INFO } from '@oevfits/core/wardrobe/categories';
import { SEASON_LABELS } from '@oevfits/core/wardrobe/form/labels';
import { CATEGORIES, OCCASIONS, SEASONS, STATUSES, type Category } from '@oevfits/core/wardrobe/types';
import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Chip, Text } from '@/components';
import { OCCASION_LABELS, useOccasionsEnabled } from '@/profile/occasions';
import { minTouch, radius, spacing, useTheme } from '@/theme';

import { activeFilters, toggleSeason, toggleStatus, type WardrobeFilter } from './filter';
import { STATUS_LABELS } from './labels';

type Props = {
  filter: WardrobeFilter;
  /** Of the garments that fit the season and status. */
  counts: Record<Category, number>;
  onChange: (filter: WardrobeFilter) => void;
};

/** One row of categories. Season and status open below it, each as one row that scrolls sideways. */
export function FilterBar({ filter, counts, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const occasionsOn = useOccasionsEnabled();
  const total = CATEGORIES.reduce((sum, category) => sum + counts[category], 0);
  const shown = CATEGORIES.filter((category) => counts[category] > 0 || category === filter.category);

  return (
    <View style={styles.bar}>
      <View style={styles.top}>
        <ChipRow label="Category">
          <CountChip
            label="All"
            count={total}
            selected={filter.category === null}
            onPress={() => onChange({ ...filter, category: null })}
          />
          {shown.map((category) => (
            <CountChip
              key={category}
              label={CATEGORY_INFO[category].plural}
              count={counts[category]}
              selected={filter.category === category}
              onPress={() => onChange({ ...filter, category })}
            />
          ))}
        </ChipRow>
        <FilterButton open={open} active={activeFilters(filter)} onPress={() => setOpen(!open)} />
      </View>
      {open ? (
        <>
          <ChipRow label="Season" titled>
            <Chip
              label="Any"
              accessibilityLabel="Any season"
              selected={filter.seasons.length === 0}
              onPress={() => onChange({ ...filter, seasons: [] })}
            />
            {SEASONS.map((season) => (
              <Chip
                key={season}
                label={SEASON_LABELS[season]}
                selected={filter.seasons.includes(season)}
                onPress={() => onChange(toggleSeason(filter, season))}
              />
            ))}
          </ChipRow>
          {occasionsOn ? (
            <ChipRow label="Occasion" titled>
              <Chip
                label="All"
                accessibilityLabel="Any occasion"
                selected={filter.occasion === null}
                onPress={() => onChange({ ...filter, occasion: null })}
              />
              {[...OCCASIONS, 'untagged' as const].map((occasion) => (
                <Chip
                  key={occasion}
                  label={occasion === 'untagged' ? 'Untagged' : OCCASION_LABELS[occasion]}
                  selected={filter.occasion === occasion}
                  onPress={() => onChange({ ...filter, occasion: filter.occasion === occasion ? null : occasion })}
                />
              ))}
            </ChipRow>
          ) : null}
          <ChipRow label="Status" titled>
            {STATUSES.map((status) => (
              <Chip
                key={status}
                label={STATUS_LABELS[status]}
                selected={filter.statuses.includes(status)}
                onPress={() => onChange(toggleStatus(filter, status))}
              />
            ))}
          </ChipRow>
        </>
      ) : null}
    </View>
  );
}

type ChipRowProps = {
  label: string;
  /** Shows the label before the chips. It scrolls with them, so large text never squeezes them. */
  titled?: boolean;
  children: ReactNode;
};

function ChipRow({ label, titled = false, children }: ChipRowProps) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel={label}
      style={styles.row}
      contentContainerStyle={styles.chips}
    >
      {titled ? (
        <Text variant="caption" color="textMuted">
          {label}
        </Text>
      ) : null}
      {children}
    </ScrollView>
  );
}

type CountChipProps = { label: string; count: number; selected: boolean; onPress: () => void };

function CountChip({ label, count, selected, onPress }: CountChipProps) {
  return (
    <Chip
      label={label}
      count={count}
      accessibilityLabel={`${label}, ${count} ${count === 1 ? 'garment' : 'garments'}`}
      selected={selected}
      onPress={onPress}
    />
  );
}

function FilterButton({ open, active, onPress }: { open: boolean; active: number; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={active > 0 ? `Season and status, ${active} active` : 'Season and status'}
      accessibilityState={{ expanded: open }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: open ? colors.surface : 'transparent', opacity: pressed ? 0.6 : 1 },
      ]}
    >
      <Image source="sf:line.3.horizontal.decrease" tintColor={colors.accentText} style={styles.icon} />
      {active > 0 ? (
        <Text variant="caption" color="accent" maxFontSizeMultiplier={1.5}>
          {active}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { paddingBottom: spacing.sm, gap: spacing.sm },
  top: { flexDirection: 'row', alignItems: 'center' },
  row: { flexGrow: 0, flexShrink: 1 },
  chips: { alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md },
  button: {
    flexDirection: 'row',
    gap: spacing.xs,
    minWidth: minTouch,
    minHeight: minTouch,
    marginLeft: 'auto',
    marginRight: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: { width: 22, height: 22 },
});
