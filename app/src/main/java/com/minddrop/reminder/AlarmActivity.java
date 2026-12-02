package com.minddrop.reminder;
import android.app.*;
import android.content.*;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.*;
import android.view.*;
import android.widget.*;
import org.json.*;
import java.text.SimpleDateFormat;
import java.util.*;
public class AlarmActivity extends Activity {
 private String id;private final Handler h=new Handler(Looper.getMainLooper());
 @Override public void onCreate(Bundle b){super.onCreate(b);setShowWhenLocked(true);setTurnScreenOn(true);getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);getWindow().setStatusBarColor(Color.rgb(29,26,52));getWindow().setNavigationBarColor(Color.rgb(29,26,52));render();}
 @Override public void onNewIntent(Intent i){super.onNewIntent(i);setIntent(i);render();}
 @Override protected void onResume(){super.onResume();render();}
 private int dp(float n){return (int)(n*getResources().getDisplayMetrics().density);}
 private TextView text(String s,int size,int color,boolean bold){TextView v=new TextView(this);v.setText(s);v.setTextSize(size);v.setTextColor(color);v.setGravity(Gravity.CENTER);if(bold)v.setTypeface(Typeface.DEFAULT,Typeface.BOLD);return v;}
 private GradientDrawable bg(int color){GradientDrawable g=new GradientDrawable();g.setColor(color);g.setCornerRadius(dp(18));return g;}
 private void button(LinearLayout root,String s,int color,Runnable action){TextView b=text(s,19,Color.WHITE,true);b.setBackground(bg(color));b.setPadding(dp(16),dp(16),dp(16),dp(16));b.setMinHeight(dp(56));b.setClickable(true);b.setFocusable(true);b.setOnClickListener(v->action.run());LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);lp.setMargins(0,dp(10),0,0);root.addView(b,lp);}
 private void render(){List<JSONObject> q=TaskStore.ringing(this);if(q.isEmpty()){finish();return;}JSONObject t=q.get(0);id=t.optString("id");
  LinearLayout r=new LinearLayout(this);r.setOrientation(LinearLayout.VERTICAL);r.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);r.setGravity(Gravity.CENTER);r.setPadding(dp(24),dp(40),dp(24),dp(32));r.setBackgroundColor(Color.rgb(29,26,52));
  r.addView(text("MINDDROP",14,0xFFC6BFFF,true));TextView time=text(new SimpleDateFormat("HH:mm",Locale.US).format(new Date()),58,Color.WHITE,true);r.addView(time);
  r.addView(text(t.optString("title"),26,Color.WHITE,true));r.addView(text("הגיע הזמן",17,0xFFCCC6F0,false));if(q.size()>1)r.addView(text((q.size()-1)+" התראות נוספות מחכות",15,0xFFCCC6F0,false));
  button(r,"עצור צלצול",0xFF5846CE,()->act("stop",0));button(r,"השהייה",0xFF38334F,()->{String[] labels={"5 דקות","10 דקות","15 דקות","30 דקות","60 דקות"};int[] minutes={5,10,15,30,60};new AlertDialog.Builder(this).setTitle("לכמה זמן להשהות?").setItems(labels,(d,w)->act("snooze",minutes[w])).show();});
  button(r,"בוצע",0xFF266C59,()->act("done",0));button(r,"ביטול התזכורת",0xFF38334F,()->act("cancel",0));setContentView(r);
 }
 private void act(String action,int minutes){Intent i=new Intent(this,AlarmService.class).setAction(action).putExtra("id",id).putExtra("minutes",minutes);startService(i);h.postDelayed(this::render,250);}
}
