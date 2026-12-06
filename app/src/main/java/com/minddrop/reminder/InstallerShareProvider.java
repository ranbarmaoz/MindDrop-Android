package com.minddrop.reminder;

import android.content.*;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;

/** Shares only the installed base APK, never application data or cached updates. */
public final class InstallerShareProvider extends ContentProvider {
 static final String NAME = "MindDrop.apk";
 static final String MIME = "application/vnd.android.package-archive";
 @Override public boolean onCreate() { return true; }
 static Uri uri(Context c) { return new Uri.Builder().scheme("content").authority(c.getPackageName()+".installer").appendPath(NAME).build(); }
 private File file(Uri requested) {
  Context c = getContext();
  if(c == null || !uri(c).equals(requested)) throw new SecurityException("Invalid installer URI");
  android.content.pm.ApplicationInfo info = c.getApplicationInfo();
  if(info.splitSourceDirs != null && info.splitSourceDirs.length > 0) throw new SecurityException("Split APK cannot be shared alone");
  return new File(info.sourceDir);
 }
 @Override public String getType(Uri u) { file(u); return MIME; }
 @Override public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException {
  if(!"r".equals(mode)) throw new SecurityException("Read only");
  return ParcelFileDescriptor.open(file(u), ParcelFileDescriptor.MODE_READ_ONLY);
 }
 @Override public Cursor query(Uri u, String[] projection, String selection, String[] args, String sort) {
  File f = file(u);
  String[] cols = projection == null ? new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE} : projection;
  MatrixCursor cursor = new MatrixCursor(cols);
  Object[] row = new Object[cols.length];
  for(int i=0; i<cols.length; i++) {
   if(OpenableColumns.DISPLAY_NAME.equals(cols[i])) row[i] = NAME;
   else if(OpenableColumns.SIZE.equals(cols[i])) row[i] = f.length();
  }
  cursor.addRow(row);
  return cursor;
 }
 @Override public Uri insert(Uri u, ContentValues v) { throw new UnsupportedOperationException(); }
 @Override public int update(Uri u, ContentValues v, String s, String[] a) { throw new UnsupportedOperationException(); }
 @Override public int delete(Uri u, String s, String[] a) { throw new UnsupportedOperationException(); }
}
