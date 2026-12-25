const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Zod brings its error messages in 60 languages. The app shows its own texts (src/i18n), so they are
// left out of the bundle. English, Zod's default, is imported on its own and stays.
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === '../locales/index.js' && context.originModulePath.includes('/node_modules/zod/')) {
    return { type: 'empty' };
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
