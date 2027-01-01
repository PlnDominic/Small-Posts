// A single reminder for the next evening, made and shown by the phone itself. Nothing is sent to us.
// Each finished match moves it on a day, so it only appears after a day without playing.
import { Alert, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

const HOUR = 18;

export async function remindTomorrow() {
  if (!(await Notifications.getPermissionsAsync()).granted) return;
  await Notifications.cancelAllScheduledNotificationsAsync();
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(HOUR, 0, 0, 0);
  if (Platform.OS === 'android')
    await Notifications.setNotificationChannelAsync('daily', { name: 'Daily challenge', importance: Notifications.AndroidImportance.DEFAULT });
  await Notifications.scheduleNotificationAsync({
    content: { title: 'Small Poles', body: "Today's street challenge is ready. Come and play." },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: 'daily' },
  });
}

export function offerReminder() {
  Alert.alert('Daily challenge', 'Should we remind you tomorrow evening if you have not played?', [
    { text: 'Not now', style: 'cancel' },
    { text: 'Remind me', onPress: () => void Notifications.requestPermissionsAsync().then(remindTomorrow) },
  ]);
}
