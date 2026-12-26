import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const APP_NAME = 'Biotech Google Lab';
const BUNDLE_ID = 'lab.biotechgoogle.desktop';
const OUT_DIR = path.resolve(ROOT, 'dist-mac');
const APP_BUNDLE = path.join(OUT_DIR, `${APP_NAME}.app`);
const ELECTRON_TEMPLATE = path.join(ROOT, 'node_modules', 'electron', 'dist', 'Electron.app');
const ICON_CANDIDATES = [
  path.resolve(ROOT, 'assets', 'app-icon.icns'),
  path.resolve(ROOT, '..', 'assets', 'app-icon.icns'),
];
const ICON_PATH = ICON_CANDIDATES.find((p) => fs.existsSync(p));

function run(cmd, args) {
  execFileSync(cmd, args, { stdio: 'inherit' });
}

function main() {
  if (!fs.existsSync(path.join(ROOT, 'dist', 'index.html'))) {
    throw new Error('dist/index.html missing. Run npm run build:web first.');
  }
  if (!fs.existsSync(ELECTRON_TEMPLATE)) {
    throw new Error('Electron.app not found in node_modules/electron/dist. Run npm install first.');
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.rmSync(APP_BUNDLE, { recursive: true, force: true });

  console.log(`Assembling macOS app bundle: ${APP_BUNDLE}`);
  // ditto preserves macOS framework symlinks and extended attributes faithfully
  run('ditto', [ELECTRON_TEMPLATE, APP_BUNDLE]);

  const resourcesDir = path.join(APP_BUNDLE, 'Contents', 'Resources');
  const appDir = path.join(resourcesDir, 'app');

  // Remove Electron's default demo app bundle
  fs.rmSync(path.join(resourcesDir, 'default_app.asar'), { force: true });
  fs.mkdirSync(appDir, { recursive: true });

  // Copy compiled frontend, Electron main/preload, and zero-dependency scientific gateway server
  for (const dirName of ['dist', 'electron', 'server']) {
    const src = path.join(ROOT, dirName);
    if (fs.existsSync(src)) {
      run('ditto', [src, path.join(appDir, dirName)]);
    }
  }

  // Write minimal runtime package.json inside app/
  const rootPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const minimalPkg = {
    name: rootPkg.name,
    version: rootPkg.version,
    main: 'electron/main.cjs',
    private: true,
  };
  fs.writeFileSync(path.join(appDir, 'package.json'), JSON.stringify(minimalPkg, null, 2));

  // If local Python venv exists (Personal Edition), record it in runtime-local.json inside the built app only
  const localVenvPy = path.join(ROOT, '.venv', 'bin', 'python3');
  if (fs.existsSync(localVenvPy) && process.env.BIOTECH_EDITION !== 'public') {
    fs.writeFileSync(
      path.join(appDir, 'runtime-local.json'),
      JSON.stringify({ pythonBin: localVenvPy, edition: 'personal' }, null, 2)
    );
  }

  // Install custom Liquid Glass macOS icon
  if (ICON_PATH) {
    fs.copyFileSync(ICON_PATH, path.join(resourcesDir, 'app.icns'));
    fs.copyFileSync(ICON_PATH, path.join(resourcesDir, 'electron.icns'));
  }

  // Rename binary & update Info.plist
  const macosDir = path.join(APP_BUNDLE, 'Contents', 'MacOS');
  const oldBin = path.join(macosDir, 'Electron');
  const newBin = path.join(macosDir, APP_NAME);
  if (fs.existsSync(oldBin)) {
    fs.renameSync(oldBin, newBin);
  }

  const plist = path.join(APP_BUNDLE, 'Contents', 'Info.plist');
  const plistUpdates = [
    ['Set :CFBundleName', APP_NAME],
    ['Set :CFBundleDisplayName', APP_NAME],
    ['Set :CFBundleExecutable', APP_NAME],
    ['Set :CFBundleIdentifier', BUNDLE_ID],
    ['Set :CFBundleIconFile', 'app.icns'],
    ['Set :CFBundleVersion', rootPkg.version || '1.0.0'],
    ['Set :CFBundleShortVersionString', rootPkg.version || '1.0.0'],
  ];

  for (const [cmd, val] of plistUpdates) {
    try {
      execFileSync('/usr/libexec/PlistBuddy', ['-c', `${cmd} "${val}"`, plist], { stdio: 'pipe' });
    } catch {
      const key = cmd.replace(/^Set /, '');
      execFileSync('/usr/libexec/PlistBuddy', ['-c', `Add ${key} string "${val}"`, plist], { stdio: 'pipe' });
    }
  }

  // Ad-hoc sign for Apple Silicon macOS so AMFI launches cleanly
  console.log('Signing macOS bundle (ad-hoc local signature)...');
  run('codesign', ['--force', '--deep', '--sign', '-', APP_BUNDLE]);

  console.log(`Built macOS application successfully: ${APP_BUNDLE}`);
}

main();
