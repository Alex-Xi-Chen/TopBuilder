// For testing only: a build made with EXPO_PUBLIC_FIREBASE_EMULATOR set to a
// host (for example `EXPO_PUBLIC_FIREBASE_EMULATOR=127.0.0.1 npx expo export
// --platform web`) uses the Auth and Firestore emulators on that host (see
// firebase.js) and asks a stand-in for the assistant service there (see
// assistant-service.js), never the real ones. Expo writes the value into this
// file when the app is built, and Metro's cache keeps each value's build of it
// apart (see metro.config.js), so a build without the variable never reuses
// this file built with it, or the other way round. Release builds never set it.
//
// The host in a test build, "" in any other. No other file of the app reads the
// variable.
export const emulatorHost = process.env.EXPO_PUBLIC_FIREBASE_EMULATOR || "";

// The version as Account shows it. In a test build "(test)" stands behind it: the
// simulators' flows read that before they type anything (test/simulator/).
export const versionLine = (version) => `TopBuilder ${version}${emulatorHost ? " (test)" : ""}`;
