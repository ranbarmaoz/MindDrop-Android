package com.minddrop.reminder;
import android.app.*;
import android.content.*;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.*;
import android.view.*;
import android.widget.*;
import android.text.InputType;
import org.json.*;
import java.text.SimpleDateFormat;
import java.util.*;

/** Fully native alarm screen, so controls remain available without network or WebView. */
public class AlarmActivity extends Activity {
 private static final int BG=0xFF151D30,PANEL=0xFF263148,INK=0xFFFFFFFF,MUTED=0xFFCCC6F0,ACCENT=0xFF6558DB,GREEN=0xFF246B55;
 private final Handler h=new Handler(Looper.getMainLooper());
 private static volatile boolean visible;static boolean isVisible(){return visible;}
 private final BroadcastReceiver changes=new BroadcastReceiver(){@Override public void onReceive(Context c,Intent i){if(!isFinishing())render();}};
 private String id;private boolean expanded,actionMenuRequested,actionsOpen;
 // The editor is part of the alarm Activity, not a second window or popup.
 private String delayMode="",delayId="",delayScope="",delayAmount="3",delayDate="",delayTime="";
 private long delayDue;
 private int delayUnit=1;
 private boolean delaySubmitting;
 private ScrollView delayView;
 private TextView delayStatus,delayPreview;
 private Button delaySubmit,delayMuteNow,delayQuiet;private TextView delayQuietHint;
 @Override public void onCreate(Bundle b){
  super.onCreate(b);
  setShowWhenLocked(true);
  setTurnScreenOn(true);
  Window window=getWindow();
  window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
  // AlarmTheme owns the system bar appearance. In particular, do not query
  // Window.getInsetsController() before the decor view exists: some OEM
  // PhoneWindow implementations throw instead of returning a null controller.
  if(Build.VERSION.SDK_INT>=30){
   window.setDecorFitsSystemWindows(false);
   window.setStatusBarColor(Color.TRANSPARENT);
   window.setNavigationBarColor(Color.TRANSPARENT);
   window.setNavigationBarContrastEnforced(false);
  }
  actionMenuRequested=getIntent().getBooleanExtra("showActions",false)||(b!=null&&b.getBoolean("actionsOpen",false));
  if(b!=null){
   delayMode=b.getString("delayMode","");delayId=b.getString("delayId","");delayScope=b.getString("delayScope","");
   delayDue=b.getLong("delayDue");delayAmount=b.getString("delayAmount","3");delayUnit=b.getInt("delayUnit",1);
   delayDate=b.getString("delayDate","");delayTime=b.getString("delayTime","");
  }
  render();
 }
 @Override protected void onSaveInstanceState(Bundle b){b.putBoolean("actionsOpen",actionsOpen);b.putString("delayMode",delayMode);b.putString("delayId",delayId);b.putString("delayScope",delayScope);b.putLong("delayDue",delayDue);b.putString("delayAmount",delayAmount);b.putInt("delayUnit",delayUnit);b.putString("delayDate",delayDate);b.putString("delayTime",delayTime);super.onSaveInstanceState(b);}
 @Override public void onNewIntent(Intent i){super.onNewIntent(i);setIntent(i);actionMenuRequested=i.getBooleanExtra("showActions",false);render();}
 @Override protected void onStart(){super.onStart();if(Build.VERSION.SDK_INT>=33)registerReceiver(changes,new IntentFilter(AlarmService.PRESENTATION_CHANGED),Context.RECEIVER_NOT_EXPORTED);else registerReceiver(changes,new IntentFilter(AlarmService.PRESENTATION_CHANGED));}
 @Override protected void onStop(){try{unregisterReceiver(changes);}catch(Exception ignored){}visible=false;super.onStop();}
 @Override protected void onResume(){super.onResume();render();}
 @Override protected void onPostResume(){super.onPostResume();try{openRequestedDelay(getIntent());}catch(RuntimeException e){recoverControl("delay_editor_failed",e);}}
 @Override protected void onPause(){visible=false;super.onPause();}

