package com.minddrop.reminder;
import android.content.Context;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.content.res.AssetFileDescriptor;
import android.os.Handler;
import android.os.Looper;

/** Original, short completion/deletion cues; respect Android's ordinary sound policy. */
final class TaskFeedback {
 private static final Handler MAIN=new Handler(Looper.getMainLooper());
 static void play(Context context,String action){
  if(!java.util.Arrays.asList("done","deleted","rescheduled","restored").contains(action))return;
  Context app=context.getApplicationContext();
  MAIN.post(()->{
   MediaPlayer p=null;
   try(AssetFileDescriptor fd=app.getResources().openRawResourceFd("deleted".equals(action)?R.raw.task_delete_sound:R.raw.task_done_sound)){
    p=new MediaPlayer();final MediaPlayer audio=p;
    audio.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
    audio.setDataSource(fd.getFileDescriptor(),fd.getStartOffset(),fd.getLength());
    audio.setOnCompletionListener(MediaPlayer::release);audio.setOnErrorListener((m,w,e)->{m.release();return true;});
    audio.setOnPreparedListener(MediaPlayer::start);audio.prepareAsync();
   }catch(Exception e){if(p!=null)try{p.release();}catch(Exception ignored){}}
  });
 }
}
