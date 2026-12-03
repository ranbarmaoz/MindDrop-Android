package com.minddrop.reminder;

import android.app.Activity;
import android.content.*;
import android.content.pm.*;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import org.json.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.util.*;
import java.util.concurrent.*;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import javax.net.ssl.HttpsURLConnection;

/** Only the native client holds session credentials; the WebView never receives them. */
final class CloudClient {
 private final Activity activity;
 private final Runnable changed;
 private final ExecutorService worker=Executors.newSingleThreadExecutor();
 private final String url,key;
 private volatile JSONObject session;
 private volatile boolean busy=false,syncing=false;
 private volatile String notice="",syncStatus="טרם בוצע גיבוי";
 private volatile JSONObject latest;
 private static final String VAULT="minddrop_cloud_v1",ALIAS="minddrop_session_v1";
 CloudClient(Activity a,Runnable changed){
  activity=a;this.changed=changed;
  try(InputStream in=a.getAssets().open("cloud-config.json")){
   JSONObject config=new JSONObject(new String(readAll(in,16384),StandardCharsets.UTF_8));url=config.getString("url");key=config.getString("apiKey");
   if(!url.matches("https://[a-z0-9]+\\.supabase\\.co")||!key.startsWith("sb_publishable_"))throw new IllegalArgumentException("Cloud configuration");
  }catch(Exception e){throw new IllegalStateException("הגדרת שירות החשבון אינה תקינה",e);}
  try{session=loadSession();}catch(Exception e){session=null;notice="נדרש להתחבר מחדש";}
  String target=session==null?"guest":uid(session);
  if(!TaskStore.scope(a).equals(target))TaskStore.switchScope(a,target);
 }
 JSONObject state(){
  JSONObject s=new JSONObject();JSONObject x=session;
  TaskStore.change(s,"scope",TaskStore.scope(activity));TaskStore.change(s,"signedIn",x!=null);
  TaskStore.change(s,"email",x==null?"":x.optString("email"));TaskStore.change(s,"busy",busy);
  TaskStore.change(s,"syncing",syncing);TaskStore.change(s,"notice",notice);
  TaskStore.change(s,"syncStatus",syncStatus);TaskStore.change(s,"guestCount",TaskStore.guestCount(activity));
  TaskStore.change(s,"version",versionName());TaskStore.change(s,"update",latest);return s;
 }
 private void notifyUI(){activity.runOnUiThread(changed);}
 private static byte[] readAll(InputStream in,int limit)throws IOException{
  ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] buf=new byte[8192];int n;while((n=in.read(buf))!=-1){if(out.size()+n>limit)throw new IOException("Response too large");out.write(buf,0,n);}return out.toByteArray();
 }
 private static JSONObject body(Object... vals){JSONObject b=new JSONObject();for(int i=0;i<vals.length;i+=2)TaskStore.change(b,(String)vals[i],vals[i+1]);return b;}
 private static final class ApiError extends IOException{final int status;final String code;ApiError(int s,String c){super("HTTP "+s);status=s;code=c;}}
 private String request(String method,String path,Object data,String access,String prefer)throws Exception{
  HttpsURLConnection c=(HttpsURLConnection)new URL(url+path).openConnection();
  c.setInstanceFollowRedirects(false);c.setRequestMethod(method);c.setConnectTimeout(12000);c.setReadTimeout(25000);
  c.setRequestProperty("apikey",key);c.setRequestProperty("Accept","application/json");
  if(access!=null)c.setRequestProperty("Authorization","Bearer "+access);
  if(prefer!=null)c.setRequestProperty("Prefer",prefer);
  try{
   if(data!=null){byte[] bytes=data.toString().getBytes(StandardCharsets.UTF_8);c.setRequestProperty("Content-Type","application/json");c.setDoOutput(true);c.setFixedLengthStreamingMode(bytes.length);try(OutputStream out=c.getOutputStream()){out.write(bytes);}}
   int status=c.getResponseCode();boolean ok=status>=200&&status<300;
   InputStream in=ok?c.getInputStream():c.getErrorStream();String response="";
   if(in!=null)try(InputStream stream=in){response=new String(readAll(stream,9_000_000),StandardCharsets.UTF_8);}
   if(!ok){String code="";try{JSONObject e=new JSONObject(response);code=e.optString("error_code",e.optString("code",""));}catch(Exception ignored){}throw new ApiError(status,code);}
   return response;
  }finally{c.disconnect();}
 }
 private static String error(Exception e){
  if(e instanceof ApiError){ApiError a=(ApiError)e;switch(a.code){
   case "email_not_confirmed":return "צריך לאמת את כתובת המייל לפני הכניסה.";
   case "invalid_credentials":return "המייל או הסיסמה אינם נכונים, או שהחשבון טרם אומת.";
   case "email_address_not_authorized":return "כתובת זו עדיין אינה מאושרת במערכת המייל של גרסת הניסיון.";
   case "over_email_send_rate_limit":return "הגעת למגבלת שליחת מיילים. נסה מאוחר יותר.";
   case "weak_password":return "בחר סיסמה חזקה יותר.";
   case "user_already_exists":return "החשבון כבר קיים. אפשר להתחבר.";
   default:if(a.status==429)return "יותר מדי ניסיונות. נסה מעט מאוחר יותר.";if(a.status==401||a.status==403)return "הגישה נדחתה. נדרש חיבור מחדש.";return "השירות לא השלים את הפעולה (קוד "+a.status+").";
  }}
  return e instanceof java.io.IOException?"אין חיבור לשרת כרגע. הנתונים המקומיים נשמרים.":"לא ניתן להשלים את הפעולה כרגע.";
 }
 private static String uid(JSONObject s){return s.optString("uid");}
 private static JSONObject parseSession(JSONObject response)throws Exception{
  JSONObject u=response.getJSONObject("user");
  String uid=u.getString("id");UUID.fromString(uid);
  if(u.isNull("email_confirmed_at")||u.optString("email_confirmed_at","").isEmpty())throw new IllegalStateException("Unverified account");
  String access=response.getString("access_token"),refresh=response.getString("refresh_token");
  return body("uid",uid,"email",u.getString("email"),"access",access,"refresh",refresh,"expires",System.currentTimeMillis()+response.optLong("expires_in",3600)*1000L);
 }
 private SecretKey vaultKey()throws Exception{
  KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);
  if(!ks.containsAlias(ALIAS)){KeyGenerator gen=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
   gen.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());gen.generateKey();}
  return (SecretKey)ks.getKey(ALIAS,null);
 }
 private void saveSession(JSONObject s)throws Exception{
  SharedPreferences prefs=activity.getSharedPreferences(VAULT,Context.MODE_PRIVATE);
  if(s==null){if(!prefs.edit().clear().commit())throw new IOException("Session clear");return;}
  Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.ENCRYPT_MODE,vaultKey());String data=Base64.encodeToString(cipher.doFinal(s.toString().getBytes(StandardCharsets.UTF_8)),Base64.NO_WRAP);
  if(!prefs.edit().putString("iv",Base64.encodeToString(cipher.getIV(),Base64.NO_WRAP)).putString("data",data).commit())throw new IOException("Session save");
 }
 private JSONObject loadSession()throws Exception{
  SharedPreferences p=activity.getSharedPreferences(VAULT,Context.MODE_PRIVATE);String data=p.getString("data",null);if(data==null)return null;
  Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.DECRYPT_MODE,vaultKey(),new GCMParameterSpec(128,Base64.decode(p.getString("iv",""),Base64.DEFAULT)));
  return new JSONObject(new String(c.doFinal(Base64.decode(data,Base64.DEFAULT)),StandardCharsets.UTF_8));
 }
 private JSONObject validSession()throws Exception{
  JSONObject s=session;if(s==null)throw new ApiError(401,"");
  if(s.optLong("expires")<System.currentTimeMillis()+60000){
   JSONObject n=parseSession(new JSONObject(request("POST","/auth/v1/token?grant_type=refresh_token",body("refresh_token",s.getString("refresh")),null,null)));
   if(!uid(s).equals(uid(n)))throw new SecurityException("Account mismatch");
   saveSession(n);session=n;return n;
  }return s;
 }
 void login(String email,String password,boolean signup){
  if(busy)return;email=email.trim().toLowerCase(Locale.ROOT);
  if(email.length()>254||!android.util.Patterns.EMAIL_ADDRESS.matcher(email).matches()||password.length()<8||password.length()>256){notice="הזן כתובת מייל וסיסמה בת 8 תווים לפחות.";notifyUI();return;}
  busy=true;notice=signup?"יוצר חשבון...":"מתחבר...";notifyUI();
  final String address=email;
  worker.execute(()->{try{
   JSONObject response=new JSONObject(request("POST",signup?"/auth/v1/signup":"/auth/v1/token?grant_type=password",body("email",address,"password",password),null,null));
   if(signup&&!response.has("access_token")){notice="אם הכתובת מאושרת, נשלח קישור אימות למייל. לאחר אימות חזור והתחבר.";}
   else{
    JSONObject s=parseSession(response);saveSession(s);session=s;notice="התחברת בהצלחה";latest=null;
    activity.runOnUiThread(()->{try{TaskStore.switchScope(activity,uid(s));syncStatus="מוכן לסנכרון";changed.run();activity.getWindow().getDecorView().postDelayed(()->{sync();checkUpdate(false);},250);}catch(Exception e){notice="לא ניתן להחליף חשבון";changed.run();}});
   }
  }catch(Exception e){notice=error(e);}finally{busy=false;notifyUI();}});
 }
 void logout(){
  if(busy)return;busy=true;notice="מתנתק...";notifyUI();
  worker.execute(()->{JSONObject s=session;
   try{saveSession(null);session=null;latest=null;syncStatus="טרם בוצע גיבוי";notice="התנתקת. משימות החשבון נשמרו במכשיר, והצלצולים שלו הושהו.";
    activity.runOnUiThread(()->{TaskStore.switchScope(activity,"guest");changed.run();});
    if(s!=null)try{request("POST","/auth/v1/logout?scope=local",null,s.optString("access"),null);}catch(Exception ignored){}
   }catch(Exception e){notice="ההתנתקות נכשלה. נסה שוב.";}finally{busy=false;notifyUI();}
  });
 }
 void importGuest(){if(session==null||!uid(session).equals(TaskStore.scope(activity)))return;activity.runOnUiThread(()->{try{TaskStore.importGuest(activity);notice="המשימות המקומיות הועברו לחשבון";changed.run();sync();}catch(Exception e){notice="הייבוא לא הושלם. הנתונים המקומיים נשמרו.";changed.run();}});}
 synchronized void sync(){
  JSONObject s=session;if(s==null||busy||syncing||!uid(s).equals(TaskStore.scope(activity)))return;syncing=true;syncStatus="מסנכרן...";notifyUI();
  worker.execute(()->{try{
   JSONObject tok=validSession();String owner=uid(tok),access=tok.getString("access");
   JSONArray pending=TaskStore.pending(activity,owner);
   for(int i=0;i<pending.length();i+=50){JSONArray rows=new JSONArray(),ack=new JSONArray();for(int j=i;j<Math.min(i+50,pending.length());j++){JSONObject r=pending.getJSONObject(j);ack.put(r);JSONObject p=new JSONObject(r.toString());p.remove("local_revision");rows.put(p);}
    request("POST","/rest/v1/minddrop_tasks?on_conflict=user_id,task_id",rows,access,"resolution=merge-duplicates,return=minimal");TaskStore.ack(activity,owner,ack);}
   JSONArray all=new JSONArray();
   for(int offset=0;;offset+=200){JSONArray page=new JSONArray(request("GET","/rest/v1/minddrop_tasks?select=task_id,payload,deleted&user_id=eq."+owner+"&order=task_id&limit=200&offset="+offset,null,access,null));for(int i=0;i<page.length();i++)all.put(page.get(i));if(page.length()<200)break;if(offset>=19800)throw new IOException("Too many records");}
   activity.runOnUiThread(()->{try{if(session!=null&&uid(session).equals(owner)&&TaskStore.scope(activity).equals(owner)){applyRemote(all);syncStatus="גיבוי אחרון: "+new java.text.SimpleDateFormat("HH:mm",Locale.US).format(new Date());}}catch(Exception e){syncStatus="הסנכרון לא הושלם. המשימות המקומיות נשמרו.";}finally{syncing=false;changed.run();}});
  }catch(Exception e){syncStatus=error(e);syncing=false;notifyUI();}});
 }
 private void applyRemote(JSONArray rows)throws Exception{
  boolean refreshRing=false;
  for(int i=0;i<rows.length();i++){
   JSONObject r=rows.getJSONObject(i);String id=r.getString("task_id");UUID.fromString(id);if(TaskStore.isDirty(activity,id))continue;
   JSONObject old=TaskStore.get(activity,id);
   if(r.optBoolean("deleted")){if(old!=null){refreshRing|="ringing".equals(old.optString("alarmState"));TaskStore.removeSynced(activity,id);AlarmScheduler.cancel(activity,id);}continue;}
   JSONObject t=r.optJSONObject("payload");if(!validTask(t,id))continue;
   boolean sameAlarm=old!=null&&old.optLong("dueAt")==t.optLong("dueAt")&&old.optBoolean("remind")==t.optBoolean("remind")&&old.optString("status").equals(t.optString("status"));
   if(sameAlarm){TaskStore.change(t,"alarmState",old.optString("alarmState","none"));TaskStore.putSynced(activity,t);}
   else{refreshRing|=old!=null&&"ringing".equals(old.optString("alarmState"));TaskStore.change(t,"alarmState","none");TaskStore.putSynced(activity,t);AlarmScheduler.schedule(activity,t);}
  }
  if(refreshRing){if(TaskStore.ringing(activity).isEmpty())activity.stopService(new Intent(activity,AlarmService.class));else activity.startService(new Intent(activity,AlarmService.class).setAction("refresh"));}
 }
 private boolean validTask(JSONObject t,String id){return t!=null&&id.equals(t.optString("id"))&&t.optString("title").length()>0&&t.optString("title").length()<=1000&&Arrays.asList("work","home","study","recovery","personal","idea","other").contains(t.optString("category"))&&Arrays.asList("urgent","important","low").contains(t.optString("priority"))&&Arrays.asList("open","done").contains(t.optString("status"));}
 private long code(PackageInfo p){return Build.VERSION.SDK_INT>=28?p.getLongVersionCode():p.versionCode;}
 private PackageInfo installed(){try{return activity.getPackageManager().getPackageInfo(activity.getPackageName(),Build.VERSION.SDK_INT>=28?PackageManager.GET_SIGNING_CERTIFICATES:PackageManager.GET_SIGNATURES);}catch(Exception e){throw new IllegalStateException(e);}}
 private String versionName(){return installed().versionName;}
 synchronized void checkUpdate(boolean manual){
  if(session==null){if(manual){notice="כדי לבדוק ולהוריד עדכונים, יש להתחבר לחשבון.";notifyUI();}return;}
  if(busy)return;busy=true;if(manual)notice="בודק עדכונים...";notifyUI();
  worker.execute(()->{try{
   JSONObject s=validSession();JSONArray list=new JSONArray(request("GET","/rest/v1/minddrop_releases?select=version_code,version_name,notes,sha256,size_bytes&order=version_code.desc&limit=1",null,s.getString("access"),null));
   JSONObject candidate=list.optJSONObject(0);latest=candidate!=null&&candidate.optLong("version_code")>code(installed())?candidate:null;
   if(manual)notice=latest==null?"יש לך את הגרסה העדכנית ביותר.":"נמצא עדכון חדש.";
  }catch(Exception e){if(manual)notice=error(e);}finally{busy=false;notifyUI();}});
 }
 void downloadUpdate(){
  JSONObject expected=latest;if(busy||expected==null||session==null)return;
  if(!activity.getPackageManager().canRequestPackageInstalls()){notice="יש לאפשר ל-MindDrop התקנת עדכונים. לאחר מכן חזור ולחץ על הורדה.";notifyUI();activity.runOnUiThread(()->activity.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+activity.getPackageName()))));return;}
  busy=true;notice="מוריד ומאמת את העדכון...";notifyUI();
  worker.execute(()->{try{
   JSONObject s=validSession();int v=expected.getInt("version_code");
   JSONArray data=new JSONArray(request("GET","/rest/v1/minddrop_releases?select=apk_base64&version_code=eq."+v,null,s.getString("access"),null));
   byte[] apk=Base64.decode(data.getJSONObject(0).getString("apk_base64"),Base64.DEFAULT);
   if(apk.length!=expected.getInt("size_bytes")||!hex(MessageDigest.getInstance("SHA-256").digest(apk)).equals(expected.getString("sha256")))throw new SecurityException("Integrity");
   File dir=new File(activity.getCacheDir(),"updates");if(!dir.isDirectory()&&!dir.mkdirs())throw new IOException("Cache");File file=new File(dir,"MindDrop.apk");
   try(FileOutputStream out=new FileOutputStream(file)){out.write(apk);}
   int flags=Build.VERSION.SDK_INT>=28?PackageManager.GET_SIGNING_CERTIFICATES:PackageManager.GET_SIGNATURES;
   PackageInfo candidate=activity.getPackageManager().getPackageArchiveInfo(file.getAbsolutePath(),flags),current=installed();
   if(candidate==null||!activity.getPackageName().equals(candidate.packageName)||code(candidate)!=v||code(candidate)<=code(current)||!signers(candidate).equals(signers(current))){file.delete();throw new SecurityException("Signature");}
   activity.runOnUiThread(()->{try{Uri uri=Uri.parse("content://"+activity.getPackageName()+".updates/MindDrop.apk");
    Intent install=new Intent(Intent.ACTION_VIEW).setDataAndType(uri,"application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);activity.startActivity(install);notice="קובץ העדכון אומת. אשר את ההתקנה.";
   }catch(Exception e){notice="לא ניתן לפתוח את מתקין האנדרואיד.";}changed.run();});
  }catch(Exception e){notice=e instanceof SecurityException?"העדכון לא עבר את בדיקת האבטחה ולא הותקן.":error(e);}finally{busy=false;notifyUI();}});
 }
 private static Set<String> signers(PackageInfo p)throws Exception{android.content.pm.Signature[] a=Build.VERSION.SDK_INT>=28?p.signingInfo.getApkContentsSigners():p.signatures;Set<String> out=new HashSet<>();if(a==null||a.length==0)throw new SecurityException("No signature");for(android.content.pm.Signature s:a)out.add(hex(MessageDigest.getInstance("SHA-256").digest(s.toByteArray())));return out;}
 private static String hex(byte[] b){StringBuilder s=new StringBuilder();for(byte x:b)s.append(String.format(Locale.ROOT,"%02x",x&255));return s.toString();}
}
