import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { ActionSheetIOS, Alert, StyleSheet, View } from 'react-native';

import { Button, Text } from '@/components';
import { useSyncStatus } from '@/sync';
import { spacing } from '@/theme';
import type { Garment } from '@/wardrobe/types';
import type { DayWeather } from '@/weather/types';

import { useMyAccount } from '../friends/store';
import { refreshFeed } from '../posts/feed';
import { shareDay, unshareDay, useSharedDay, type ShareResult } from '../posts/shared';
import { PROBLEM_WORDS } from '../problems';

type Props = { date: string; garments: readonly Garment[]; weather: DayWeather | null };

const words = (result: Exclude<ShareResult, 'ok'>) =>
  result === 'failed' ? 'The outfit could not be shared. Try again.' : PROBLEM_WORDS[result];

type Photo = { uri: string; width?: number; height?: number };

async function takePhoto(source: 'camera' | 'library'): Promise<Photo | null> {
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: false, quality: 1 };
  if (source === 'camera') {
    const { granted } = await ImagePicker.requestCameraPermissionsAsync();
    if (!granted) {
      Alert.alert('No access to the camera', 'Allow oevFits to use the camera in the Settings app.');
      return null;
    }
  }
  const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  const asset = result.canceled ? undefined : result.assets[0];
  return asset ? { uri: asset.uri, width: asset.width, height: asset.height } : null;
}

/**
 * Right below the worn outfit: one tap shares it with friends, with no questions. Once shared, a photo
 * of the outfit can be added, and the post taken back.
 */
export function ShareWithFriends({ date, garments, weather }: Props) {
  const router = useRouter();
  const signedIn = useSyncStatus().email !== null;
  const account = useMyAccount();
  const shared = useSharedDay(date);
  const [problem, setProblem] = useState<string | null>(null);

  if (!signedIn || garments.length === 0) return null;

  const share = async (photo?: Photo | null) => {
    setProblem(null);
    const result = await shareDay({ date, garments, weather, photo });
    if (result !== 'ok') return setProblem(words(result));
    void refreshFeed();
  };

  const start = () => {
    if (account === null) {
      // Friends find each other by username, so that comes first.
      router.navigate('/friends');
      return;
    }
    void share();
  };

  const pickPhoto = () => {
    const hasPhoto = shared.photoPath !== null;
    const options = ['Take photo', 'Choose from library', ...(hasPhoto ? ['Remove photo'] : []), 'Cancel'];
    ActionSheetIOS.showActionSheetWithOptions(
      { options, cancelButtonIndex: options.length - 1, destructiveButtonIndex: hasPhoto ? 2 : undefined },
      (index) => {
        if (index === 0 || index === 1) {
          void takePhoto(index === 0 ? 'camera' : 'library').then((photo) => photo && share(photo));
        } else if (hasPhoto && index === 2) void share(null);
      },
    );
  };

  const unshare = () =>
    Alert.alert('Take this fit back?', 'Your friends stop seeing it, with its hearts and comments.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Unshare',
        style: 'destructive',
        onPress: async () => {
          setProblem(null);
          const result = await unshareDay(date);
          if (result !== 'ok') return setProblem(words(result));
          void refreshFeed();
        },
      },
    ]);

  return (
    <View style={styles.box}>
      {shared.postId ? (
        <View style={styles.row}>
          <Text color="textMuted" style={styles.grow}>
            Shared with friends
          </Text>
          <Button label={shared.photoPath ? 'Photo' : 'Add photo'} accessibilityLabel={shared.photoPath ? 'Change the photo' : 'Add a photo of the outfit'} variant="quiet" onPress={pickPhoto} disabled={shared.busy} />
          <Button label="Unshare" variant="quiet" onPress={unshare} disabled={shared.busy} />
        </View>
      ) : (
        <Button
          label="Share with friends"
          icon="person.2"
          variant="soft"
          large
          onPress={start}
          loading={shared.busy}
          accessibilityHint={account === null ? 'Pick a username first, on the Friends tab' : 'Your friends see this outfit in their feed'}
        />
      )}
      {problem ? (
        <Text variant="caption" color="danger" accessibilityRole="alert">
          {problem}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  grow: { flex: 1 },
});
