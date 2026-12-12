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
import android.widget.FrameLayout;
import android.graphics.Color;
import org.json.*;
import java.util.*;
public class MainActivity extends Activity{
 // The last explicit task change is reversible while this activity is alive.
 private JSONObject undoBefore,undoAfter;private String undoScope;private long undoUntil;
 private void rememberUndo(JSONObject before,JSONObject after){undoBefore=before;undoAfter=after;undoScope=TaskStore.scope(this);undoUntil=SystemClock.elapsedRealtime()+300000L;}
 private String errorJson(String message){JSONObject e=new JSONObject();TaskStore.change(e,"error",message);return e.toString();}
 private AlarmOverlay localAlarmCard;private boolean foreground;
 static boolean alarmCardVisible(){return AlarmOverlay.isLocalAttached();}
 private void showAlarmCard(){if(foreground&&localAlarmCard!=null)localAlarmCard.showCurrent();}
 private final BroadcastReceiver presentationReceiver=new BroadcastReceiver(){@Override public void onReceive(Context c,Intent i){showAlarmCard();if(webReady&&web!=null)web.evaluateJavascript("window.alarmPresentationChanged && window.alarmPresentationChanged()",null);}};
 private boolean webReady;private LocalAi localAi;private WebView web;private FrameLayout root;private CloudClient cloud;private final Handler timer=new Handler(Looper.getMainLooper());private final Runnable periodic=new Runnable(){public void run(){if(cloud!=null)cloud.sync();timer.postDelayed(this,30000);}};private static final int MIC=41,NOTIFY=42;
 @Override public void onCreate(Bundle b){super.onCreate(b);
  getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
  localAi=new LocalAi(this);AlarmService.ensureChannel(this);
  if(Build.VERSION.SDK_INT>=33)registerReceiver(presentationReceiver,new IntentFilter(AlarmService.PRESENTATION_CHANGED),Context.RECEIVER_NOT_EXPORTED);else registerReceiver(presentationReceiver,new IntentFilter(AlarmService.PRESENTATION_CHANGED));
  root=new FrameLayout(this);localAlarmCard=new AlarmOverlay(this,root);root.setBackgroundColor(Color.rgb(246,247,251));
  web=new WebView(this);web.setBackgroundColor(Color.rgb(246,247,251));web.getSettings().setJavaScriptEnabled(true);web.getSettings().setDomStorageEnabled(true);web.getSettings().setAllowFileAccess(false);web.getSettings().setAllowContentAccess(false);web.getSettings().setBlockNetworkLoads(true);
  web.addJavascriptInterface(new Bridge(),"MindDropNative");web.setWebViewClient(new WebViewClient(){@Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}@Override public void onPageFinished(WebView v,String u){webReady=true;web.evaluateJavascript("window.alarmPresentationChanged && window.alarmPresentationChanged()",null);deliverFollowup();}});
  // The root owns system/IME insets, rather than merely padding the WebView's HTML canvas.
  // Its measured child size shrinks with the keyboard, allowing the chat and navigation to stay visible.
  if(Build.VERSION.SDK_INT>=30){
   getWindow().setDecorFitsSystemWindows(false);
   getWindow().setStatusBarColor(Color.TRANSPARENT);getWindow().setNavigationBarColor(Color.TRANSPARENT);
   getWindow().setNavigationBarContrastEnforced(false);
   root.setOnApplyWindowInsetsListener((v,insets)->{
    android.graphics.Insets edge=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
    v.setPadding(edge.left,edge.top,edge.right,edge.bottom);
    return WindowInsets.CONSUMED;
   });
  }else{
   getWindow().setStatusBarColor(Color.rgb(246,247,251));getWindow().setNavigationBarColor(Color.rgb(246,247,251));
  }
  root.addView(web,new FrameLayout.LayoutParams(-1,-1));setContentView(root);root.requestApplyInsets();setTheme(false);
  cloud=new CloudClient(this,()->{showAlarmCard();if(web!=null)web.evaluateJavascript("window.cloudChanged && window.cloudChanged()",null);});
  web.loadUrl("file:///android_asset/index.html");
  maybeShareInstaller(getIntent());
 }
 @Override protected void onNewIntent(Intent i){super.onNewIntent(i);setIntent(i);deliverFollowup();maybeShareInstaller(i);}
 private void maybeShareInstaller(Intent i){
  if(i!=null&&InstallerShare.ACTION.equals(i.getAction())){i.setAction(Intent.ACTION_MAIN);root.post(()->{if(!isFinishing()&&!isDestroyed())InstallerShare.share(this);});}
 }
 private void deliverFollowup(){
  if(!webReady||web==null)return;Intent i=getIntent();String taskId=i.getStringExtra("followupTask");if(taskId==null)return;String who=i.getStringExtra("followupScope");i.removeExtra("followupTask");i.removeExtra("followupScope");if(!TaskStore.scope(this).equals(who))return;JSONObject task=TaskStore.get(this,taskId);if(task!=null)web.evaluateJavascript("window.startFollowup && window.startFollowup("+JSONObject.quote(task.optString("title"))+")",null);
 }
 private void setTheme(boolean dark){
  int color=dark?0xFF101522:0xFFF6F7FB;
  if(root!=null)root.setBackgroundColor(color);
  if(web!=null)web.setBackgroundColor(color);
  if(Build.VERSION.SDK_INT>=30){
   WindowInsetsController c=getWindow().getInsetsController();if(c!=null){int flags=WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS|WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;c.setSystemBarsAppearance(dark?0:flags,flags);}
  }else{
   getWindow().setStatusBarColor(color);getWindow().setNavigationBarColor(color);
   getWindow().getDecorView().setSystemUiVisibility(dark?0:View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
  }
 }
 @Override protected void onResume(){super.onResume();foreground=true;showAlarmCard();QuietReminder.reconcile(this);AlarmScheduler.reconcilePermissions(this);AlarmService.resumePresentation(this);if(web!=null)web.post(()->web.evaluateJavascript("window.refreshFromNative && window.refreshFromNative()",null));if(cloud!=null){cloud.sync();cloud.checkUpdate(false);}timer.removeCallbacks(periodic);timer.postDelayed(periodic,30000);}
 @Override protected void onPause(){foreground=false;AlarmTone.stopPreview();if(localAlarmCard!=null)localAlarmCard.clear();timer.removeCallbacks(periodic);super.onPause();}
 @Override protected void onDestroy(){AlarmTone.stopPreview();if(localAlarmCard!=null)localAlarmCard.destroy();try{unregisterReceiver(presentationReceiver);}catch(Exception ignored){}if(localAi!=null)localAi.shutdown();super.onDestroy();}
 @Override public void onRequestPermissionsResult(int r,String[] p,int[] grants){super.onRequestPermissionsResult(r,p,grants);QuietReminder.reconcile(this);AlarmScheduler.reconcilePermissions(this);if(web!=null)web.evaluateJavascript("window.refreshFromNative && window.refreshFromNative()",null);}
 private void setup(){if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){if(!shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS)&&getPreferences(MODE_PRIVATE).getBoolean("notificationsAsked",false)){startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName()));return;}getPreferences(MODE_PRIVATE).edit().putBoolean("notificationsAsked",true).apply();requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},NOTIFY);return;}
  if(!AlarmScheduler.notificationsAllowed(this)){startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName()));return;}
  if(!AlarmScheduler.exactAllowed(this)&&Build.VERSION.SDK_INT>=31){startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,Uri.parse("package:"+getPackageName())));return;}
  if(Build.VERSION.SDK_INT>=34&&!getSystemService(NotificationManager.class).canUseFullScreenIntent()){try{startActivity(new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,Uri.parse("package:"+getPackageName())));return;}catch(Exception ignored){}}
  if(!Settings.canDrawOverlays(this))requestOverlay();
 }
 private void requestOverlay(){try{startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,Uri.parse("package:"+getPackageName())));}catch(Exception e){startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:"+getPackageName())));}}
 private void speech(){Intent i=new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM).putExtra(RecognizerIntent.EXTRA_LANGUAGE,"he-IL").putExtra(RecognizerIntent.EXTRA_PROMPT,"מה להזכיר לך?");try{startActivityForResult(i,MIC);}catch(Exception e){web.evaluateJavascript("window.speechError && window.speechError()",null);}}
 @Override protected void onActivityResult(int r,int result,Intent data){super.onActivityResult(r,result,data);if(r==MIC&&result==RESULT_OK&&data!=null){ArrayList<String> a=data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);if(a!=null&&!a.isEmpty())web.evaluateJavascript("window.acceptSpeech && window.acceptSpeech("+JSONObject.quote(a.get(0))+")",null);}}
 public final class Bridge {
  @JavascriptInterface public String alarmTone(){return AlarmTone.selected(MainActivity.this);}
  @JavascriptInterface public boolean setAlarmTone(String id){
   boolean saved=AlarmTone.select(MainActivity.this,id);
   if(saved)runOnUiThread(AlarmTone::stopPreview);
   return saved;
  }
  @JavascriptInterface public void previewAlarmTone(){runOnUiThread(()->{
   boolean ok=foreground&&!isFinishing()&&AlarmTone.playPreview(MainActivity.this);
   if(web!=null)web.evaluateJavascript("window.alarmTonePreviewResult && window.alarmTonePreviewResult("+ok+")",null);
  });}
  @JavascriptInterface public void stopAlarmTonePreview(){runOnUiThread(AlarmTone::stopPreview);}
  @JavascriptInterface public void shareMindDrop(){runOnUiThread(()->InstallerShare.shareLink(MainActivity.this));}
  @JavascriptInterface public void shareInstallerApk(){runOnUiThread(()->InstallerShare.share(MainActivity.this));}
  @JavascriptInterface public boolean quietReminderAvailable(){return QuietReminder.notificationsAllowed(MainActivity.this);}
  @JavascriptInterface public void copyChatMessage(String text){if(text==null||text.length()>20000)return;runOnUiThread(()->{android.content.ClipboardManager cb=(android.content.ClipboardManager)getSystemService(CLIPBOARD_SERVICE);if(cb!=null)cb.setPrimaryClip(android.content.ClipData.newPlainText("mindDrop",text));});}
  @JavascriptInterface public String notificationMode(){return AlarmMute.mode(MainActivity.this);}
  @JavascriptInterface public void setNotificationMode(String mode){runOnUiThread(()->{boolean ok=false;try{ok=AlarmMute.setMode(MainActivity.this,mode);}catch(Exception ignored){}showAlarmCard();if(web!=null)web.evaluateJavascript("window.globalMuteChanged && window.globalMuteChanged("+ok+")",null);});}
  @JavascriptInterface public boolean globalMute(){return AlarmMute.isMuted(MainActivity.this);}
  @JavascriptInterface public void setGlobalMute(boolean muted){runOnUiThread(()->{
   boolean ok=false;try{ok=AlarmMute.set(MainActivity.this,muted);}catch(Exception ignored){}
   showAlarmCard();if(web!=null)web.evaluateJavascript("window.globalMuteChanged && window.globalMuteChanged("+ok+")",null);
  });}
  @JavascriptInterface public void playFeedback(String action){
   if(AlarmMute.isMuted(MainActivity.this)||!Arrays.asList("done","deleted","rescheduled","restored").contains(action))return;
   TaskFeedback.play(MainActivity.this,action);
   runOnUiThread(()->{if(web!=null&&!AlarmMute.isMuted(MainActivity.this))web.performHapticFeedback(Build.VERSION.SDK_INT>=30?("deleted".equals(action)?HapticFeedbackConstants.REJECT:HapticFeedbackConstants.CONFIRM):HapticFeedbackConstants.KEYBOARD_TAP);});
  }
  @JavascriptInterface public String undoLastChange(String id,String who){synchronized(TaskStore.class){try{
   if(!TaskStore.scope(MainActivity.this).equals(who)||!who.equals(undoScope)||undoBefore==null||!id.equals(undoBefore.optString("id"))||SystemClock.elapsedRealtime()>undoUntil)
    return errorJson("חלף הזמן לביטול הפעולה או שהחשבון השתנה.");
   JSONObject actual=TaskStore.get(MainActivity.this,id);
   if(undoAfter==null?actual!=null:actual==null||!TaskStore.payload(actual).toString().equals(TaskStore.payload(undoAfter).toString())||"ringing".equals(actual.optString("alarmState")))
    return errorJson("המשימה השתנתה מאז הפעולה. לא ניתן לבטל אותה בבטחה.");
   JSONObject restored=new JSONObject(undoBefore.toString());TaskStore.change(restored,"updatedAt",System.currentTimeMillis());
   String beforeState=restored.optString("alarmState");
   if("open".equals(restored.optString("status"))&&restored.optBoolean("remind")&&Arrays.asList("scheduled","permission","failed","missed","ringing","muted").contains(beforeState))
    AlarmScheduler.schedule(MainActivity.this,restored);
   else{AlarmScheduler.cancel(MainActivity.this,id);TaskStore.put(MainActivity.this,restored);}
   undoBefore=null;undoAfter=null;undoScope=null;
   if(cloud!=null)timer.post(()->cloud.sync());
   return restored.toString();
  }catch(Exception e){return errorJson(e.getMessage()==null?"לא ניתן לבטל את הפעולה":e.getMessage());}}}
  @JavascriptInterface public String aiState(){return localAi.state();}
  @JavascriptInterface public String aiDownload(){return localAi.download();}
  @JavascriptInterface public String aiCancelDownload(){return localAi.cancelDownload();}
  @JavascriptInterface public void aiAsk(String requestId,String prompt,String scope){
   if(!TaskStore.scope(MainActivity.this).equals(scope)||requestId.length()>80)return;
   localAi.ask(prompt,result->runOnUiThread(()->{
    if(!isDestroyed()&&web!=null&&TaskStore.scope(MainActivity.this).equals(scope))
      web.evaluateJavascript("window.localAiResult && window.localAiResult("+JSONObject.quote(requestId)+","+JSONObject.quote(result)+")",null);
   }));
  }
  @JavascriptInterface public String tasks(){return TaskStore.all(MainActivity.this).toString();}
  private String categoryError(Exception e){return TaskStore.change(new JSONObject(),"error",e.getMessage()==null?"הפעולה נכשלה":e.getMessage()).toString();}
  @JavascriptInterface public String categories(){try{return TaskStore.categories(MainActivity.this).toString();}catch(Exception e){return categoryError(e);}}
  @JavascriptInterface public String createCategory(String name,String emoji,String who){try{return TaskStore.createCategory(MainActivity.this,who,name,emoji).toString();}catch(Exception e){return categoryError(e);}}
  @JavascriptInterface public String moveTaskCategory(String id,String category,String who){try{JSONObject result=TaskStore.moveTaskCategory(MainActivity.this,who,id,category);if(cloud!=null)timer.post(()->cloud.sync());return result.toString();}catch(Exception e){return categoryError(e);}}
  private String bulkUndoToken,bulkUndoScope;
  private JSONArray bulkUndoPlan;
  private long bulkUndoUntil;
  @JavascriptInterface public String moveTaskCategories(String raw,String destination,String who){
   synchronized(TaskStore.class){try{
    if(raw==null||raw.length()>2000000)throw new IllegalArgumentException("רשימה גדולה מדי");
    JSONArray inverse=TaskStore.moveTaskCategories(MainActivity.this,who,new JSONArray(raw),destination);
    bulkUndoToken=UUID.randomUUID().toString();bulkUndoScope=who;bulkUndoPlan=inverse;bulkUndoUntil=SystemClock.elapsedRealtime()+300000L;
    if(cloud!=null)timer.post(()->cloud.sync());
    return new JSONObject().put("moved",inverse.length()).put("token",bulkUndoToken).toString();
   }catch(Exception e){return categoryError(e);}}
  }
  @JavascriptInterface public String undoTaskCategories(String token,String who){
   synchronized(TaskStore.class){try{
    if(bulkUndoPlan==null||!Objects.equals(bulkUndoToken,token)||!Objects.equals(bulkUndoScope,who)||!TaskStore.scope(MainActivity.this).equals(who)||SystemClock.elapsedRealtime()>bulkUndoUntil)
     throw new IllegalArgumentException("חלון הביטול הסתיים, או שהחשבון השתנה");
    JSONArray inverse=TaskStore.undoTaskCategories(MainActivity.this,who,bulkUndoPlan);
    bulkUndoPlan=null;bulkUndoToken=null;
    if(cloud!=null)timer.post(()->cloud.sync());
    return new JSONObject().put("restored",inverse.length()).toString();
   }catch(Exception e){return categoryError(e);}}
  }
  @JavascriptInterface public String deleteCategory(String id,String who,int count){try{JSONObject result=TaskStore.deleteCategory(MainActivity.this,who,id,count);if(cloud!=null)timer.post(()->cloud.sync());return result.toString();}catch(Exception e){return categoryError(e);}}

  @JavascriptInterface public String accountState(){return cloud.state().toString();}
  @JavascriptInterface public void accountLogin(String email,String password,boolean signup){cloud.login(email,password,signup);}
  @JavascriptInterface public void resendConfirmation(String email){cloud.resendConfirmation(email);}
  @JavascriptInterface public void accountLogout(){cloud.logout();}
  @JavascriptInterface public void importGuest(){cloud.importGuest();}
  @JavascriptInterface public void syncTasks(){cloud.sync();}
  @JavascriptInterface public void checkUpdates(){cloud.checkUpdate(true);}
  @JavascriptInterface public void downloadUpdate(){cloud.downloadUpdate();}
  @JavascriptInterface public String permissions(){JSONObject p=new JSONObject();TaskStore.change(p,"muted",AlarmMute.isMuted(MainActivity.this));TaskStore.change(p,"exact",AlarmScheduler.exactAllowed(MainActivity.this));TaskStore.change(p,"notifications",AlarmScheduler.notificationsAllowed(MainActivity.this));TaskStore.change(p,"fullScreen",Build.VERSION.SDK_INT<34||getSystemService(NotificationManager.class).canUseFullScreenIntent());TaskStore.change(p,"alarmVolume",AlarmDiagnostics.alarmVolume(MainActivity.this));TaskStore.change(p,"unrestricted",AlarmDiagnostics.unrestricted(MainActivity.this));TaskStore.change(p,"xiaomi",AlarmDiagnostics.xiaomi());TaskStore.change(p,"overlay",Settings.canDrawOverlays(MainActivity.this));return p.toString();}
  private JSONArray alarmNames(List<JSONObject> q,List<JSONObject> kept){JSONArray names=new JSONArray();for(JSONObject x:q)names.put(x.optString("title"));for(JSONObject x:kept)names.put(x.optString("title")+" ✓");return names;}
 @JavascriptInterface public String alarmPresentation(){synchronized(TaskStore.class){
   List<JSONObject> q=AlarmMute.isPaused(MainActivity.this)?Collections.emptyList():TaskStore.ringing(MainActivity.this),kept=AlarmMute.isPaused(MainActivity.this)?Collections.emptyList():OverlayStore.all(MainActivity.this);
   JSONObject p=new JSONObject();TaskStore.change(p,"ringing",q.size());TaskStore.change(p,"retained",kept.size());TaskStore.change(p,"attached",AlarmOverlay.isAttached());TaskStore.change(p,"localAttached",AlarmOverlay.isLocalAttached());TaskStore.change(p,"queueTitles",alarmNames(q,kept));TaskStore.change(p,"card",!q.isEmpty()?q.get(0):!kept.isEmpty()?kept.get(0):null);return p.toString();
  }}
  @JavascriptInterface public void alarmCardAction(String id,String action,int mins,long due,String state,String who){runOnUiThread(()->{
   if(!TaskStore.scope(MainActivity.this).equals(who)||!Arrays.asList("done","snooze","cancel","dismiss_visual","dismiss_all_visuals","mute_all","quiet_mode","resume_sound").contains(action))return;
   try{startService(new Intent(MainActivity.this,AlarmService.class).setAction(action).putExtra("id",id).putExtra("scope",who).putExtra("expectedDue",due).putExtra("visualState",state).putExtra("minutes",mins));}catch(Exception ignored){}
  });}
  @JavascriptInterface public void openAlarmReschedule(String id,long due,String who){runOnUiThread(()->{
   if(!TaskStore.scope(MainActivity.this).equals(who))return;
   JSONObject t=TaskStore.get(MainActivity.this,id);if(t==null||!"ringing".equals(t.optString("alarmState"))||t.optLong("dueAt")!=due)return;
   try{startActivity(new Intent(MainActivity.this,AlarmActivity.class).putExtra("id",id).putExtra("scope",who).putExtra("expectedDue",due).putExtra("customDelay",true));}catch(Exception e){AlarmDiagnostics.log(MainActivity.this,"alarm_screen_failed",due,e.getClass().getSimpleName());}
  });}
  @JavascriptInterface public String alarmDiagnostics(){return AlarmDiagnostics.events(MainActivity.this);}
  @JavascriptInterface public void openDeviceSettings(){runOnUiThread(()->{try{startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:"+getPackageName())));}catch(Exception ignored){}});}
  @JavascriptInterface public void openRinging(){runOnUiThread(()->{if(!AlarmMute.isPaused(MainActivity.this)&&!TaskStore.ringing(MainActivity.this).isEmpty()){showAlarmCard();try{startActivity(new Intent(MainActivity.this,AlarmActivity.class));}catch(Exception e){AlarmDiagnostics.log(MainActivity.this,"alarm_screen_failed",0,e.getClass().getSimpleName());showAlarmCard();}}});}
  @JavascriptInterface public void setTheme(boolean dark){runOnUiThread(()->MainActivity.this.setTheme(dark));}
  @JavascriptInterface public void requestOverlayPermission(){runOnUiThread(()->requestOverlay());}
  @JavascriptInterface public void requestSetup(){runOnUiThread(()->setup());}
  @JavascriptInterface public void dictate(){runOnUiThread(()->speech());}
  @JavascriptInterface public String save(String json){synchronized(TaskStore.class){try{
   JSONObject input=new JSONObject(json);if(!TaskStore.scope(MainActivity.this).equals(input.optString("scope",TaskStore.scope(MainActivity.this))))throw new IllegalArgumentException("החשבון השתנה, נסה שוב");String title=input.optString("title").trim();if(title.isEmpty()||title.length()>1000)throw new IllegalArgumentException("כותרת לא תקינה");
   String id=input.optString("id","");JSONObject old=id.isEmpty()?null:TaskStore.get(MainActivity.this,id);if(old!=null&&"ringing".equals(old.optString("alarmState")))throw new IllegalArgumentException("עצור את הצלצול לפני עריכה");
   String details=input.has("details")?input.optString("details","").trim():old==null?"":old.optString("details","");
   if(details.length()>2000)throw new IllegalArgumentException("הפירוט ארוך מ-2,000 תווים");
   if(old==null&&details.isEmpty())throw new IllegalArgumentException("צריך לכתוב גם את פירוט המשימה");
   JSONObject t=new JSONObject();t.put("id",old==null?UUID.randomUUID().toString():id);t.put("title",title);if(!details.isEmpty())t.put("details",details);
   String cat=input.optString("category","other");if(!TaskStore.activeCategory(MainActivity.this,cat))cat="other";t.put("category",cat);
   String pri=input.optString("priority","important");if(!Arrays.asList("urgent","important","low").contains(pri))pri="important";t.put("priority",pri);t.put("sos",input.optBoolean("sos",old!=null&&old.optBoolean("sos")));
   long at=input.optLong("dueAt",0);t.put("dueAt",at>0?at:JSONObject.NULL);t.put("remind",input.optBoolean("remind")&&at>0);t.put("status","done".equals(input.optString("status"))?"done":"open");t.put("createdAt",old==null?System.currentTimeMillis():old.optLong("createdAt"));t.put("updatedAt",System.currentTimeMillis());
   if(old!=null&&old.optJSONObject("repeat")!=null&&"done".equals(old.optString("status"))&&"open".equals(t.optString("status")))throw new IllegalArgumentException("מופע חוזר שבוצע נשמר בהיסטוריה");
   boolean recurringCompletion=old!=null&&"open".equals(old.optString("status"))&&"done".equals(t.optString("status"))&&old.optJSONObject("repeat")!=null;
   JSONObject rule=recurringCompletion?old.optJSONObject("repeat"):RecurringTask.rule(input,old,t);if(rule!=null)t.put("repeat",rule);
   if(recurringCompletion)RecurringTask.advance(MainActivity.this,old);
   // Explicit edits reschedule only if relevant, preserving a stopped alarm on a category/title-only change.
   boolean unchanged=old!=null&&old.optLong("dueAt")==t.optLong("dueAt")&&old.optBoolean("remind")==t.optBoolean("remind")&&old.optString("status").equals(t.optString("status"))&&!input.optBoolean("retry");
   if(unchanged){TaskStore.copyAlarmRuntime(old,t);TaskStore.put(MainActivity.this,t);}else{t=AlarmScheduler.schedule(MainActivity.this,t);}
   if(old!=null&&input.optBoolean("undoable")&&!recurringCompletion)rememberUndo(old,t);
   if(cloud!=null)timer.post(()->cloud.sync());
   return t.toString();
  }catch(Exception e){JSONObject err=new JSONObject();TaskStore.change(err,"error",e.getMessage()==null?"שמירה נכשלה":e.getMessage());return err.toString();}}}
  @JavascriptInterface public void removeAsync(String id,String scope){removeRecurringAsync(id,scope,"series");}
  @JavascriptInterface public void removeRecurringAsync(String id,String scope,String mode){
   runOnUiThread(()->{
    synchronized(TaskStore.class){
    JSONObject result=new JSONObject();
    try{
     if(!TaskStore.scope(MainActivity.this).equals(scope))throw new IllegalArgumentException("החשבון השתנה, נסה שוב");
     JSONObject old=TaskStore.get(MainActivity.this,id);
     boolean ringing=old!=null&&"ringing".equals(old.optString("alarmState"));
     if(old==null)throw new IllegalArgumentException("המשימה כבר אינה ברשימה");
     if(old.optJSONObject("repeat")!=null&&"open".equals(old.optString("status"))&&"occurrence".equals(mode))RecurringTask.advance(MainActivity.this,old);
     TaskStore.remove(MainActivity.this,id);
     AlarmScheduler.cancel(MainActivity.this,id);
     if(old.optJSONObject("repeat")==null)rememberUndo(old,null);
     if(ringing){
      AlarmService.refreshPresentation(MainActivity.this);
     }
     TaskStore.change(result,"ok",true);if(cloud!=null)cloud.sync();
    }catch(Exception e){TaskStore.change(result,"error",e.getMessage()==null?"המחיקה נכשלה":e.getMessage());}
    if(web!=null)web.evaluateJavascript("window.deleteResult && window.deleteResult("+JSONObject.quote(id)+","+result+")",null);
    }
   });
  }
 }
}
