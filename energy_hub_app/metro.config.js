const path = require('path');
const config = require('@react-native/metro-config').getDefaultConfig(__dirname);

config.watchFolders = [...config.watchFolders, path.resolve(__dirname, '..', 'shared')];

module.exports = config;
