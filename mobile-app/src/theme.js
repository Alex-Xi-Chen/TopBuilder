// The web app's design, for React Native. The values mirror the variables at
// the top of src/styles.css: brand orange, deep slate ink, pale drafting-paper
// blue, small radii, real borders, and one tactile primary button.

export const colors = {
  ink: "#16202e",
  ink2: "#3f4c60",
  ink3: "#5b687b",
  line: "#d9e1ea",
  line2: "#b7c3d1",
  paper: "#ffffff",
  sheet: "#eef3f8",
  sheet2: "#dfe8f2",
  brand: "#ffad24",
  brandDeep: "#f59a0c",
  brandWash: "#fff3d9",
  brandLine: "#f1cf87",
  ok: "#17704a",
  okWash: "#e4f4ec",
  danger: "#b42318",
  dangerWash: "#fdeceb",
  field: "#7b8899",
  inkSoft: "#c9d3df",
};

export const radius = { sm: 4, md: 6, lg: 10 };

export const space = { page: 20, gap: 16 };

// Archivo, as on the web, in the static weights the app needs. Each file is a
// separate family because iOS cannot pick weights out of one variable font.
export const fontFiles = {
  "Archivo-Regular": require("../assets/fonts/Archivo-Regular.ttf"),
  "Archivo-Medium": require("../assets/fonts/Archivo-Medium.ttf"),
  "Archivo-SemiBold": require("../assets/fonts/Archivo-SemiBold.ttf"),
  "Archivo-Bold": require("../assets/fonts/Archivo-Bold.ttf"),
  "Archivo-Display": require("../assets/fonts/Archivo-Display.ttf"),
};

export const fonts = {
  regular: "Archivo-Regular",
  medium: "Archivo-Medium",
  semibold: "Archivo-SemiBold",
  bold: "Archivo-Bold",
  display: "Archivo-Display",
};

// Every line height in the app goes through here. It takes a hundredth of a point
// off, or an iPhone with a 3x screen can lose the last line of a text: React Native
// rounds where a text begins and ends to whole pixels, in 32-bit numbers, and one
// that lies over point 2048 of a long page, say, can get a frame 0.0001 too low.
// Lines of whole points fill the frame and then do not fit. These leave it some
// room, and it stays as tall as it was (test/styles.test.mjs works it out).
export const leading = (points) => points - 0.01;

export const type = {
  display: { fontFamily: fonts.display, fontSize: 36, lineHeight: leading(38), letterSpacing: -0.6, color: colors.ink },
  h1: { fontFamily: fonts.bold, fontSize: 30, lineHeight: leading(34), letterSpacing: -0.35, color: colors.ink },
  h2: { fontFamily: fonts.bold, fontSize: 23, lineHeight: leading(27), letterSpacing: -0.25, color: colors.ink },
  h3: { fontFamily: fonts.semibold, fontSize: 18, lineHeight: leading(23), color: colors.ink },
  lead: { fontFamily: fonts.regular, fontSize: 17, lineHeight: leading(26), color: colors.ink2 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: leading(25), color: colors.ink },
  small: { fontFamily: fonts.regular, fontSize: 14, lineHeight: leading(20), color: colors.ink3 },
  label: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: leading(20), color: colors.ink },
};

// The phone's text size, as React Native gives it (useWindowDimensions()
// .fontScale, by which it multiplies every text's size), beyond which a few
// layouts change for the accessibility text sizes: iOS's largest standard
// size is 1.353 and its first accessibility size 1.786; Android's sizes go up
// to 1.3, and since Android 14 on from 1.5 to 2. A row of label, bar and
// score, or a bar fixed at the foot of a screen, cannot hold such text.
export const LARGE_TEXT_SCALE = 1.4;
