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
 @Override public void onCreate(Bundle b){super.onCreate(b);setShowWhenLocked(true);setTurnScreenOn(true);getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);getWindow().setStatusBarColor(BG);getWindow().setNavigationBarColor(BG);if(Build.VERSION.SDK_INT>=30){getWindow().setDecorFitsSystemWindows(false);getWindow().setStatusBarColor(Color.TRANSPARENT);getWindow().setNavigationBarColor(Color.TRANSPARENT);getWindow().setNavigationBarContrastEnforced(false);WindowInsetsController c=getWindow().getInsetsController();if(c!=null)c.setSystemBarsAppearance(0,WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS|WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS);}actionMenuRequested=getIntent().getBooleanExtra("showActions",false)||(b!=null&&b.getBoolean("actionsOpen",false));render();}
 @Override protected void onSaveInstanceState(Bundle b){b.putBoolean("actionsOpen",actionsOpen);super.onSaveInstanceState(b);}
 @Override public void onNewIntent(Intent i){super.onNewIntent(i);setIntent(i);actionMenuRequested=i.getBooleanExtra("showActions",false);render();}
 @Override protected void onStart(){super.onStart();if(Build.VERSION.SDK_INT>=33)registerReceiver(changes,new IntentFilter(AlarmService.PRESENTATION_CHANGED),Context.RECEIVER_NOT_EXPORTED);else registerReceiver(changes,new IntentFilter(AlarmService.PRESENTATION_CHANGED));}
 @Override protected void onStop(){try{unregisterReceiver(changes);}catch(Exception ignored){}visible=false;super.onStop();}
 @Override protected void onResume(){super.onResume();render();}
 @Override protected void onPause(){visible=false;super.onPause();}

 private int dp(float n){return (int)(n*getResources().getDisplayMetrics().density);}
 private TextView text(String s,int size,int color,boolean bold){TextView v=new TextView(this);v.setText(s);v.setTextSize(size);v.setTextColor(color);v.setGravity(Gravity.CENTER);v.setTextDirection(View.TEXT_DIRECTION_FIRST_STRONG);if(bold)v.setTypeface(Typeface.DEFAULT,Typeface.BOLD);v.setLineSpacing(dp(3),1.05f);return v;}
 private GradientDrawable bg(int color,int radius){GradientDrawable g=new GradientDrawable();g.setColor(color);g.setCornerRadius(dp(radius));return g;}
 private void add(LinearLayout root,View v,int top){LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);lp.setMargins(0,dp(top),0,0);root.addView(v,lp);}
 private Button button(LinearLayout root,String s,int color,int textColor,int size,Runnable action){
  Button b=new Button(this);b.setText(s);b.setAllCaps(false);b.setTextSize(size);b.setTypeface(Typeface.DEFAULT,Typeface.BOLD);b.setTextColor(textColor);b.setBackground(bg(color,17));b.setPadding(dp(13),dp(12),dp(13),dp(12));b.setMinHeight(dp(52));b.setGravity(Gravity.CENTER);b.setOnClickListener(v->action.run());add(root,b,9);return b;
 }
 private JSONObject current(){JSONObject t=id==null?null:TaskStore.get(this,id);return t!=null&&"ringing".equals(t.optString("alarmState"))?t:null;}
 private void render(){
  try{renderInternal();}catch(Exception e){
   visible=false;AlarmDiagnostics.log(this,"alarm_screen_failed",0,e.getClass().getSimpleName());
   try{startActivity(new Intent(this,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP));}catch(Exception ignored){}finish();
  }
 }
 private void renderInternal(){
  if(AlarmMute.isMuted(this)){visible=false;finish();return;}
  List<JSONObject> q=TaskStore.ringing(this);if(q.isEmpty()){visible=false;finish();return;}
  JSONObject t=q.get(0);String next=t.optString("id");if(!next.equals(id)){expanded=false;actionsOpen=false;}id=next;if(actionMenuRequested){actionsOpen=true;actionMenuRequested=false;}long due=t.optLong("dueAt",System.currentTimeMillis());Date date=new Date(due);
  LinearLayout r=new LinearLayout(this);r.setOrientation(LinearLayout.VERTICAL);r.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);r.setGravity(Gravity.CENTER);r.setPadding(dp(20),dp(24),dp(20),dp(22));r.setBackgroundColor(BG);
  boolean silent=AlarmAudioPolicy.SILENT.equals(TaskStore.audioState(t));
  TextView label=text(silent?"MINDDROP  •  הצליל כבוי, ממתין לפעולה":"MINDDROP  •  הגיע הזמן",13,0xFFBDB2FF,true);add(r,label,0);
  add(r,text(new SimpleDateFormat("HH:mm",Locale.US).format(date),55,INK,true),10);
  add(r,text(new SimpleDateFormat("EEEE, dd.MM.yyyy",new Locale("he","IL")).format(date),15,MUTED,false),0);
  TextView title=text(t.optString("title"),27,INK,true);add(r,title,14);
  if(q.size()>1){java.util.ArrayList<String> names=new java.util.ArrayList<>();for(int n=1;n<Math.min(q.size(),4);n++)names.add(q.get(n).optString("title"));add(r,text("נוספות: "+android.text.TextUtils.join(" · ",names),13,MUTED,false),7);}
  if(!silent)button(r,"השתק את כל הצלצולים",PANEL,INK,16,()->act("mute_all",0,0));button(r,"מצב שקט - כבה גם התראות עתידיות",PANEL,INK,14,()->act("quiet_mode",0,0));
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
 @Override public void onBackPressed(){if(actionsOpen){actionsOpen=false;render();}else super.onBackPressed();}
 private void showSnooze(){
  if(current()==null)return;
  String[] labels={"5 דקות","10 דקות","15 דקות","30 דקות","שעה","בחר תאריך ושעה אחרים"};
  int[] minutes={5,10,15,30,60};
  new AlertDialog.Builder(this).setTitle("מתי להזכיר שוב?").setItems(labels,(d,w)->{if(w<minutes.length)act("snooze",minutes[w],0);else chooseDate();}).setNegativeButton("חזור",null).show();
 }
 private void chooseDate(){Calendar now=Calendar.getInstance();
  DatePickerDialog date=new DatePickerDialog(this,(d,y,m,day)->{
   Calendar at=Calendar.getInstance();at.set(y,m,day);new TimePickerDialog(this,(tp,hour,minute)->{at.set(Calendar.HOUR_OF_DAY,hour);at.set(Calendar.MINUTE,minute);at.set(Calendar.SECOND,0);at.set(Calendar.MILLISECOND,0);if(at.getTimeInMillis()<=System.currentTimeMillis()){Toast.makeText(this,"בחר מועד עתידי",Toast.LENGTH_LONG).show();chooseDate();}else act("reschedule",0,at.getTimeInMillis());},now.get(Calendar.HOUR_OF_DAY),now.get(Calendar.MINUTE),true).show();
  },now.get(Calendar.YEAR),now.get(Calendar.MONTH),now.get(Calendar.DAY_OF_MONTH));date.getDatePicker().setMinDate(System.currentTimeMillis()-1000);date.show();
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
 private void act(String action,int minutes,long at){if(current()==null){render();return;}String target=id;Intent i=new Intent(this,AlarmService.class).setAction(action).putExtra("id",target).putExtra("scope",TaskStore.scope(this)).putExtra("expectedDue",current().optLong("dueAt")).putExtra("minutes",minutes).putExtra("at",at);startService(i);h.postDelayed(()->{
  if("snooze".equals(action)||"reschedule".equals(action)){JSONObject t=TaskStore.get(this,target);if(t!=null&&!"scheduled".equals(t.optString("alarmState")))Toast.makeText(this,"המועד נשמר אך הצלצול לא תוזמן. בדוק הרשאות.",Toast.LENGTH_LONG).show();}
  if("done".equals(action)){JSONObject t=TaskStore.get(this,target);if(t!=null&&"done".equals(t.optString("status"))){Toast.makeText(this,"✓ המשימה סומנה כבוצעה",Toast.LENGTH_SHORT).show();}}
  render();},250);}
}