 private int dp(float n){return (int)(n*getResources().getDisplayMetrics().density);}
 private TextView text(String s,int size,int color,boolean bold){TextView v=new TextView(this);v.setText(s);v.setTextSize(size);v.setTextColor(color);v.setGravity(Gravity.CENTER);v.setTextDirection(View.TEXT_DIRECTION_FIRST_STRONG);if(bold)v.setTypeface(Typeface.DEFAULT,Typeface.BOLD);v.setLineSpacing(dp(3),1.05f);return v;}
 private GradientDrawable bg(int color,int radius){GradientDrawable g=new GradientDrawable();g.setColor(color);g.setCornerRadius(dp(radius));return g;}
 private void add(LinearLayout root,View v,int top){LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);lp.setMargins(0,dp(top),0,0);root.addView(v,lp);}
 private Button button(LinearLayout root,String s,int color,int textColor,int size,Runnable action){
  Button b=new Button(this);b.setText(s);b.setAllCaps(false);b.setTextSize(size);b.setTypeface(Typeface.DEFAULT,Typeface.BOLD);b.setTextColor(textColor);b.setBackground(bg(color,17));b.setPadding(dp(13),dp(12),dp(13),dp(12));b.setMinHeight(dp(52));b.setGravity(Gravity.CENTER);b.setOnClickListener(v->{try{action.run();}catch(RuntimeException e){recoverControl("alarm_control_failed",e);}});add(root,b,9);return b;
 }
 private void quietControls(LinearLayout root){boolean muted=AlarmMute.isMuted(this);button(root,muted?"החזר צלצולים לעתיד":"מצב שקט מתמשך",PANEL,INK,14,()->act(muted?"resume_sound":"quiet_mode",0,0));add(root,text(muted?"התראות ממשיכות להופיע בלי צליל.":"רק עכשיו: השתקת התזכורות הממתינות. מצב שקט: גם בעתיד, עד שתבטל.",12,MUTED,false),4);}
 private JSONObject current(){JSONObject t=id==null?null:TaskStore.get(this,id);return t!=null&&"ringing".equals(t.optString("alarmState"))?t:null;}
 private void render(){
  try{renderInternal();}catch(Exception e){
   clearDelay();
   visible=false;AlarmDiagnostics.log(this,"alarm_screen_failed",0,e.getClass().getSimpleName());
   try{startActivity(new Intent(this,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP));}catch(Exception ignored){}finish();
  }
 }
 private void renderInternal(){if(AlarmMute.isPaused(this)){visible=false;finish();return;}
  List<JSONObject> q=TaskStore.ringing(this);if(q.isEmpty()){visible=false;finish();return;}
  JSONObject t=q.get(0);String next=t.optString("id");if(!next.equals(id)){expanded=false;actionsOpen=false;}id=next;if(!delayMode.isEmpty()){if(delayTarget(delayId,delayScope,delayDue)){renderDelay(t);return;}clearDelay();}if(actionMenuRequested){actionsOpen=true;actionMenuRequested=false;}long due=t.optLong("dueAt",System.currentTimeMillis());Date date=new Date(due);
  LinearLayout r=new LinearLayout(this);r.setOrientation(LinearLayout.VERTICAL);r.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);r.setGravity(Gravity.CENTER);r.setPadding(dp(20),dp(24),dp(20),dp(22));r.setBackgroundColor(BG);
  boolean silent=AlarmAudioPolicy.SILENT.equals(TaskStore.audioState(t));
  boolean sos=t.optBoolean("sos");
  TextView label=text((sos?"SOS  •  ":"MINDDROP  •  ")+(silent?"הצליל כבוי, ממתין לפעולה":sos?"משימה בעדיפות מיוחדת":"הגיע הזמן"),13,sos?0xFFFF9AA9:0xFFBDB2FF,true);add(r,label,0);
  add(r,text(new SimpleDateFormat("HH:mm",Locale.US).format(date),55,INK,true),10);
  add(r,text(new SimpleDateFormat("EEEE, dd.MM.yyyy",new Locale("he","IL")).format(date),15,MUTED,false),0);
  TextView title=text(t.optString("title"),27,sos?0xFFFFD5DC:INK,true);add(r,title,14);
  if(q.size()>1){java.util.ArrayList<String> names=new java.util.ArrayList<>();for(int n=1;n<Math.min(q.size(),4);n++)names.add(q.get(n).optString("title"));add(r,text("נוספות: "+android.text.TextUtils.join(" · ",names),13,MUTED,false),7);}
  if(!silent)button(r,"השתק רק עכשיו",PANEL,INK,16,()->act("mute_all",0,0));quietControls(r);
  LinearLayout detail=new LinearLayout(this);detail.setOrientation(LinearLayout.VERTICAL);detail.setBackground(bg(PANEL,18));detail.setPadding(dp(12),dp(2),dp(12),dp(4));add(r,detail,18);
  String details=t.optString("details","").trim();
  TextView paragraph=text(details.isEmpty()?"לא נשמר פירוט למשימה הישנה הזאת. אפשר להוסיף אותו בעריכה.":details,16,INK,false);paragraph.setGravity(Gravity.START);paragraph.setPadding(dp(5),dp(3),dp(5),dp(12));paragraph.setTextIsSelectable(true);
  Button expand=button(detail,expanded?"פרטי המשימה  ▴":"פרטי המשימה  ▾",PANEL,MUTED,15,()->{expanded=!expanded;paragraph.setVisibility(expanded?View.VISIBLE:View.GONE);((Button)detail.getChildAt(0)).setText(expanded?"פרטי המשימה  ▴":"פרטי המשימה  ▾");});expand.setMinHeight(dp(44));add(detail,paragraph,0);paragraph.setVisibility(expanded?View.VISIBLE:View.GONE);
  if(actionsOpen){
   // Inline actions survive onResume and keep the reminder title, time and details visible.
   LinearLayout actions=new LinearLayout(this);actions.setOrientation(LinearLayout.VERTICAL);actions.setBackground(bg(PANEL,18));actions.setPadding(dp(13),dp(10),dp(13),dp(12));add(r,actions,18);
   add(actions,text("Action Item · מה לעשות עכשיו?",19,INK,true),3);
   add(actions,text("התזכורת עדיין פעילה עד שתבחר פעולה.",13,MUTED,false),4);
   button(actions,"שליחת הודעה בוואטסאפ",GREEN,INK,17,this::whatsapp);
   button(actions,"יצירת תזכורת חדשה",ACCENT,INK,17,this::followup);
   button(actions,"✓  סימון כבוצע",BG,INK,17,()->act("done",0,0));
   button(actions,"◷  דחיית התזכורת",BG,INK,17,this::showSnooze);
   button(actions,"חזרה למסך הצלצול",PANEL,MUTED,15,()->{actionsOpen=false;render();});
  }else{
   button(r,"✓   בוצע כבר!",GREEN,INK,19,()->act("done",0,0));
   button(r,"◷   דחה את התזכורת",PANEL,INK,18,this::showSnooze);
   button(r,"⚡   Action Item",ACCENT,INK,18,this::showActions);
   add(r,text(silent?"המשימה נשארה פתוחה עד שתבחר פעולה.":"הצלצול ייפסק בבחירת פעולה או בהפעלת מנגנון הבטיחות.",13,MUTED,false),11);
   button(r,"בטל את התזכורת",BG,0xFFFFADB7,14,()->new AlertDialog.Builder(this).setTitle("לבטל את התזכורת?").setMessage("המשימה תישאר ברשימה, ללא צלצול.").setNegativeButton("חזור",null).setPositiveButton("בטל תזכורת",(d,w)->act("cancel",0,0)).show());
  }
  ScrollView scroll=new ScrollView(this);scroll.setFillViewport(true);scroll.setBackgroundColor(BG);scroll.addView(r,new ScrollView.LayoutParams(-1,-2));if(Build.VERSION.SDK_INT>=30){scroll.setOnApplyWindowInsetsListener((v,insets)->{android.graphics.Insets safe=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());v.setPadding(safe.left,safe.top,safe.right,safe.bottom);return WindowInsets.CONSUMED;});}setContentView(scroll);scroll.requestApplyInsets();visible=true;AlarmDiagnostics.log(this,"alarm_screen_shown",due,"");

 }
 @Override public void onBackPressed(){if(!delayMode.isEmpty()){if("presets".equals(delayMode)){clearDelay();render();}else switchDelay("presets");}else if(actionsOpen){actionsOpen=false;render();}else super.onBackPressed();}
 private void openRequestedDelay(Intent i){
  if(i==null||!i.getBooleanExtra("customDelay",false))return;
  i.removeExtra("customDelay");
  JSONObject t=current();if(t!=null&&t.optString("id").equals(i.getStringExtra("id"))&&TaskStore.scope(this).equals(i.getStringExtra("scope"))&&t.optLong("dueAt")==i.getLongExtra("expectedDue",-1))beginDelay("relative");
 }
 private boolean delayTarget(String target,String who,long due){
  JSONObject t=current();return !isFinishing()&&!isDestroyed()&&t!=null&&target.equals(t.optString("id"))&&who.equals(TaskStore.scope(this))&&due==t.optLong("dueAt");
 }
 private void clearDelay(){delayMode="";delayView=null;delayStatus=null;delayPreview=null;delaySubmit=null;delayMuteNow=null;delayQuiet=null;delayQuietHint=null;delaySubmitting=false;}
 private void recoverControl(String event,Exception e){
  JSONObject t=current();AlarmDiagnostics.log(this,event,t==null?0:t.optLong("dueAt"),e.getClass().getSimpleName());
  clearDelay();
  Toast.makeText(this,"לא ניתן לפתוח את הפעולה. התזכורת נשארה פתוחה.",Toast.LENGTH_LONG).show();
  render();
 }
 private void beginDelay(String mode){
  JSONObject t=current();if(t==null||isFinishing()||isDestroyed())return;
  clearDelay();delayId=t.optString("id");delayScope=TaskStore.scope(this);delayDue=t.optLong("dueAt");delayAmount="3";delayUnit=1;
  Date future=new Date(System.currentTimeMillis()+3600000L);delayDate=new SimpleDateFormat("dd.MM.yyyy",Locale.US).format(future);delayTime=new SimpleDateFormat("HH:mm",Locale.US).format(future);
  switchDelay(mode);
 }
 private void showSnooze(){beginDelay("presets");}
 private void switchDelay(String mode){delayMode=mode;delayView=null;delaySubmit=null;delayPreview=null;delayStatus=null;delayMuteNow=null;delayQuiet=null;delayQuietHint=null;render();}
 private void refreshDelayStatus(JSONObject t){
  if(delayStatus!=null){String err=t.optString("actionError","");delayStatus.setText(!err.isEmpty()?err:AlarmAudioPolicy.SILENT.equals(TaskStore.audioState(t))?"הצליל כבוי. בחר מועד חדש.":"בחר מועד חדש. הצלצול יפסיק לאחר שהמועד נשמר.");}
  if(delaySubmit!=null)delaySubmit.setEnabled(!delaySubmitting);
  boolean muted=AlarmMute.isMuted(this);
  if(delayMuteNow!=null)delayMuteNow.setVisibility(AlarmAudioPolicy.SILENT.equals(TaskStore.audioState(t))?View.GONE:View.VISIBLE);
  if(delayQuiet!=null)delayQuiet.setText(muted?"החזר צלצולים לעתיד":"מצב שקט מתמשך");
  if(delayQuietHint!=null)delayQuietHint.setText(muted?"התראות ממשיכות להופיע בלי צליל.":"רק עכשיו: השתקת התזכורות הממתינות. מצב שקט: גם בעתיד, עד שתבטל.");
 }
 private long proposedDelay(){
  long now=System.currentTimeMillis();
  if("absolute".equals(delayMode))return AlarmDelay.absolute(now,delayDate,delayTime);
  return AlarmDelay.relative(now,Integer.parseInt(delayAmount.trim()),delayUnit);
 }
 private void refreshDelayPreview(){
  if(delayPreview==null)return;
  try{long at=proposedDelay();delayPreview.setText("המועד החדש: "+new SimpleDateFormat("dd.MM.yyyy · HH:mm",Locale.US).format(new Date(at)));if(delaySubmit!=null)delaySubmit.setEnabled(!delaySubmitting);}
  catch(Exception e){delayPreview.setText("absolute".equals(delayMode)?"הזן תאריך ושעה עתידיים ותקינים.":"הזן מספר מ-1 עד 9999.");if(delaySubmit!=null)delaySubmit.setEnabled(false);}
 }
 private EditText delayInput(LinearLayout root,String label,String initial,int type,java.util.function.Consumer<String> changed){
  add(root,text(label,14,MUTED,true),10);
  EditText field=new EditText(this);field.setSingleLine(true);field.setInputType(type);field.setText(initial);field.setTextColor(INK);field.setTextSize(20);field.setHintTextColor(MUTED);field.setSelectAllOnFocus(true);field.setContentDescription(label);field.setTextDirection(View.TEXT_DIRECTION_LTR);field.setGravity(Gravity.CENTER);field.setPadding(dp(12),dp(10),dp(12),dp(10));field.setBackground(bg(PANEL,12));add(root,field,5);
  field.addTextChangedListener(new android.text.TextWatcher(){public void beforeTextChanged(CharSequence x,int a,int c,int f){}public void onTextChanged(CharSequence x,int a,int b,int c){changed.accept(x.toString());refreshDelayPreview();}public void afterTextChanged(android.text.Editable x){}});
  return field;
 }
 private void submitDelay(int mins){
  if(delaySubmitting)return;
  if(!delayTarget(delayId,delayScope,delayDue)){clearDelay();render();return;}
  try{
   long at=mins>0?0:proposedDelay();
   delaySubmitting=true;if(delaySubmit!=null)delaySubmit.setEnabled(false);
   act(mins>0?"snooze":"reschedule",mins,at);
  }catch(Exception e){delaySubmitting=false;AlarmDiagnostics.log(this,"delay_submit_failed",delayDue,e.getClass().getSimpleName());refreshDelayPreview();Toast.makeText(this,"לא נשמר מועד חדש. התזכורת נשארה פתוחה.",Toast.LENGTH_LONG).show();}
 }
 private void renderDelay(JSONObject t){
  // Broadcasts and onResume may arrive several times while the keyboard is open.
  // Do not recreate the editor or reset the user's input while the same alarm is active.
  if(delayView!=null){refreshDelayStatus(t);refreshDelayPreview();visible=true;return;}
  LinearLayout root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);root.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);root.setPadding(dp(20),dp(18),dp(20),dp(24));root.setBackgroundColor(BG);root.setFocusableInTouchMode(true);
  add(root,text("מתי להזכיר שוב?",27,INK,true),0);
  add(root,text(t.optString("title"),18,t.optBoolean("sos")?0xFFFFD5DC:INK,true),8);
  delayStatus=text("",13,MUTED,false);add(root,delayStatus,7);refreshDelayStatus(t);
  delayMuteNow=button(root,"השתק רק עכשיו",PANEL,INK,14,()->act("mute_all",0,0));
  delayQuiet=button(root,"מצב שקט מתמשך",PANEL,INK,14,()->act(AlarmMute.isMuted(this)?"resume_sound":"quiet_mode",0,0));
  delayQuietHint=text("",12,MUTED,false);add(root,delayQuietHint,4);refreshDelayStatus(t);
  if("presets".equals(delayMode)){
   for(int mins:new int[]{5,10,15,30,60})button(root,mins==60?"שעה":mins+" דקות",ACCENT,INK,16,()->submitDelay(mins));
   button(root,"זמן מותאם",PANEL,INK,17,()->switchDelay("relative"));
   button(root,"בחירת תאריך ושעה",PANEL,INK,16,()->switchDelay("absolute"));
  }else if("absolute".equals(delayMode)){
   add(root,text("בחירת תאריך ושעה",18,INK,true),12);
   delayInput(root,"תאריך (יום.חודש.שנה)",delayDate,InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS,v->delayDate=v);
   delayInput(root,"שעה (24 שעות)",delayTime,InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS,v->delayTime=v);
   button(root,"במקום זאת: דחייה לפי משך זמן",PANEL,INK,14,()->switchDelay("relative"));
  }else{
   add(root,text("דחייה לפי משך זמן",18,INK,true),12);
   delayInput(root,"כמות",delayAmount,InputType.TYPE_CLASS_NUMBER,v->delayAmount=v);
   String[] units={"דקות","שעות","ימים","שבועות","חודשים","שנים"};LinearLayout row=null;
   java.util.ArrayList<Button> buttons=new java.util.ArrayList<>();
   for(int index=0;index<units.length;index++){
    if(index%3==0){row=new LinearLayout(this);row.setOrientation(LinearLayout.HORIZONTAL);row.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);add(root,row,8);}
    final int value=index;Button chip=new Button(this);chip.setText(units[index]);chip.setTextSize(14);chip.setAllCaps(false);chip.setTextColor(INK);chip.setMinHeight(dp(48));chip.setBackground(bg(index==delayUnit?ACCENT:PANEL,12));chip.setSelected(index==delayUnit);
    LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,-2,1);lp.setMargins(dp(3),0,dp(3),0);row.addView(chip,lp);buttons.add(chip);
    chip.setOnClickListener(v->{delayUnit=value;for(int n=0;n<buttons.size();n++){buttons.get(n).setSelected(n==value);buttons.get(n).setBackground(bg(n==value?ACCENT:PANEL,12));}refreshDelayPreview();});
   }
   button(root,"במקום זאת: בחירת תאריך ושעה",PANEL,INK,14,()->switchDelay("absolute"));
  }
  if(!"presets".equals(delayMode)){delayPreview=text("",15,0xFFBDB2FF,true);add(root,delayPreview,14);delaySubmit=button(root,"קבע מועד חדש",GREEN,INK,18,()->submitDelay(0));refreshDelayPreview();}
  button(root,"חזרה",PANEL,MUTED,16,()->{if("presets".equals(delayMode)){clearDelay();render();}else switchDelay("presets");});
  ScrollView scroll=new ScrollView(this);scroll.setFillViewport(true);scroll.setBackgroundColor(BG);scroll.addView(root,new ScrollView.LayoutParams(-1,-2));if(Build.VERSION.SDK_INT>=30)scroll.setOnApplyWindowInsetsListener((v,insets)->{android.graphics.Insets safe=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());v.setPadding(safe.left,safe.top,safe.right,safe.bottom);return WindowInsets.CONSUMED;});
  delayView=scroll;setContentView(scroll);root.requestFocus();scroll.requestApplyInsets();visible=true;AlarmDiagnostics.log(this,"delay_editor_opened",delayDue,delayMode);
 }
 private void showActions(){if(current()==null)return;actionsOpen=true;render();}
 private void afterUnlock(Runnable action){
  KeyguardManager keyguard=getSystemService(KeyguardManager.class);
  if(keyguard!=null&&keyguard.isKeyguardLocked()){
   keyguard.requestDismissKeyguard(this,new KeyguardManager.KeyguardDismissCallback(){
    @Override public void onDismissSucceeded(){if(!isFinishing()&&current()!=null)action.run();}
    @Override public void onDismissCancelled(){Toast.makeText(AlarmActivity.this,"צריך לפתוח את המכשיר כדי להמשיך. התזכורת עדיין פעילה.",Toast.LENGTH_LONG).show();}
    @Override public void onDismissError(){Toast.makeText(AlarmActivity.this,"פתח את המכשיר כדי להמשיך. התזכורת עדיין פעילה.",Toast.LENGTH_LONG).show();}
   });
  }else action.run();
 }
 private void openWhatsApp(String message){
  if(current()==null){render();return;}
  Intent share=new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,message);
  boolean opened=false;for(String pkg:new String[]{"com.whatsapp","com.whatsapp.w4b"}){try{startActivity(new Intent(share).setPackage(pkg));opened=true;break;}catch(ActivityNotFoundException|SecurityException ignored){}}
  if(!opened){Toast.makeText(this,"וואטסאפ לא זמין במכשיר. הצלצול נשאר פעיל.",Toast.LENGTH_LONG).show();return;}
  actAndLeave("snooze");
 }
 private void whatsapp(){JSONObject t=current();if(t==null)return;final String target=id,scope=TaskStore.scope(this);
  LinearLayout box=new LinearLayout(this);box.setOrientation(LinearLayout.VERTICAL);box.setPadding(dp(20),dp(8),dp(20),dp(6));box.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
  TextView note=text("ערוך את הטקסט. בוואטסאפ תבחר נמען ותלחץ על שליחה בעצמך. התזכורת תחזור בעוד 5 דקות אם לא תסמן שבוצעה.",14,0xFF5B6477,false);add(box,note,0);
  EditText input=new EditText(this);input.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_FLAG_MULTI_LINE|InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);input.setTextDirection(View.TEXT_DIRECTION_FIRST_STRONG);input.setMinLines(3);input.setMaxLines(8);String details=t.optString("details","").trim();input.setText(details.isEmpty()?t.optString("title"):details);add(box,input,10);
  AlertDialog dialog=new AlertDialog.Builder(this).setTitle("הודעה לוואטסאפ").setView(box).setNegativeButton("ביטול",null).setPositiveButton("פתח WhatsApp",null).create();
  dialog.setOnShowListener(d->dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v->{String message=input.getText().toString().trim();if(message.isEmpty()){input.setError("כתוב הודעה לפני המעבר");return;}if(current()==null){dialog.dismiss();render();return;}
   dialog.dismiss();afterUnlock(()->{if(target.equals(id)&&scope.equals(TaskStore.scope(this)))openWhatsApp(message);});
  }));dialog.show();
 }
 private void followup(){JSONObject t=current();if(t==null)return;
  final String target=id,scope=TaskStore.scope(this);
  afterUnlock(()->{
   if(current()==null||!target.equals(id)||!scope.equals(TaskStore.scope(this)))return;
   Intent next=new Intent(this,MainActivity.class).putExtra("followupTask",target).putExtra("followupScope",scope).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
   try{startActivity(next);actAndLeave("snooze");}catch(Exception e){Toast.makeText(this,"לא ניתן לפתוח את הצ'אט",Toast.LENGTH_LONG).show();}
  });
 }
 private void actAndLeave(String action){if(current()==null){finish();return;}startService(new Intent(this,AlarmService.class).setAction(action).putExtra("id",id).putExtra("scope",TaskStore.scope(this)).putExtra("expectedDue",current().optLong("dueAt")).putExtra("minutes",5));finish();}
 private void act(String action,int minutes,long at){if(current()==null){render();return;}String target=id;Intent i=new Intent(this,AlarmService.class).setAction(action).putExtra("id",target).putExtra("scope",TaskStore.scope(this)).putExtra("expectedDue",current().optLong("dueAt")).putExtra("minutes",minutes).putExtra("at",at);try{startService(i);}catch(RuntimeException e){delaySubmitting=false;AlarmDiagnostics.log(this,"alarm_control_failed",i.getLongExtra("expectedDue",0),e.getClass().getSimpleName());Toast.makeText(this,"לא ניתן היה לבצע את הפעולה. נסה שוב.",Toast.LENGTH_LONG).show();render();return;}h.postDelayed(()->{
  delaySubmitting=false;
  if("snooze".equals(action)||"reschedule".equals(action)){JSONObject t=TaskStore.get(this,target);if(t!=null&&!"scheduled".equals(t.optString("alarmState")))Toast.makeText(this,"המועד נשמר אך הצלצול לא תוזמן. בדוק הרשאות.",Toast.LENGTH_LONG).show();}
  if("done".equals(action)){JSONObject t=TaskStore.get(this,target);if(t!=null&&"done".equals(t.optString("status"))){Toast.makeText(this,"✓ המשימה סומנה כבוצעה",Toast.LENGTH_SHORT).show();}}
  render();},250);}
}

