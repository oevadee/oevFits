import { CATEGORY_INFO } from '@oevfits/core/wardrobe/categories';
import { colorName, PATTERN_LABELS, SEASON_LABELS, WARMTH_LABELS } from '@oevfits/core/wardrobe/form/labels';
import { SEASONS, type Garment, type GarmentColor } from '@oevfits/core/wardrobe/types';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components';
import { OCCASION_LABELS, useOccasionsEnabled } from '@/profile/occasions';
import { radius, spacing, useTheme } from '@/theme';


export function GarmentInfo({ garment }: { garment: Garment }) {
  const occasionsOn = useOccasionsEnabled();
  return (
    <View style={styles.info}>
      <View style={styles.facts}>
        {facts(garment, occasionsOn).map(([label, value]) => (
          <Fact key={label} label={label} value={value} />
        ))}
      </View>
      {garment.colors.length > 0 ? (
        <View style={styles.colors}>
          {garment.colors.map((color, index) => (
            <Swatch key={`${index}-${color.hex}`} color={color} />
          ))}
        </View>
      ) : null}
      {garment.note ? <Text color="textMuted">{garment.note}</Text> : null}
    </View>
  );
}

function facts(garment: Garment, occasionsOn: boolean): [label: string, value: string][] {
  const { category, seasons, warmth, pattern, rainOk, occasions } = garment;
  const every = seasons.length === 0 || seasons.length === SEASONS.length;
  return [
    ['Category', CATEGORY_INFO[category].label],
    ['Seasons', every ? 'All year' : seasons.map((season) => SEASON_LABELS[season]).join(', ')],
    ['Warmth', WARMTH_LABELS[warmth]],
    ['Pattern', PATTERN_LABELS[pattern]],
    ...(rainOk ? [['Rain', 'Fine in the rain'] as [string, string]] : []),
    ...(occasionsOn
      ? [['Occasions', occasions.map((occasion) => OCCASION_LABELS[occasion]).join(', ') || 'None yet'] as [string, string]]
      : []),
  ];
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={styles.fact}>
      <Text color="textMuted">{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

function Swatch({ color }: { color: GarmentColor }) {
  const { colors } = useTheme();
  const name = colorName(color.hex);
  return (
    <View
      accessible
      accessibilityLabel={`Colour: ${name}, ${Math.round(color.share * 100)} percent`}
      style={styles.swatch}
    >
      <View style={[styles.dot, { backgroundColor: color.hex, borderColor: colors.textMuted }]} />
      <Text variant="caption" style={styles.swatchText}>
        {name}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  info: { gap: spacing.md },
  facts: { gap: spacing.sm },
  fact: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: spacing.md },
  value: { flexShrink: 1 },
  colors: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  swatch: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  swatchText: { flexShrink: 1 },
  dot: { width: 28, height: 28, borderRadius: radius.full, borderWidth: StyleSheet.hairlineWidth },
});
