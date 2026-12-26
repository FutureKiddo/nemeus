// Lets the release build talk plain http:// to Elysium (the PC app) on the home network (192.168.x.x:47740).
// Android blocks cleartext traffic by default since API 28; the data is a small gym snapshot and
// only goes to a PC on the same Wi-Fi that the user paired with a code.
const { withAndroidManifest, AndroidConfig } = require('expo/config-plugins');

module.exports = function withCleartextTraffic(config) {
  return withAndroidManifest(config, (cfg) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults);
    app.$['android:usesCleartextTraffic'] = 'true';
    return cfg;
  });
};
