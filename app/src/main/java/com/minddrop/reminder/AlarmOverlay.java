package com.minddrop.reminder;

import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import org.json.JSONObject;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Only visible while an explicitly requested alarm is ringing. No timeout or full-screen touch capture. */
final class AlarmOverlay {
 private static final int BG=0xFF1E1933, PANEL=0xFF322949, INK=Color.WHITE, MUTED=0xFFCEC6E9, ACCENT=0xFF6A55D5, GREEN=0xFF246B55, RED=0xFFA04155;
 private final Context app;
 private final Context windowContext;
 private final WindowManager wm;
 private final Handler handler=new Handler(Looper.getMainLooper());
 private static volatile boolean attached,localAttached;
 static boolean isLocalAttached(){return localAttached;}
 private final FrameLayout host;
 static boolean isAttached(){return attached;}
 private LinearLayout card;
 private WindowManager.LayoutParams params;
 private JSONObject task;
 private String scope, taskKey="", mode="main", lastIssue="";
 private int waiting=0, retained=0, offset=0;
 private boolean expanded=false;
 private final Runnable tick=new Runnable(){@Override public void run(){refresh();if(task!=null)handler.postDelayed(this,1500);}};
 AlarmOverlay(Context service){
  app=service;host=null;
  Context wc=service;
  if(Build.VERSION.SDK_INT>=30){try{wc=service.createWindowContext(WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,null);}catch(Exception ignored){}}
  windowContext=wc;wm=(WindowManager)wc.getSystemService(Context.WINDOW_SERVICE);
 }
 AlarmOverlay(Context activity,FrameLayout root){app=activity;windowContext=activity;host=root;wm=null;}
 void showCurrent(){if(AlarmMute.isPaused(app)){clear();return;}
  java.util.List<JSONObject> q=TaskStore.ringing(app),kept=OverlayStore.all(app);
  if(!q.isEmpty())update(q.get(0),q.size(),kept.size());else if(!kept.isEmpty())update(kept.get(0),0,kept.size());else clear();
 }
 void update(JSONObject t,int count,int retainedCount){if(AlarmMute.isPaused(app)){clear();return;}
  String nextScope=TaskStore.scope(app);
  String next=t.optString("id")+"|"+t.optLong("dueAt")+"|"+nextScope+"|"+t.optString("visualState","ringing")+"|"+TaskStore.audioState(t)+"|"+AlarmMute.isMuted(app);
  boolean changed=!next.equals(taskKey), countChanged=waiting!=count||retained!=retainedCount;
  if(changed){detach();mode="main";expanded=false;offset=0;lastIssue="";taskKey=next;}
  task=t;scope=nextScope;waiting=count;retained=retainedCount;
  if(card!=null&&countChanged)populate();
  handler.removeCallbacks(tick);refresh();handler.postDelayed(tick,1500);
 }
 void clear(){task=null;scope=null;taskKey="";handler.removeCallbacks(tick);detach();}
 void destroy(){clear();}
 private void detach(){
  if(card!=null){try{if(host==null)wm.removeViewImmediate(card);else host.removeView(card);}catch(Exception ignored){}card=null;}
  if(host==null&&attached){attached=false;AlarmService.changed(app);}else if(host!=null&&localAttached){localAttached=false;AlarmService.changed(app);}
 }
 private boolean live(){
  if(task==null||scope==null||!scope.equals(TaskStore.scope(app)))return false;
  if(AlarmPolicy.retainedVisual(task.optString("visualState")))return OverlayStore.contains(app,scope,task.optString("id"),task.optLong("dueAt"),task.optString("visualState"));
  JSONObject actual=TaskStore.get(app,task.optString("id"));
  return actual!=null&&"open".equals(actual.optString("status"))&&actual.optBoolean("remind")&&"ringing".equals(actual.optString("alarmState"))&&actual.optLong("dueAt")==task.optLong("dueAt");
 }
 private void issue(String error){
  if(task!=null&&!error.equals(lastIssue)){lastIssue=error;AlarmDiagnostics.log(app,"overlay_unavailable",task.optLong("dueAt"),error);}
 }
 private void refresh(){
  if(task==null){detach();return;}
  if(!live()){detach();return;}
  if(host==null&&AlarmActivity.isVisible()&&!AlarmPolicy.retainedVisual(task.optString("visualState"))){detach();return;}
  KeyguardManager kg=app.getSystemService(KeyguardManager.class);
  PowerManager pm=app.getSystemService(PowerManager.class);
  boolean permission=host!=null||Settings.canDrawOverlays(app),locked=kg!=null&&kg.isKeyguardLocked(),interactive=pm==null||pm.isInteractive();
  if(!AlarmPolicy.showOverlay(task.optString("visualState","ringing"),true,permission,locked,interactive)){
   if(!permission)issue("overlay_permission");detach();return;
  }
  if(card!=null)return;
  try{
   if(host==null&&wm==null){issue("window_manager");return;}
   card=new LinearLayout(windowContext);card.setOrientation(LinearLayout.VERTICAL);card.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);card.setPadding(dp(14),dp(12),dp(14),dp(14));card.setBackground(outline(BG,22,0xFFAA99EF));card.setElevation(dp(16));
   populate();
   int width=Math.max(dp(220),Math.min(dp(360),windowContext.getResources().getDisplayMetrics().widthPixels-dp(24)));
   if(host!=null){
    FrameLayout.LayoutParams lp=new FrameLayout.LayoutParams(width,-2,Gravity.TOP|Gravity.CENTER_HORIZONTAL);lp.topMargin=dp(116)+offset;
    host.addView(card,lp);card.bringToFront();localAttached=true;AlarmService.changed(app);lastIssue="";AlarmDiagnostics.log(app,"in_app_card_shown",task.optLong("dueAt"),"");return;
   }
   params=new WindowManager.LayoutParams(width,WindowManager.LayoutParams.WRAP_CONTENT,WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE|WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,PixelFormat.TRANSLUCENT);
   params.gravity=Gravity.TOP|Gravity.CENTER_HORIZONTAL;params.y=dp(116)+offset;params.setTitle("MindDrop alarm");
   wm.addView(card,params);attached=true;AlarmService.changed(app);lastIssue="";AlarmDiagnostics.log(app,"overlay_shown",task.optLong("dueAt"),"");
  }catch(Exception e){detach();issue(e.getClass().getSimpleName());}
 }
 private int dp(float x){return Math.round(x*windowContext.getResources().getDisplayMetrics().density);}
 private GradientDrawable bg(int color,int radius){GradientDrawable g=new GradientDrawable();g.setColor(color);g.setCornerRadius(dp(radius));return g;}
 private GradientDrawable outline(int color,int radius,int stroke){GradientDrawable g=bg(color,radius);g.setStroke(dp(1),stroke);return g;}
 private TextView text(String s,int size,int color,boolean bold){TextView v=new TextView(windowContext);v.setText(s);v.setTextSize(size);v.setTextColor(color);v.setGravity(Gravity.RIGHT|Gravity.CENTER_VERTICAL);v.setTextDirection(View.TEXT_DIRECTION_FIRST_STRONG);if(bold)v.setTypeface(Typeface.DEFAULT,Typeface.BOLD);return v;}
 private void add(LinearLayout layout,View v,int margin){LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(-1,-2);p.topMargin=dp(margin);layout.addView(v,p);}
 private Button button(String title,int color,Runnable fn){
  Button b=new Button(windowContext);b.setAllCaps(false);b.setText(title);b.setTextSize(12);b.setTextColor(INK);b.setTypeface(Typeface.DEFAULT,Typeface.BOLD);b.setBackground(bg(color,12));b.setPadding(dp(4),dp(6),dp(4),dp(6));b.setMinimumHeight(dp(44));b.setMinHeight(dp(44));b.setOnClickListener(v->fn.run());return b;
 }
 private LinearLayout row(){LinearLayout r=new LinearLayout(windowContext);r.setOrientation(LinearLayout.HORIZONTAL);r.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);r.setGravity(Gravity.CENTER);return r;}
 private void item(LinearLayout row,Button b){LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(0,-2,1);p.setMargins(dp(3),0,dp(3),0);row.addView(b,p);}
 private void populate(){
  if(card==null||task==null)return;
  card.removeAllViews();
  String visualState=task.optString("visualState","ringing");boolean handled=AlarmPolicy.retainedVisual(visualState);boolean silent=!handled&&AlarmAudioPolicy.SILENT.equals(TaskStore.audioState(task));
  boolean sos=task.optBoolean("sos");card.setBackground(outline(BG,22,sos?0xFFFF8299:0xFFAA99EF));
  TextView head=text((sos?"SOS  ·  ":"●  MINDDROP  ·  ")+(handled?"התראה נשמרה במסך":silent?"תזכורת ממתינה · הצליל כבוי":"תזכורת פעילה"),12,sos?0xFFFF9AA9:handled?0xFF9DE8C4:0xFFC7BAFF,true);add(card,head,0);
  // Moving the small card is optional; the rest of the screen remains interactive.
  head.setContentDescription("MindDrop, תזכורת פעילה. אפשר לגרור למעלה ולמטה");
  head.setOnTouchListener(new View.OnTouchListener(){float start;int initial;boolean dragging;
   @Override public boolean onTouch(View v,android.view.MotionEvent e){
    switch(e.getActionMasked()){
     case android.view.MotionEvent.ACTION_DOWN:start=e.getRawY();initial=offset;dragging=false;return true;
     case android.view.MotionEvent.ACTION_MOVE:if(Math.abs(e.getRawY()-start)>dp(5))dragging=true;if(dragging&&params!=null&&card!=null&&host==null){int max=Math.max(0,windowContext.getResources().getDisplayMetrics().heightPixels-card.getHeight()-dp(135));offset=Math.max(-dp(55),Math.min(max,initial+Math.round(e.getRawY()-start)));params.y=dp(116)+offset;try{wm.updateViewLayout(card,params);}catch(Exception ignored){}}return true;
     case android.view.MotionEvent.ACTION_UP:if(!dragging)v.performClick();return true;
     case android.view.MotionEvent.ACTION_CANCEL:return true;
    }return false;
   }
  });
  String when=new SimpleDateFormat("HH:mm",Locale.US).format(new Date(task.optLong("dueAt")));
  TextView title=text(task.optString("title"),19,INK,true);title.setMaxLines(2);title.setEllipsize(TextUtils.TruncateAt.END);add(card,title,7);
  String summary=handled?("done".equals(visualState)?"✓ סומנה כבוצעה":"◷ נדחתה עד "+new SimpleDateFormat("dd.MM.yyyy · HH:mm",Locale.US).format(new Date(task.optLong("nextAt")))):(waiting>1?(waiting-1)+" תזכורות נוספות ממתינות":"ממתינה להחלטה שלך");
  add(card,text(when+" · "+summary,12,MUTED,false),5);
  if(!handled){LinearLayout quiet=row();if(!silent)item(quiet,button("השתק רק עכשיו",PANEL,()->act("mute_all",0)));boolean muted=AlarmMute.isMuted(app);item(quiet,button(muted?"החזר צלצולים לעתיד":"מצב שקט מתמשך",PANEL,()->act(muted?"resume_sound":"quiet_mode",0)));add(card,quiet,7);add(card,text(muted?"ההתראות ימשיכו להופיע בשקט.":"רק עכשיו: צלילים ממתינים בלבד. מצב שקט: גם התראות עתידיות יופיעו בלי צליל.",11,MUTED,false),4);}
  java.util.ArrayList<String> otherNames=new java.util.ArrayList<>();
  for(JSONObject x:TaskStore.ringing(app))if(!x.optString("id").equals(task.optString("id")))otherNames.add(x.optString("title"));
  for(JSONObject x:OverlayStore.all(app))if(!x.optString("id").equals(task.optString("id")))otherNames.add(x.optString("title")+" ✓");
  if(!otherNames.isEmpty()){String more=android.text.TextUtils.join(" · ",otherNames.subList(0,Math.min(3,otherNames.size())));TextView moreView=text("נוספות: "+more+(otherNames.size()>3?" ועוד "+(otherNames.size()-3):""),11,MUTED,false);moreView.setMaxLines(2);moreView.setEllipsize(TextUtils.TruncateAt.END);add(card,moreView,4);}
  if(silent)add(card,text("הצליל הופסק. המשימה עדיין פתוחה ומחכה להחלטה שלך.",12,MUTED,false),3);
  String error=task.optString("actionError","");if(!error.isEmpty())add(card,text(error,12,0xFFFFADB7,true),3);
  String details=task.optString("details","").trim();
  if(!details.isEmpty()){
   TextView expand=text(expanded?"▴  הסתר פירוט":"▾  הצג פירוט",12,0xFFC7BAFF,true);expand.setPadding(dp(4),dp(6),dp(4),dp(6));expand.setOnClickListener(v->{expanded=!expanded;populate();});add(card,expand,2);
   if(expanded){TextView d=text(details,13,INK,false);d.setMaxLines(4);d.setEllipsize(TextUtils.TruncateAt.END);add(card,d,2);}
  }
  LinearLayout actions=row();
  if(handled){
   item(actions,button("הסר מהמסך",PANEL,()->act("dismiss_visual",0)));
  }else if("delete".equals(mode)){
   add(card,text("להסיר את הצלצול? המשימה תישאר ברשימה.",13,MUTED,false),7);
   item(actions,button("מחק התראה",RED,()->act("cancel",0)));
   item(actions,button("חזרה",PANEL,()->{mode="main";populate();}));
  }else if("snooze".equals(mode)){
   add(card,text("מתי להזכיר שוב?",13,MUTED,true),7);
   item(actions,button("5 דקות",ACCENT,()->act("snooze",5)));
   item(actions,button("10 דקות",ACCENT,()->act("snooze",10)));
   item(actions,button("30 דקות",ACCENT,()->act("snooze",30)));
   item(actions,button("שעה",ACCENT,()->act("snooze",60)));
   LinearLayout custom=row();item(custom,button("זמן מותאם",ACCENT,()->openAlarm(true)));item(custom,button("חזרה",PANEL,()->{mode="main";populate();}));add(card,actions,7);actions=custom;
  }else{
   item(actions,button("✓ בוצע",GREEN,()->act("done",0)));
   item(actions,button("דחייה",ACCENT,()->{mode="snooze";populate();}));
   item(actions,button("מחק התראה",RED,()->{mode="delete";populate();}));
  }
  add(card,actions,10);
  if(!handled){TextView full=text("לפרטים נוספים ו-Action Item  ↗",12,MUTED,false);full.setPadding(dp(3),dp(7),dp(3),0);full.setOnClickListener(v->openAlarm());add(card,full,6);}
  else add(card,text("הכרטיס יישאר כאן עד שתסיר אותו ידנית.",11,MUTED,false),6);
 }
 private void act(String action,int mins){
  if(!live()){detach();return;}
  Intent i=new Intent(app,AlarmService.class).setAction(action).putExtra("id",task.optString("id")).putExtra("scope",scope).putExtra("expectedDue",task.optLong("dueAt")).putExtra("visualState",task.optString("visualState","ringing")).putExtra("minutes",mins);
  try{app.startService(i);}catch(Exception e){issue("action_"+e.getClass().getSimpleName());}
 }
 private void openAlarm(){openAlarm(false);}
 private void openAlarm(boolean customDelay){
  if(!live()){detach();return;}
  try{app.startActivity(new Intent(app,AlarmActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_SINGLE_TOP).putExtra("id",task.optString("id")).putExtra("scope",scope).putExtra("expectedDue",task.optLong("dueAt")).putExtra("customDelay",customDelay));}catch(Exception e){issue("open_"+e.getClass().getSimpleName());android.widget.Toast.makeText(app,"לא ניתן לפתוח פרטים כרגע. כל הפעולות זמינות כאן.",android.widget.Toast.LENGTH_SHORT).show();}
 }
}

