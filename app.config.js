const fs = require("node:fs");
const path = require("node:path");
const baseConfig = require("./app.json");

module.exports = () => {
  const expo = { ...baseConfig.expo };
  const android = { ...(expo.android || {}) };
  const googleServicesPath = path.resolve(__dirname, "google-services.json");

  // Solo referencia google-services.json cuando existe en disco (local o runner release),
  // para que los builds PR sin secretos (android-build.yml) no fallen durante expo prebuild.
  if (fs.existsSync(googleServicesPath)) {
    android.googleServicesFile = "./google-services.json";
  }

  const easProjectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
  const extra = { ...(expo.extra || {}) };
  if (easProjectId) {
    extra.eas = { ...(extra.eas || {}), projectId: easProjectId };
  }

  return {
    ...baseConfig,
    expo: {
      ...expo,
      android,
      ...(Object.keys(extra).length > 0 ? { extra } : {}),
    },
  };
};
