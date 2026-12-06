package com.minddrop.reminder;

import android.app.Activity;
import android.content.*;
import android.content.pm.ApplicationInfo;
import android.net.Uri;
import android.widget.Toast;
import java.io.File;

/** Uses Android's chooser; the installed APK is not modified or re-signed. */
final class InstallerShare {
 static final String ACTION = "com.minddrop.reminder.SHARE_INSTALLER";
 private InstallerShare() {}
 static void shareLink(Activity a) {
  Intent intent = new Intent(Intent.ACTION_SEND).setType("text/plain")
    .putExtra(Intent.EXTRA_TEXT,"MindDrop - הראש שלך קצת יותר שקט\nhttps://is.gd/minddrop");
  try { a.startActivity(Intent.createChooser(intent,"שתף את MindDrop")); }
  catch(RuntimeException e) { Toast.makeText(a,"אפשר לשתף את is.gd/minddrop",Toast.LENGTH_LONG).show(); }
 }
 static void share(Activity a) {
  ApplicationInfo info = a.getApplicationInfo();
  if((info.splitSourceDirs != null && info.splitSourceDirs.length > 0) || !new File(info.sourceDir).canRead()) {
   Toast.makeText(a,"קובץ ההתקנה אינו זמין לשיתוף. שתף את קישור ההורדה.",Toast.LENGTH_LONG).show();
   shareLink(a);
   return;
  }
  Uri u = InstallerShareProvider.uri(a);
  Intent intent = new Intent(Intent.ACTION_SEND).setType(InstallerShareProvider.MIME)
    .putExtra(Intent.EXTRA_STREAM,u)
    .putExtra(Intent.EXTRA_TITLE,InstallerShareProvider.NAME)
    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
  intent.setClipData(ClipData.newRawUri(InstallerShareProvider.NAME,u));
  try { a.startActivity(Intent.createChooser(intent,"שתף MindDrop.apk")); }
  catch(RuntimeException e) { Toast.makeText(a,"שיתוף הקובץ אינו זמין. שתף את קישור ההורדה.",Toast.LENGTH_LONG).show();shareLink(a); }
 }
}
