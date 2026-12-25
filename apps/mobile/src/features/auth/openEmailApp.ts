import { startActivityAsync } from 'expo-intent-launcher';
import { Linking, Platform } from 'react-native';

const NEW_TASK = 0x10000000; // Android flag: open the email app separately, not inside ours

/** Opens the phone's email app. Throws when that is not possible, e.g. in a web browser. */
export async function openEmailApp() {
  if (Platform.OS === 'ios') {
    await Linking.openURL('message://');
  } else if (Platform.OS === 'android') {
    await startActivityAsync('android.intent.action.MAIN', {
      category: 'android.intent.category.APP_EMAIL',
      flags: NEW_TASK,
    });
  } else {
    throw new Error('No email app available');
  }
}
