package com.minddrop.reminder;
import android.content.Context;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.content.res.AssetFileDescriptor;
import android.os.Handler;
import android.os.Looper;
import java.util.*;

/** Original, short completion/deletion cues. The emergency quiet switch also controls these. */
final class TaskFeedback {
 private static final Handler MAIN=new Handler(Looper.getMainLooper());
 private static final Set<MediaPlayer> ACTIVE=new HashSet<>();
 private static void release(MediaPlayer p){if(ACTIVE.remove(p))try{p.release();}catch(Exception ignored){}}
 static void stopAll(){for(MediaPlayer p:new ArrayList<>(ACTIVE))release(p);}
 static void play(Context context,String action){
  if(AlarmMute.isMuted(context)||!Arrays.asList("done","deleted","rescheduled","restored").contains(action))return;
  Context app=context.getApplicationContext();
  MAIN.post(()->{
   if(AlarmMute.isMuted(app))return;
   MediaPlayer p=null;
   try(AssetFileDescriptor fd=app.getResources().openRawResourceFd("deleted".equals(action)?R.raw.task_delete_sound:R.raw.task_done_sound)){
    p=new MediaPlayer();final MediaPlayer audio=p;ACTIVE.add(audio);
    audio.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
    audio.setDataSource(fd.getFileDescriptor(),fd.getStartOffset(),fd.getLength());
    audio.setOnCompletionListener(TaskFeedback::release);audio.setOnErrorListener((m,w,e)->{release(m);return true;});
    audio.setOnPreparedListener(m->{if(AlarmMute.isMuted(app)||!ACTIVE.contains(m))release(m);else try{m.start();}catch(Exception e){release(m);}});audio.prepareAsync();
   }catch(Exception e){if(p!=null)release(p);}
  });
 }
}
