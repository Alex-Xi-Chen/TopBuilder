// Expo's Metro settings, with one change. src/test-build.js reads
// EXPO_PUBLIC_FIREBASE_EMULATOR, and Expo writes its value into the
// transformed file when the app is built. Metro's transform cache is not keyed
// on that value, so a build could reuse a file transformed with the other
// setting: a test build wired to the real project, or any other build wired to
// the emulators. Naming the setting in the cache version keeps the two kinds
// of build apart in the cache.
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
config.cacheVersion = `${config.cacheVersion ?? ""}|firebase-emulator:${process.env.EXPO_PUBLIC_FIREBASE_EMULATOR || "none"}`;

module.exports = config;
