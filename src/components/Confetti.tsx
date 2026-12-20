import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useTheme } from '@/theme';

const PIECES = 36;
const DURATION = 1600;

type Piece = { x: number; drift: number; delay: number; spin: number; size: number; color: number; round: boolean };

/** Same pieces for the same burst, so a re-render never reshuffles them mid-flight. */
function piecesFor(seed: number): Piece[] {
  let state = seed * 9301 + 49297;
  const next = () => {
    state = (state * 9301 + 49297) % 233280;
    return state / 233280;
  };
  return Array.from({ length: PIECES }, () => ({
    x: next(),
    drift: (next() - 0.5) * 120,
    delay: next() * 250,
    spin: (next() - 0.5) * 900,
    size: 6 + next() * 6,
    color: Math.floor(next() * 3),
    round: next() > 0.6,
  }));
}

/**
 * A short burst of confetti in the theme's colours, for a happy moment. Change `burst` to play it
 * again; 0 plays nothing. With Reduce Motion on, nothing moves and nothing shows.
 */
export function Confetti({ burst }: { burst: number }) {
  const reduce = useReduceMotion();
  const { width, height } = useWindowDimensions();
  const { colors } = useTheme();
  const pieces = useMemo(() => piecesFor(burst), [burst]);

  if (burst === 0 || reduce) return null;
  const palette = [colors.accent, colors.accentText, colors.text];
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
      {pieces.map((piece, index) => (
        <Bit key={`${burst}-${index}`} piece={piece} width={width} height={height} color={palette[piece.color]!} />
      ))}
    </View>
  );
}

function Bit({ piece, width, height, color }: { piece: Piece; width: number; height: number; color: string }) {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const run = Animated.timing(progress, {
      toValue: 1,
      delay: piece.delay,
      duration: DURATION - piece.delay,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });
    run.start();
    return () => run.stop();
  }, [piece, progress]);
  const style = {
    opacity: progress.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1, 0.8, 0] }),
    transform: [
      { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [piece.x * width, piece.x * width + piece.drift] }) },
      { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-20, height * 0.75] }) },
      { rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${piece.spin}deg`] }) },
    ],
  };
  return (
    <Animated.View
      style={[
        styles.bit,
        { width: piece.size, height: piece.round ? piece.size : piece.size * 1.6, borderRadius: piece.round ? piece.size : 2, backgroundColor: color },
        style,
      ]}
    />
  );
}

/** True while Reduce Motion is on in the iPhone's settings. */
function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then(
      (on) => active && setReduce(on),
      () => {},
    );
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {
      active = false;
      listener.remove();
    };
  }, []);
  return reduce;
}

const styles = StyleSheet.create({
  bit: { position: 'absolute', left: 0, top: 0 },
});
