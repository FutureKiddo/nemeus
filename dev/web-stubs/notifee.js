// Web-only stand-in for @notifee/react-native (see metro.config.js): every call resolves and does
// nothing, so screens can be previewed in a browser. Never bundled into the phone app.
const noop = () => Promise.resolve();

const known = {
  onForegroundEvent: () => () => {},
  onBackgroundEvent: () => {},
  getNotificationSettings: async () => ({ authorizationStatus: 1, android: { alarm: 1 } }),
  requestPermission: async () => ({ authorizationStatus: 1 }),
  isBatteryOptimizationEnabled: async () => false,
  getTriggerNotificationIds: async () => [],
  getTriggerNotifications: async () => [],
  getDisplayedNotifications: async () => [],
};

const notifee = new Proxy(known, { get: (target, prop) => (prop in target ? target[prop] : noop) });
// Enum lookups (EventType.PRESS, AndroidImportance.HIGH...) just return the member's name.
const enumeration = () => new Proxy({}, { get: (_target, prop) => String(prop) });

module.exports = {
  __esModule: true,
  default: notifee,
  AndroidCategory: enumeration(),
  AndroidImportance: enumeration(),
  // Same values as notifee's real enum, so getNotificationBlocker() sees «alarm: ENABLED» on web.
  AndroidNotificationSetting: { NOT_SUPPORTED: -1, DISABLED: 0, ENABLED: 1 },
  AndroidVisibility: enumeration(),
  AuthorizationStatus: { NOT_DETERMINED: -1, DENIED: 0, AUTHORIZED: 1, PROVISIONAL: 2 },
  EventType: enumeration(),
  TriggerType: enumeration(),
};
