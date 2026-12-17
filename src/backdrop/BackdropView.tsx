import { Image } from 'expo-image';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { radius, useTheme } from '@/theme';

import type { Backdrop } from './backdrop';
import { SCENES } from './scenes';

/** Fills its parent. Only decoration, so VoiceOver skips it. */
export const BackdropView = memo(function BackdropView({ backdrop }: { backdrop: Backdrop }) {
  const { colors } = useTheme();
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      style={[styles.fill, { backgroundColor: backdrop.color ?? colors.garmentTile }]}
    >
      {backdrop.scene ? (
        <Image source={SCENES[backdrop.scene]} contentFit="cover" contentPosition="bottom" style={StyleSheet.absoluteFill} />
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFill, borderRadius: radius.md, overflow: 'hidden' },
});
