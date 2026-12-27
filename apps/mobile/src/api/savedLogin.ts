import * as SecureStore from 'expo-secure-store';

const KEY = 'shopsmart.login';
// Can only be read while the phone is unlocked, and is not copied to another phone.
const options = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

/** Keeps the login in the phone's own safe (Keychain on iPhone, Keystore on Android). */
export const savedLogin = {
  read: () => SecureStore.getItemAsync(KEY, options),
  write: (text: string) => SecureStore.setItemAsync(KEY, text, options),
  remove: () => SecureStore.deleteItemAsync(KEY, options),
};
