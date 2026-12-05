package com.minddrop.reminder;

import java.io.*;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Locale;
import java.util.function.IntConsumer;

/** Pure Java release validation, independent of network and Android UI. */
final class UpdatePackage {
 static final long MAX_BYTES=50_000_000L;
 static final String BUCKET="minddrop-updates";
 private UpdatePackage(){}
 static boolean valid(int version,long installed,long size,String sha,String path){
  return version>installed&&version>0&&size>0&&size<=MAX_BYTES&&sha!=null&&sha.matches("[a-f0-9]{64}")
      &&("v"+version+"/"+sha+"/MindDrop.apk").equals(path);
 }
 static void copyVerified(InputStream source,OutputStream target,long size,String sha,IntConsumer progress)
   throws IOException,NoSuchAlgorithmException {
  if(size<1||size>MAX_BYTES||sha==null||!sha.matches("[a-f0-9]{64}"))throw new SecurityException("Invalid metadata");
  MessageDigest digest=MessageDigest.getInstance("SHA-256");
  byte[] buffer=new byte[65536];long received=0;int previous=-10;
  for(int n;(n=source.read(buffer))!=-1;){
   if(n==0)continue;
   received+=n;
   if(received>size)throw new SecurityException("Unexpected length");
   digest.update(buffer,0,n);target.write(buffer,0,n);
   int pct=(int)(received*100/size);
   if(progress!=null&&(pct>=previous+10||pct==100)){previous=pct;progress.accept(pct);}
  }
  if(received!=size||!hex(digest.digest()).equals(sha))throw new SecurityException("Integrity");
  target.flush();
 }
 static String hex(byte[] bytes){StringBuilder out=new StringBuilder(bytes.length*2);for(byte b:bytes)out.append(String.format(Locale.ROOT,"%02x",b&255));return out.toString();}
}
