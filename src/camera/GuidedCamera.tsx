import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { isCutoutSupported } from 'garment-cutout';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Linking, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { palettes, radius, spacing } from '@/theme';
import { CATEGORY_INFO } from '@/wardrobe/categories';
import type { Category } from '@/wardrobe/types';

import { CameraMessage, CameraText, RoundButton } from './controls';
import { readGuideOn, writeGuideOn } from './guidePreference';
import { guideArea, PHOTO_RATIO } from './guideRegion';
import { GuideOutline } from './guides';
import { Level } from './Level';

export type GuidedCameraProps = {
  category: Category;
  onPhoto: (photo: { uri: string }) => void;
  onClose: () => void;
  onPickLibrary: () => void;
};

// The camera stays dark in the light theme too, so that the scene is judged against black.
const colors = palettes.dark;

// Nearly lossless, at a third of the size of quality 1.
const JPEG_QUALITY = 0.95;

type Status = 'starting' | 'ready' | 'failed';

export function GuidedCamera({ category, onPhoto, onClose, onPickLibrary }: GuidedCameraProps) {
  const focused = useIsFocused();
  const inForeground = useInForeground();
  // Unmounting the preview, rather than pausing it, guarantees that the shutter only works again
  // once the new session runs. A photo from a stopped session would crash natively.
  const running = focused && inForeground;

  const [permission, askPermission, refreshPermission] = useCameraPermissions();
  const [status, setStatus] = useState<Status>('starting');
  const [guideOn, setGuideOn] = useState(readGuideOn);
  const [torchOn, setTorchOn] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [captureFailed, setCaptureFailed] = useState(false);
  const [space, setSpace] = useState({ width: 0, height: 0 });

  const camera = useRef<CameraView>(null);
  // State is too slow to stop the second tap of a double tap.
  const busy = useRef(false);
  const wanted = useRef(false);

  const { label, tip } = CATEGORY_INFO[category];
  const hasCamera = isCutoutSupported();
  const granted = permission?.granted === true;
  const live = hasCamera && granted && status !== 'failed';
  const canShoot = live && running && status === 'ready';

  useEffect(() => {
    wanted.current = focused;
    return () => {
      wanted.current = false;
    };
  }, [focused]);

  useEffect(() => {
    if (!running) return;
    // The user may just have come back from Settings.
    refreshPermission().catch(() => {});
    return () => {
      setStatus('starting');
      setTorchOn(false);
    };
  }, [running, refreshPermission]);

  const toggleGuide = () => {
    setGuideOn(!guideOn);
    writeGuideOn(!guideOn);
  };

  const shoot = async () => {
    if (busy.current || !canShoot) return;
    busy.current = true;
    setCapturing(true);
    setCaptureFailed(false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    let uri: string | undefined;
    try {
      uri = (await camera.current?.takePictureAsync({ quality: JPEG_QUALITY }))?.uri;
    } catch (error) {
      console.warn('Could not take the photo', error);
    }
    busy.current = false;
    setCapturing(false);
    // Closed or left while the photo was being processed.
    if (!wanted.current) return;
    if (uri) onPhoto({ uri });
    else setCaptureFailed(true);
  };

  const preview = fitPreview(space.width, space.height);
  const area = guideArea(preview.width, preview.height);

  const renderStage = () => {
    if (!hasCamera) {
      return <CameraMessage title="No camera here" body="The simulator has no camera. Choose a photo instead." />;
    }
    if (!permission) return null;
    if (!granted) {
      return permission.canAskAgain ? (
        <CameraMessage
          title="Photograph your clothes"
          body="oevFits needs the camera for this. Photos stay on your iPhone."
          action={{ label: 'Continue', onPress: () => void askPermission().catch(() => {}) }}
        />
      ) : (
        <CameraMessage
          title="Camera access is off"
          body="Turn on Camera for oevFits in Settings, or choose a photo from your library."
          action={{ label: 'Open Settings', onPress: () => void Linking.openSettings().catch(() => {}) }}
        />
      );
    }
    if (status === 'failed') {
      return (
        <CameraMessage
          title="The camera did not start"
          body="Another app may be using it. You can also choose a photo from your library."
          action={{ label: 'Try again', onPress: () => setStatus('starting') }}
        />
      );
    }
    return (
      <View style={[styles.preview, preview]}>
        {running && preview.width > 0 ? (
          <CameraView
            ref={camera}
            style={StyleSheet.absoluteFill}
            facing="back"
            enableTorch={torchOn}
            onCameraReady={() => setStatus((now) => (now === 'starting' ? 'ready' : now))}
            // Later errors are about a session that has already recovered.
            onMountError={() => setStatus((now) => (now === 'starting' ? 'failed' : now))}
            accessible
            accessibilityRole="image"
            accessibilityLabel={guideOn ? `Camera preview with ${label} guide` : 'Camera preview'}
          />
        ) : null}
        {guideOn ? (
          <View style={[styles.guide, area]} pointerEvents="none">
            <GuideOutline category={category} width={area.width} height={area.height} color={colors.text} />
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="light" />
      <View style={styles.topBar}>
        <RoundButton icon="close" label="Close camera" onPress={onClose} />
        <Level active={live && running} />
        <RoundButton
          icon="torch"
          label="Torch"
          checked={torchOn}
          disabled={!canShoot}
          onPress={() => setTorchOn(!torchOn)}
        />
      </View>

      <View
        style={styles.stage}
        onLayout={({ nativeEvent: { layout } }) => setSpace({ width: layout.width, height: layout.height })}
      >
        {renderStage()}
      </View>

      {live ? (
        <View style={styles.tip} accessibilityLiveRegion="polite">
          <CameraText muted={!captureFailed} style={styles.centred}>
            {captureFailed ? 'That photo did not work. Try again.' : tip}
          </CameraText>
        </View>
      ) : null}

      <View style={styles.bottomBar}>
        <RoundButton icon="library" label="Library" hint="Choose a photo instead" caption onPress={onPickLibrary} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Take photo"
          accessibilityState={{ disabled: !canShoot || capturing, busy: capturing }}
          disabled={!canShoot || capturing}
          onPress={shoot}
          style={({ pressed }) => [styles.shutter, { opacity: canShoot ? 1 : 0.3 }, pressed && styles.shutterPressed]}
        >
          <View style={styles.shutterCore}>
            {capturing ? <ActivityIndicator color={colors.background} /> : null}
          </View>
        </Pressable>
        <RoundButton icon="guide" label="Guide" hint="Shows where to place the clothes" caption checked={guideOn} onPress={toggleGuide} />
      </View>
    </SafeAreaView>
  );
}

/**
 * The preview fills its view and expo-camera crops the photo to the view's proportions. At exactly
 * 3:4, the sensor's own, nothing is cropped, so the preview shows what the photo will contain.
 */
export function fitPreview(width: number, height: number) {
  const previewWidth = Math.max(0, Math.min(width, height * PHOTO_RATIO));
  return { width: previewWidth, height: previewWidth / PHOTO_RATIO };
}

/** True during short interruptions too, such as Control Centre or the permission prompt. */
function useInForeground(): boolean {
  const [inForeground, setInForeground] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => setInForeground(state !== 'background'));
    return () => subscription.remove();
  }, []);
  return inForeground;
}

const SHUTTER = 76;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  preview: { overflow: 'hidden', backgroundColor: colors.surface },
  guide: { position: 'absolute' },
  tip: { paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  centred: { textAlign: 'center' },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  shutter: {
    width: SHUTTER,
    height: SHUTTER,
    borderRadius: radius.full,
    borderWidth: 4,
    borderColor: colors.text,
    padding: 4,
  },
  shutterPressed: { transform: [{ scale: 0.94 }] },
  shutterCore: {
    flex: 1,
    borderRadius: radius.full,
    backgroundColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
