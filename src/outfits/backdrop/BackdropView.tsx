import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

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
      {backdrop.scene ? <SvgXml xml={SCENES[backdrop.scene]} width="100%" height="100%" /> : null}
    </View>
  );
});

const styles = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFill, borderRadius: radius.md, overflow: 'hidden' },
});
