import appJson from '../../../../app.json';

// expo-screen-capture registers a screenshot listener the moment it loads on Android 14+, and the
// OS throws without this permission: blocking it closed the app on the splash, every launch
// (2026-12-23). It is granted at install and never asks the user anything.
it('never blocks the permission expo-screen-capture needs to load', () => {
  expect(appJson.expo.android.blockedPermissions).not.toContain(
    'android.permission.DETECT_SCREEN_CAPTURE',
  );
});
