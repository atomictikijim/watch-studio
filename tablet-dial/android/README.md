# Android tablet app

`node tablet-dial/build-android.js` builds the standalone APK from the built tablet page and the
Java WebView wrapper here.

The APK takes its version name, version code and file name from `watch-studio-win/package.json`:
for `0.27.0-beta.2` it is `Watch-Studio-Tablet-Dial-0.27.0-beta.2.apk` with version code
`2700002`. A stable `0.27.0` has version code `2700999`, so a stable build updates a beta on the
same version, and a new minor or patch version sorts after the older one.

`watch-studio-test.keystore` is a shared test signing key (alias `watchstudio`, store and key
password `android`). It is not a secret. Keeping it in the repository lets local builds and the
release workflow sign beta APKs with the same key, so a newer APK installs over an older one.
Do not use this key for an app store release. To sign with a real key, set
`ANDROID_KEYSTORE_PATH`, `ANDROID_KEY_ALIAS`, `ANDROID_KEYSTORE_PASSWORD` and
`ANDROID_KEY_PASSWORD` for the build.
