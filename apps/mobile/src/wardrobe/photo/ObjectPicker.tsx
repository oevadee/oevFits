import { Image } from 'expo-image';
import type { AnalyzeResult } from 'garment-cutout';
import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Text } from '@/components';
import { minTouch, radius, spacing, useTheme } from '@/theme';

import { describeInstance } from './describeInstance';
import { containRect, touchToImage, type NormalizedPoint, type Size } from './geometry';

type Props = {
  analysis: AnalyzeResult;
  selected: number[];
  onTap: (point: NormalizedPoint) => void;
  onToggle: (id: number) => void;
};

export function ObjectPicker({ analysis, selected, onTap, onToggle }: Props) {
  const { colors } = useTheme();
  const window = useWindowDimensions();
  const [box, setBox] = useState<Size>({ width: 0, height: 0 });
  const photo = containRect(box, analysis);
  const frame = { left: photo.x, top: photo.y, width: photo.width, height: photo.height };

  return (
    <View style={styles.container}>
      {/* VoiceOver uses the list below, where every object has a name and a state. */}
      <Pressable
        accessible={false}
        onLayout={({ nativeEvent }) => setBox(nativeEvent.layout)}
        onPress={({ nativeEvent }) => {
          const point = touchToImage(
            { x: nativeEvent.locationX, y: nativeEvent.locationY },
            box,
            analysis,
          );
          if (point) onTap(point);
        }}
        style={{ height: window.height * 0.45 }}
      >
        {/* No touches here, so locationX and locationY stay relative to the Pressable. */}
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[styles.photo, frame]}
        >
          <Image source={{ uri: analysis.imageUri }} contentFit="fill" style={StyleSheet.absoluteFill} />
          {analysis.instances.map(({ id, maskUri }) =>
            selected.includes(id) ? (
              <Image
                key={id}
                source={{ uri: maskUri }}
                contentFit="fill"
                tintColor={colors.accent}
                style={[StyleSheet.absoluteFill, styles.mask]}
              />
            ) : null,
          )}
          {analysis.instances.map(({ id, bounds }, index) => {
            const on = selected.includes(id);
            return (
              <View
                key={id}
                style={[
                  styles.badge,
                  {
                    left: (bounds.x + bounds.width / 2) * photo.width - BADGE / 2,
                    top: (bounds.y + bounds.height / 2) * photo.height - BADGE / 2,
                    backgroundColor: on ? colors.accent : colors.background,
                    borderColor: on ? colors.onAccent : colors.text,
                  },
                ]}
              >
                <Text variant="caption" color={on ? 'onAccent' : 'text'} allowFontScaling={false}>
                  {index + 1}
                </Text>
              </View>
            );
          })}
        </View>
      </Pressable>

      <View>
        {analysis.instances.map((instance, index) => {
          const on = selected.includes(instance.id);
          const place = describeInstance(instance);
          return (
            <Pressable
              key={instance.id}
              accessibilityRole="checkbox"
              accessibilityLabel={`Object ${index + 1}, ${place}`}
              accessibilityState={{ checked: on }}
              onPress={() => onToggle(instance.id)}
              style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}
            >
              <View
                style={[
                  styles.check,
                  { borderColor: on ? colors.accentText : colors.textMuted },
                  on && { backgroundColor: colors.accent },
                ]}
              >
                {on ? (
                  <Image source="sf:checkmark" tintColor={colors.onAccent} style={styles.checkIcon} />
                ) : null}
              </View>
              <View style={styles.rowText}>
                <Text>Object {index + 1}</Text>
                <Text variant="caption" color="textMuted">
                  {place}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const BADGE = 28;

const styles = StyleSheet.create({
  container: { gap: spacing.md },
  photo: { position: 'absolute', overflow: 'hidden', borderRadius: radius.sm, borderCurve: 'continuous' },
  mask: { opacity: 0.5 },
  badge: {
    position: 'absolute',
    width: BADGE,
    height: BADGE,
    borderRadius: radius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: minTouch, paddingVertical: spacing.sm },
  rowText: { flex: 1 },
  check: {
    width: 24,
    height: 24,
    borderRadius: radius.sm,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkIcon: { width: 14, height: 14 },
});
