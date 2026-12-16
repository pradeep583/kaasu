// Lets the app import the shared zod schemas and helpers (../../packages/shared) as `@fin/shared`.
// The mobile app is a standalone project (not an npm workspace), so Metro is pointed at that folder directly.
const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");

const config = getDefaultConfig(__dirname);
const shared = path.resolve(__dirname, "../../packages/shared");

config.watchFolders = [...(config.watchFolders ?? []), shared];
config.resolver.extraNodeModules = {
  ...(config.resolver.extraNodeModules ?? {}),
  "@fin/shared": path.join(shared, "src"),
  // The shared package imports zod. Metro only reads watched folders, so resolve it from this app's own install.
  zod: path.resolve(__dirname, "node_modules/zod"),
};

module.exports = config;
