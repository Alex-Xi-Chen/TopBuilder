// Small values kept on the phone, as JSON: the checklist ticks and the list
// being worked on (stores/checklists.js), and review drafts (reviews-store.js).
import AsyncStorage from "@react-native-async-storage/async-storage";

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
