import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { subscribeOutfits } from '@/outfits/storage';
import { subscribeRatings } from '@/ratings/storage';
import { openedFromReminder } from '@/ratings/ui/ratingTime';
import { useCalendarDate } from '@/weather/date';

import { readTarget } from './plan';
import { syncReminders } from './schedule';
import { subscribeReminderSettings } from './settings';

// Also while the app is open, but never a number on its icon.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
  }),
});

/** Keeps the reminders right and opens what they are about. For the root layout, once. */
export function useReminders(): void {
  const router = useRouter();
  const date = useCalendarDate();
  const handled = useRef<string | null>(null);

  useEffect(() => {
    const sync = () => void syncReminders();
    sync();
    const stops = [subscribeOutfits(sync), subscribeRatings(sync), subscribeReminderSettings(sync)];
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync();
    });
    return () => {
      stops.forEach((stop) => stop());
      appState.remove();
    };
  }, [date]);

  useEffect(() => {
    const open = (response: Notifications.NotificationResponse | null) => {
      if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
      const { date: deliveredAt, request } = response.notification;
      const target = readTarget(request.content.data);
      // The tap that started the app can come twice: as the last response and as an event.
      const key = `${request.identifier}@${deliveredAt}`;
      if (!target || handled.current === key) return;
      handled.current = key;
      Notifications.clearLastNotificationResponse();
      if (target.to === 'today') {
        // Goes back to the tabs, where a screen with unsaved changes asks first.
        router.dismissTo('/');
      } else {
        openedFromReminder(target.date);
        router.navigate({ pathname: '/rate/[date]', params: { date: target.date } });
      }
    };
    const subscription = Notifications.addNotificationResponseReceivedListener(open);
    open(Notifications.getLastNotificationResponse());
    return () => subscription.remove();
  }, [router]);
}
