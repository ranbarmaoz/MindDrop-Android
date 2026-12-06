package com.minddrop.reminder;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.os.Handler;
import android.os.Looper;

/** A device-local alarm sound preference. Previews never loop or schedule a task. */
final class AlarmTone {
 private static final String PREF="minddrop_alarm_tone", DEFAULT="classic";
 private static final Handler handler=new Handler(Looper.getMainLooper());
 private static MediaPlayer preview;
 private static final Runnable timeout=AlarmTone::stopPreview;
 private static SharedPreferences prefs(Context c){return c.getSharedPreferences(PREF,Context.MODE_PRIVATE);}
 static boolean valid(String id){return "classic".equals(id)||"bells".equals(id)||"pulse".equals(id)||"rise".equals(id);}
 static String selected(Context c){String id=prefs(c).getString("selected",DEFAULT);return valid(id)?id:DEFAULT;}
 static boolean select(Context c,String id){return valid(id)&&prefs(c).edit().putString("selected",id).commit();}
 static int resource(String id){
  if("bells".equals(id))return R.raw.alarm_bells;
  if("pulse".equals(id))return R.raw.alarm_pulse;
  if("rise".equals(id))return R.raw.alarm_rise;
  return R.raw.alarm_tone;
 }
 // Unprepared player, to preserve the service's existing completion/error handling.
 private static MediaPlayer open(Context c,int sound)throws Exception{
  MediaPlayer p=new MediaPlayer();
  try(AssetFileDescriptor fd=c.getResources().openRawResourceFd(sound)){
   if(fd==null)throw new IllegalStateException("Missing local sound");
   p.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
   p.setDataSource(fd.getFileDescriptor(),fd.getStartOffset(),fd.getLength());
   p.setLooping(false);
   return p;
  }catch(Exception e){p.release();throw e;}
 }
 static MediaPlayer alarmPlayer(Context c)throws Exception{
  int res=resource(selected(c));
  try{return open(c,res);}catch(Exception e){if(res==R.raw.alarm_tone)throw e;return open(c,R.raw.alarm_tone);}
 }
 // Preview methods run on the main looper (including callbacks from AlarmService).
 static boolean playPreview(Context c){
  stopPreview();
  if(AlarmMute.isMuted(c)||!TaskStore.ringing(c).isEmpty())return false;
  try{
   preview=open(c,resource(selected(c)));
   preview.setOnCompletionListener(p->{if(p==preview)stopPreview();});
   preview.setOnErrorListener((p,what,extra)->{if(p==preview)stopPreview();return true;});
   preview.prepare();preview.start();handler.postDelayed(timeout,3000);return true;
  }catch(Exception e){stopPreview();return false;}
 }
 static void stopPreview(){
  handler.removeCallbacks(timeout);
  MediaPlayer old=preview;preview=null;
  if(old!=null){try{old.stop();}catch(Exception ignored){}try{old.release();}catch(Exception ignored){}}
 }
}
