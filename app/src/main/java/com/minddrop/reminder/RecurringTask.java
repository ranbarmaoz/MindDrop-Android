package com.minddrop.reminder;
import android.content.Context;
import org.json.JSONObject;
import java.time.*;
import java.util.*;
import java.nio.charset.StandardCharsets;
final class RecurringTask {
 static JSONObject rule(JSONObject input,JSONObject old,JSONObject task){
  JSONObject prior=old==null?null:old.optJSONObject("repeat");
  if(!input.has("repeat"))return prior;
  if(prior!=null&&input.has("repeatSeries")&&!input.optBoolean("repeatSeries"))return prior;
  if(input.isNull("repeat"))return null;
  JSONObject supplied=input.optJSONObject("repeat");if(supplied==null)return null;
  if(prior!=null&&(!input.has("repeatSeries")||!input.optBoolean("repeatSeries")))return prior;
  String unit=supplied.optString("unit");int every=supplied.optInt("every");long due=task.optLong("dueAt"),until=supplied.optLong("until");
  if(!Arrays.asList("day","week","month","year").contains(unit)||every<1||every>365||due<=0||!task.optBoolean("remind")||until>0&&until<due)throw new IllegalArgumentException("חזרתיות לא תקינה");
  JSONObject r=new JSONObject();
  TaskStore.change(r,"unit",unit);TaskStore.change(r,"every",every);TaskStore.change(r,"until",until);
  TaskStore.change(r,"series",prior==null?task.optString("id"):prior.optString("series",task.optString("id")));
  boolean same=prior!=null&&unit.equals(prior.optString("unit"))&&every==prior.optInt("every")&&due==old.optLong("dueAt");
  TaskStore.change(r,"anchor",same?prior.optLong("anchor"):due);TaskStore.change(r,"index",same?prior.optInt("index"):0);TaskStore.change(r,"zone",same?prior.optString("zone"):ZoneId.systemDefault().getId());
  JSONObject template=new JSONObject();for(String k:new String[]{"title","details","category","priority","sos"})TaskStore.change(template,k,task.opt(k));TaskStore.change(r,"template",template);return r;
 }
 static long occurrence(long anchor,String zone,String unit,int every,int index){
  if(index<0||every<1||every>365)throw new IllegalArgumentException("Invalid recurrence");
  ZonedDateTime at=Instant.ofEpochMilli(anchor).atZone(ZoneId.of(zone));long n=(long)every*index;
  switch(unit){case "day":at=at.plusDays(n);break;case "week":at=at.plusWeeks(n);break;case "month":at=at.plusMonths(n);break;case "year":at=at.plusYears(n);break;default:throw new IllegalArgumentException("Invalid unit");}
  return at.toInstant().toEpochMilli();
 }
 static void advance(Context c,JSONObject done){synchronized(TaskStore.class){
  JSONObject r=done.optJSONObject("repeat");if(r==null)return;
  String series=r.optString("series"),unit=r.optString("unit"),zone=r.optString("zone");long anchor=r.optLong("anchor"),until=r.optLong("until"),now=System.currentTimeMillis();int every=r.optInt("every"),index=r.optInt("index");
  if(series.isEmpty()||anchor<=0||index<0||index>100000)return;
  long at;int next=index;
  try{do{if(++next>100000)return;at=occurrence(anchor,zone,unit,every,next);}while(at<=now||at<=done.optLong("dueAt"));}catch(RuntimeException e){return;}
  if(until>0&&at>until)return;
  String id=UUID.nameUUIDFromBytes((series+"|"+anchor+"|"+next).getBytes(StandardCharsets.UTF_8)).toString();if(TaskStore.get(c,id)!=null)return;
  JSONObject t=new JSONObject(),template=r.optJSONObject("template");for(String k:new String[]{"title","details","category","priority","sos"}){Object v=template!=null?template.opt(k):done.opt(k);if(v!=null&&v!=JSONObject.NULL)TaskStore.change(t,k,v);}
  JSONObject nr;try{nr=new JSONObject(r.toString());}catch(Exception e){throw new IllegalStateException(e);}
  TaskStore.change(nr,"index",next);TaskStore.change(t,"repeat",nr);TaskStore.change(t,"id",id);TaskStore.change(t,"status","open");TaskStore.change(t,"dueAt",at);TaskStore.change(t,"remind",true);TaskStore.change(t,"createdAt",now);TaskStore.change(t,"updatedAt",now);AlarmScheduler.schedule(c,t);
 }}
}
