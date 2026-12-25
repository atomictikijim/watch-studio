'use strict';

/* Builds the standalone Android tablet app into tablet-dial/android/build/.
 *
 *   node tablet-dial/build-android.js
 *
 * The app wraps the same tablet page in a WebView and carries every file inside the APK.
 * It asks for no internet permission, so it works with no network from the first launch and
 * needs neither the Windows app nor the hosted preview. The build uses the Android SDK
 * build-tools and platform already installed on this PC: aapt2, javac, d8, zipalign and
 * apksigner, with no Gradle download.
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const HERE = __dirname;
const REPO = path.resolve(HERE, '..');
const ANDROID = path.join(HERE, 'android');
const BUILD = path.join(ANDROID, 'build');
const SITE = path.join(HERE, 'site', 'public');
const BUILD_TOOLS_VERSION = '34.0.0';
const PLATFORM = 'android-34';
const MIN_SDK = '26';
const TARGET_SDK = '34';

/* The main package's version is the only place the number lives. It names the APK and fills
 * the Android versionName. The versionCode rises with each beta and a stable build sits above
 * every beta of the same major.minor.patch, so a newer APK installs over an older one. */
const pkg = JSON.parse(fs.readFileSync(path.join(REPO, 'watch-studio-win', 'package.json'), 'utf8'));
const VERSION = pkg.version;

function versionCodeFor(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-beta\.(\d+))?$/.exec(version);
  if (!match) throw new Error('Unsupported package version for Android build: ' + version);
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  /* A stable build takes 999 so it sits above every beta of the same version; betas run 1–998. */
  const beta = match[4] ? Number(match[4]) : 999;
  if (major > 99 || minor > 99 || patch > 99 || (match[4] && beta > 998)) {
    throw new Error('Package version is too large for the Android version code: ' + version);
  }
  return major * 10000000 + minor * 100000 + patch * 1000 + beta;
}

const VERSION_CODE = versionCodeFor(VERSION);
const OUT_APK = path.join(BUILD, 'Watch-Studio-Tablet-Dial-' + VERSION + '.apk');

function findSdk() {
  const candidates = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    path.join(os.homedir(), 'AppData', 'Local', 'Android', 'Sdk'),
    path.join(os.homedir(), 'Android', 'Sdk'),
    'C:\\Android\\android-sdk',
    'C:\\Program Files (x86)\\Android\\android-sdk',
    '/usr/lib/android-sdk'
  ].filter(Boolean);
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'platforms', PLATFORM, 'android.jar')) &&
        fs.existsSync(path.join(dir, 'build-tools', BUILD_TOOLS_VERSION))) {
      return dir;
    }
  }
  throw new Error('Android SDK with platform ' + PLATFORM + ' and build-tools ' + BUILD_TOOLS_VERSION + ' was not found. Set ANDROID_HOME.');
}

function run(cmd, args, opts) {
  const res = spawnSync(cmd, args, Object.assign({ stdio: 'inherit' }, opts || {}));
  if (res.error) throw res.error;
  if (res.status !== 0) throw new Error(cmd + ' failed with exit ' + res.status);
}

function listFiles(dir, suffix) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push.apply(out, listFiles(full, suffix));
    else if (!suffix || full.endsWith(suffix)) out.push(full);
  }
  return out;
}

const sdk = findSdk();
const buildTools = path.join(sdk, 'build-tools', BUILD_TOOLS_VERSION);
const androidJar = path.join(sdk, 'platforms', PLATFORM, 'android.jar');
const exe = process.platform === 'win32' ? '.exe' : '';
const aapt2 = path.join(buildTools, 'aapt2' + exe);
const zipalign = path.join(buildTools, 'zipalign' + exe);
const d8Jar = path.join(buildTools, 'lib', 'd8.jar');
const apksignerJar = path.join(buildTools, 'lib', 'apksigner.jar');

/* Build the tablet page first so the APK always carries the current files. */
run(process.execPath, [path.join(HERE, 'build-site.js')], { cwd: path.resolve(HERE, '..') });

fs.rmSync(BUILD, { recursive: true, force: true });
const assetsWww = path.join(BUILD, 'assets', 'www');
const resDir = path.join(BUILD, 'res');
const genDir = path.join(BUILD, 'gen');
const classesDir = path.join(BUILD, 'classes');
const dexDir = path.join(BUILD, 'dex');
fs.mkdirSync(path.join(assetsWww, 'icons'), { recursive: true });
fs.mkdirSync(path.join(assetsWww, 'renderer'), { recursive: true });
fs.mkdirSync(path.join(resDir, 'values'), { recursive: true });
fs.mkdirSync(path.join(resDir, 'mipmap-xxxhdpi'), { recursive: true });
fs.mkdirSync(genDir, { recursive: true });
fs.mkdirSync(classesDir, { recursive: true });
fs.mkdirSync(dexDir, { recursive: true });

