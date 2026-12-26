const config = require('./app.json').expo;

// APP_VARIANT=development builds a separate app (own name, icon badge, package id) so the
// expo-dev-client build can live on the same phone as the real daily-use app without colliding
// — installing over it would otherwise force an uninstall (and wipe the local SQLite history)
// since a dev build isn't signed with the EAS-managed release key.
const IS_DEV = process.env.APP_VARIANT === 'development';

module.exports = {
  expo: {
    ...config,
    name: IS_DEV ? 'Nemeus Dev' : config.name,
    android: {
      ...config.android,
      package: IS_DEV ? `${config.android.package}.dev` : config.android.package,
    },
  },
};
