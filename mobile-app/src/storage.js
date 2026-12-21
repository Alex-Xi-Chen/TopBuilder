// Small values kept on the phone: checklist ticks and the list being worked on.
// The keys match the web app's localStorage keys.
import AsyncStorage from "@react-native-async-storage/async-storage";

export const CHECKS_KEY = "topbuilder:checks";
export const LIST_KEY = "topbuilder:checklist";

export async function readJson(key, fallback) {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export async function writeJson(key, value) {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can fail when the phone is full; the value then lasts for this session.
  }
}

export async function removeKey(key) {
  try {
    await AsyncStorage.removeItem(key);
  } catch {
    // Left on the phone: nothing reads it without its account.
  }
}
