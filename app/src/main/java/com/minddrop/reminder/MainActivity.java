package com.minddrop.reminder;
import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.speech.RecognizerIntent;
import android.webkit.*;
import android.view.*;
import android.graphics.Color;
import org.json.*;
import java.util.*;
public class MainActivity extends Activity{
 private WebView web;private static final int MIC=41,NOTIFY=42;
 @Override public void onCreate(Bundle b){super.onCreate(b);
  getWindow().setStatusBarColor(Color.rgb(247,247,252));getWindow().setNavigationBarColor(Color.rgb(247,247,252));
  web=new WebView(this);web.setBackgroundColor(Color.rgb(247,247,252));web.getSettings().setJavaScriptEnabled(true);web.getSettings().setDomStorageEnabled(true);web.getSettings().setAllowFileAccess(false);web.getSettings().setAllowContentAccess(false);web.getSettings().setBlockNetworkLoads(true);
  web.addJavascriptInterface(new Bridge(),"MindDropNative");web.setWebViewClient(new WebViewClient(){@Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}});
  if(Build.VERSION.SDK_INT>=35)web.setOnApplyWindowInsetsListener((v,insets)->{android.graphics.Insets edge=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.ime());v.setPadding(edge.left,edge.top,edge.right,edge.bottom);return insets;});
  setContentView(web);web.loadUrl("file:///android_asset/index.html");
 }
 @Override protected void onResume(){super.onResume();AlarmScheduler.reconcilePermissions(this);if(web!=null)web.post(()->web.evaluateJavascript("window.refreshFromNative && window.refreshFromNative()",null));}
 @Override public void onRequestPermissionsResult(int r,String[] p,int[] grants){super.onRequestPermissionsResult(r,p,grants);if(web!=null)web.evaluateJavascript("window.refreshFromNative && window.refreshFromNative()",null);}
 private void setup(){if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},NOTIFY);return;}
  if(!AlarmScheduler.notificationsAllowed(this)){startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName()));return;}
  if(!AlarmScheduler.exactAllowed(this)&&Build.VERSION.SDK_INT>=31){startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,Uri.parse("package:"+getPackageName())));return;}
  if(Build.VERSION.SDK_INT>=34&&!getSystemService(NotificationManager.class).canUseFullScreenIntent()){try{startActivity(new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,Uri.parse("package:"+getPackageName())));}catch(Exception ignored){}}
 }
 private void speech(){Intent i=new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM).putExtra(RecognizerIntent.EXTRA_LANGUAGE,"he-IL").putExtra(RecognizerIntent.EXTRA_PROMPT,"מה להזכיר לך?");try{startActivityForResult(i,MIC);}catch(Exception e){web.evaluateJavascript("window.speechError && window.speechError()",null);}}
 @Override protected void onActivityResult(int r,int result,Intent data){super.onActivityResult(r,result,data);if(r==MIC&&result==RESULT_OK&&data!=null){ArrayList<String> a=data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);if(a!=null&&!a.isEmpty())web.evaluateJavascript("window.acceptSpeech && window.acceptSpeech("+JSONObject.quote(a.get(0))+")",null);}}
 public final class Bridge {
  @JavascriptInterface public String tasks(){return TaskStore.all(MainActivity.this).toString();}
  @JavascriptInterface public String permissions(){JSONObject p=new JSONObject();TaskStore.change(p,"exact",AlarmScheduler.exactAllowed(MainActivity.this));TaskStore.change(p,"notifications",AlarmScheduler.notificationsAllowed(MainActivity.this));TaskStore.change(p,"fullScreen",Build.VERSION.SDK_INT<34||getSystemService(NotificationManager.class).canUseFullScreenIntent());return p.toString();}
  @JavascriptInterface public void requestSetup(){runOnUiThread(()->setup());}
  @JavascriptInterface public void dictate(){runOnUiThread(()->speech());}
  @JavascriptInterface public String save(String json){try{
   JSONObject input=new JSONObject(json);String title=input.optString("title").trim();if(title.isEmpty()||title.length()>1000)throw new IllegalArgumentException("כותרת לא תקינה");
   String id=input.optString("id","");JSONObject old=id.isEmpty()?null:TaskStore.get(MainActivity.this,id);if(old!=null&&"ringing".equals(old.optString("alarmState")))throw new IllegalArgumentException("עצור את הצלצול לפני עריכה");
   JSONObject t=new JSONObject();t.put("id",old==null?UUID.randomUUID().toString():id);t.put("title",title);
   String cat=input.optString("category","other");if(!Arrays.asList("work","home","study","recovery","personal","idea","other").contains(cat))cat="other";t.put("category",cat);
   String pri=input.optString("priority","important");if(!Arrays.asList("urgent","important","low").contains(pri))pri="important";t.put("priority",pri);
   long at=input.optLong("dueAt",0);t.put("dueAt",at>0?at:JSONObject.NULL);t.put("remind",input.optBoolean("remind")&&at>0);t.put("status","done".equals(input.optString("status"))?"done":"open");t.put("createdAt",old==null?System.currentTimeMillis():old.optLong("createdAt"));t.put("updatedAt",System.currentTimeMillis());
   // Explicit edits reschedule only if relevant, preserving a stopped alarm on a category/title-only change.
   boolean unchanged=old!=null&&old.optLong("dueAt")==t.optLong("dueAt")&&old.optBoolean("remind")==t.optBoolean("remind")&&old.optString("status").equals(t.optString("status"))&&!input.optBoolean("retry");
   if(unchanged){t.put("alarmState",old.optString("alarmState"));TaskStore.put(MainActivity.this,t);}else{t=AlarmScheduler.schedule(MainActivity.this,t);}
   return t.toString();
  }catch(Exception e){JSONObject err=new JSONObject();TaskStore.change(err,"error",e.getMessage()==null?"שמירה נכשלה":e.getMessage());return err.toString();}}
  @JavascriptInterface public String remove(String id){try{JSONObject old=TaskStore.get(MainActivity.this,id);if(old!=null&&"ringing".equals(old.optString("alarmState")))throw new IllegalArgumentException("עצור את הצלצול לפני מחיקה");AlarmScheduler.cancel(MainActivity.this,id);TaskStore.remove(MainActivity.this,id);return "{\"ok\":true}";}catch(Exception e){JSONObject err=new JSONObject();TaskStore.change(err,"error",e.getMessage());return err.toString();}}
 }
}
