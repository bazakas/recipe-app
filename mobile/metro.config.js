const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// The app shares its scaling and conversion code with the website ("@/lib/…").
config.watchFolders = [...config.watchFolders, path.resolve(__dirname, "../src/lib")];

module.exports = config;
