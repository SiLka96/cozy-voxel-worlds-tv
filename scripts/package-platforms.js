#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const STORE_KIT_DIR = path.join(ROOT, 'releases', 'store-kit');
const DIST_DIR = path.join(ROOT, 'dist');

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function cleanDir(dir) {
  if (fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  ensureDir(dir);
}

function copyFileIfExists(src, dest) {
  if (!fs.existsSync(src)) {
    return false;
  }
  ensureDir(path.dirname(dest));
  fs.copyFileSync(src, dest);
  return true;
}

function copyDirRecursive(src, dest) {
  if (!fs.existsSync(src)) return 0;
  ensureDir(dest);
  let count = 0;
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      count += copyDirRecursive(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
      count += 1;
    }
  }
  return count;
}

function main() {
  const manifest = {
    app: 'Cozy Voxel Worlds TV',
    appId: 'com.cozyvoxel.worlds',
    version: '1.0.0',
    generatedAt: new Date().toISOString(),
    stages: {}
  };

  // 1. Copy generated store assets into platform source trees
  // NOTE: Never overwrite authoritative Roku 540x405 and 290x218 focus posters.
  const protectedRokuImages = new Set([
    'platforms/roku/images/roku-poster-fhd-540x405.png',
    'platforms/roku/images/roku-poster-hd-290x218.png'
  ]);
  const storeCopies = [
    ['icons/tizen-icon-117x117.png', 'platforms/tizen/icon.png'],
    ['icons/webos-icon-80x80.png', 'platforms/webos/icon.png'],
    ['icons/webos-large-icon-130x130.png', 'platforms/webos/largeIcon.png'],
    ['banners/roku-poster-fhd-1080x720.png', 'platforms/roku/images/roku-poster-fhd-1080x720.png'],
    ['banners/roku-poster-hd-540x405.png', 'platforms/roku/images/roku-poster-hd-540x405.png'],
    ['banners/roku-splash-fhd-1920x1080.png', 'platforms/roku/images/roku-splash-fhd-1920x1080.png'],
    ['banners/android-tv-banner-320x180.png', 'platforms/android-tv/app/src/main/res/drawable-xhdpi/tv_banner.png'],
    ['icons/icon-512x512.png', 'platforms/android-tv/app/src/main/res/drawable-xhdpi/ic_launcher.png']
  ];

  const copiedIcons = [];
  for (const [srcRel, destRel] of storeCopies) {
    if (protectedRokuImages.has(destRel)) {
      continue;
    }
    const src = path.join(STORE_KIT_DIR, srcRel);
    const dest = path.join(ROOT, destRel);
    if (destRel.startsWith('platforms/roku/images/') && !fs.existsSync(dest)) {
      continue;
    }
    if (copyFileIfExists(src, dest)) {
      copiedIcons.push(destRel);
    }
  }
  manifest.storeAssetsSynced = copiedIcons;

  // 2. Stage dist/web-pwa/ (include store screenshots for about.html gallery ONLY here)
  const webPwaDir = path.join(DIST_DIR, 'web-pwa');
  cleanDir(webPwaDir);
  let webPwaCount = copyDirRecursive(PUBLIC_DIR, webPwaDir);
  const screenshotsSrcDir = path.join(STORE_KIT_DIR, 'screenshots');
  const screenshotsDestDir = path.join(webPwaDir, 'screenshots');
  if (fs.existsSync(screenshotsSrcDir)) {
    ensureDir(screenshotsDestDir);
    const shotEntries = fs.readdirSync(screenshotsSrcDir, { withFileTypes: true });
    for (const entry of shotEntries) {
      if (entry.isFile() && entry.name.toLowerCase().endsWith('.png')) {
        fs.copyFileSync(path.join(screenshotsSrcDir, entry.name), path.join(screenshotsDestDir, entry.name));
        webPwaCount += 1;
      }
    }
  }
  manifest.stages.webPwa = {
    path: 'dist/web-pwa',
    files: webPwaCount
  };

  // 3. Stage dist/tizen/
  const tizenDir = path.join(DIST_DIR, 'tizen');
  cleanDir(tizenDir);
  let tizenCount = copyDirRecursive(PUBLIC_DIR, tizenDir);
  if (copyFileIfExists(path.join(ROOT, 'platforms', 'tizen', 'config.xml'), path.join(tizenDir, 'config.xml'))) tizenCount += 1;
  if (copyFileIfExists(path.join(ROOT, 'platforms', 'tizen', 'icon.png'), path.join(tizenDir, 'icon.png'))) tizenCount += 1;
  manifest.stages.tizen = {
    path: 'dist/tizen',
    files: tizenCount
  };

  // 4. Stage dist/webos/
  const webosDir = path.join(DIST_DIR, 'webos');
  cleanDir(webosDir);
  let webosCount = copyDirRecursive(PUBLIC_DIR, webosDir);
  if (copyFileIfExists(path.join(ROOT, 'platforms', 'webos', 'appinfo.json'), path.join(webosDir, 'appinfo.json'))) webosCount += 1;
  if (copyFileIfExists(path.join(ROOT, 'platforms', 'webos', 'icon.png'), path.join(webosDir, 'icon.png'))) webosCount += 1;
  if (copyFileIfExists(path.join(ROOT, 'platforms', 'webos', 'largeIcon.png'), path.join(webosDir, 'largeIcon.png'))) webosCount += 1;
  manifest.stages.webos = {
    path: 'dist/webos',
    files: webosCount
  };

  // 5. Copy public/ into Android TV assets
  const androidAssetsDir = path.join(ROOT, 'platforms', 'android-tv', 'app', 'src', 'main', 'assets', 'public');
  cleanDir(androidAssetsDir);
  manifest.stages.androidTvAssets = {
    path: 'platforms/android-tv/app/src/main/assets/public',
    files: copyDirRecursive(PUBLIC_DIR, androidAssetsDir)
  };

  // 6. Write dist/BUILD_MANIFEST.json
  ensureDir(DIST_DIR);
  const manifestPath = path.join(DIST_DIR, 'BUILD_MANIFEST.json');
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

  console.log('Cozy Voxel Worlds TV staging complete:', manifestPath);
  console.log(JSON.stringify(manifest.stages, null, 2));
}

main();
