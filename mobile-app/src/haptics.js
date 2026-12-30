// The vibrations of the app, and there are only two: a light tick as a checklist's
// item or a star is pressed, and the phone's "success" once a request, a message, an
// application or a review has been stored. A phone that cannot vibrate, or a build
// without the module, does nothing: neither ever fails.
import { ImpactFeedbackStyle, impactAsync, NotificationFeedbackType, notificationAsync } from "expo-haptics";

export const tick = () => impactAsync(ImpactFeedbackStyle.Light).catch(() => {});
export const success = () => notificationAsync(NotificationFeedbackType.Success).catch(() => {});
