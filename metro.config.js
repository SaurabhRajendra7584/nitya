const path = require('path');
const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * @type {import('@react-native/metro-config').MetroConfig}
 */
const config = {
  resolver: {
    // /wallet is a separate web (Vite) app with its own node_modules and React
    // copy; Metro must never crawl or resolve into it.
    blockList: [
      new RegExp(
        `^${path.join(__dirname, 'wallet').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\/\\\\].*`,
      ),
    ],
  },
};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);
