const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Bundle the pre-built SQLite database (assets/kanji.db) as a static asset.
if (!config.resolver.assetExts.includes('db')) {
  config.resolver.assetExts.push('db');
}

// reader/ (Onigi Reader, the PC extension) lives in this repo but is never part of the app: keep Metro out of its
// node_modules and build output.
const path = require('path');
const readerDir = path.resolve(__dirname, 'reader').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const blockReader = new RegExp(`^${readerDir}[\\\\/].*`);
const existing = config.resolver.blockList;
config.resolver.blockList = existing
  ? [...(Array.isArray(existing) ? existing : [existing]), blockReader]
  : [blockReader];

module.exports = config;
