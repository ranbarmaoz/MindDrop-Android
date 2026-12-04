const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const main = path.join(__dirname, '../app/src/main');
const read = (name) => fs.readFileSync(path.join(main, name), 'utf8');

test('alarm window uses a theme instead of accessing the inset controller before decor creation', () => {
  const alarm = read('java/com/minddrop/reminder/AlarmActivity.java');
  // Regression: on some devices PhoneWindow.getInsetsController() dereferences
  // an uninitialized DecorView during Activity.onCreate, before it can return null.
  assert.doesNotMatch(alarm.replace(/\/\/[^\n]*/g, ''), /\.getInsetsController\s*\(/);
  const manifest = read('AndroidManifest.xml');
  assert.match(manifest, /<activity\s+android:name="\.AlarmActivity"[^>]*android:theme="@style\/AlarmTheme"/);
  const styles = read('res/values/styles.xml');
  const theme = styles.match(/<style name="AlarmTheme"[^>]*>([\s\S]*?)<\/style>/)?.[1];
  assert.ok(theme, 'AlarmTheme must exist');
  assert.match(theme, /<item name="android:windowLightStatusBar">false<\/item>/);
  assert.match(theme, /<item name="android:windowLightNavigationBar">false<\/item>/);
});