/* Copy the page and icons, but not the service worker: the APK is already local. */
for (const name of ['index.html', 'tablet.css', 'tablet.js', 'manifest.webmanifest']) {
  fs.copyFileSync(path.join(SITE, name), path.join(assetsWww, name));
}
for (const icon of ['icon-192.png', 'icon-512.png', 'apple-touch-icon.png']) {
  fs.copyFileSync(path.join(SITE, 'icons', icon), path.join(assetsWww, 'icons', icon));
}
for (const file of listFiles(path.join(SITE, 'renderer'), '.js')) {
  fs.copyFileSync(file, path.join(assetsWww, 'renderer', path.basename(file)));
}
fs.copyFileSync(path.join(ANDROID, 'res', 'values', 'strings.xml'), path.join(resDir, 'values', 'strings.xml'));
fs.copyFileSync(path.join(ANDROID, 'res', 'values', 'styles.xml'), path.join(resDir, 'values', 'styles.xml'));
fs.copyFileSync(path.join(HERE, 'icons', 'icon-192.png'), path.join(resDir, 'mipmap-xxxhdpi', 'ic_launcher.png'));

/* 1. Compile the resources and link the manifest and resource table. Assets are added later
 * with jar: aapt2 on Windows stores -A asset paths with backslashes, which the WebView's
 * AssetManager cannot open. */
const resZip = path.join(BUILD, 'res.zip');
const baseApk = path.join(BUILD, 'base.apk');
run(aapt2, ['compile', '--dir', resDir, '-o', resZip]);
run(aapt2, ['link', '-o', baseApk, '-I', androidJar,
  '--manifest', path.join(ANDROID, 'AndroidManifest.xml'),
  '--java', genDir,
  '--version-code', String(VERSION_CODE),
  '--version-name', VERSION,
  '--min-sdk-version', MIN_SDK,
  '--target-sdk-version', TARGET_SDK,
  resZip]);

/* 2. Compile the Java activity, asset server and save bridge, then turn them into dex. */
const javaFiles = listFiles(path.join(ANDROID, 'src'), '.java').concat(listFiles(genDir, '.java'));
run('javac', ['-encoding', 'UTF-8', '-source', '8', '-target', '8',
  '-bootclasspath', androidJar, '-classpath', androidJar, '-d', classesDir].concat(javaFiles));
const classFiles = listFiles(classesDir, '.class');
run('java', ['-cp', d8Jar, 'com.android.tools.r8.D8',
  '--release', '--min-api', MIN_SDK, '--lib', androidJar, '--output', dexDir].concat(classFiles));

/* 3. Add the forward-slash assets and dex, align, and sign with the shared test key.
 * Local builds and the release workflow use the same key, so beta APKs install over each
 * other. A real signing key can be supplied through the ANDROID_KEY* variables. */
run('jar', ['--update', '--file', baseApk, '-C', BUILD, 'assets', '-C', dexDir, 'classes.dex']);
const alignedApk = path.join(BUILD, 'aligned.apk');
run(zipalign, ['-f', '4', baseApk, alignedApk]);

const keystore = process.env.ANDROID_KEYSTORE_PATH || path.join(ANDROID, 'watch-studio-test.keystore');
const keyAlias = process.env.ANDROID_KEY_ALIAS || 'watchstudio';
const storePass = process.env.ANDROID_KEYSTORE_PASSWORD || 'android';
const keyPass = process.env.ANDROID_KEY_PASSWORD || 'android';
if (!fs.existsSync(keystore)) {
  if (process.env.ANDROID_KEYSTORE_PATH) throw new Error('Android keystore not found: ' + keystore);
  run('keytool', ['-genkeypair', '-keystore', keystore, '-storepass', storePass,
    '-alias', keyAlias, '-keypass', keyPass, '-keyalg', 'RSA', '-keysize', '2048',
    '-validity', '10000', '-dname', 'CN=Watch Studio Test,O=Watch Studio,C=GB']);
}
run('java', ['-jar', apksignerJar, 'sign', '--ks', keystore,
  '--ks-pass', 'pass:' + storePass, '--key-pass', 'pass:' + keyPass,
  '--ks-key-alias', keyAlias, '--out', OUT_APK, alignedApk]);
run('java', ['-jar', apksignerJar, 'verify', OUT_APK]);

const size = fs.statSync(OUT_APK).size;
console.log('Built ' + path.relative(REPO, OUT_APK) + ' (' + size + ' bytes, version ' + VERSION + ', code ' + VERSION_CODE + ', min Android 8.0)');
