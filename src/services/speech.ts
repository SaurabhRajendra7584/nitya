import {NativeModules, PermissionsAndroid, Platform} from 'react-native';

const native: {isAvailable(): Promise<boolean>; listen(lang: string | null): Promise<string | null>; stop(): void} | undefined =
  NativeModules.Speech;

export const speechAvailable = Platform.OS === 'android' && native !== undefined;

/**
 * Listens once and returns what was said (or null if nothing was heard).
 * Asks for the microphone permission the first time.
 */
export async function listenOnce(languageTag: string | null = null): Promise<string | null> {
  if (!native) {
    throw new Error('Voice input is not available');
  }
  const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
  if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
    throw new Error('Microphone permission was denied');
  }
  return native.listen(languageTag);
}

export function stopListening(): void {
  native?.stop();
}
