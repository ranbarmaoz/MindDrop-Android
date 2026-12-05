package com.minddrop.reminder;
import java.io.*;
import java.security.*;
import java.util.*;
public class UpdatePackageTest {
 static void check(boolean v){if(!v)throw new AssertionError();}
 static void rejected(Runnable job){try{job.run();throw new AssertionError("expected rejection");}catch(SecurityException expected){}}
 static String hash(byte[] b)throws Exception{return UpdatePackage.hex(MessageDigest.getInstance("SHA-256").digest(b));}
 static void copy(byte[] b,long size,String hash){try{UpdatePackage.copyVerified(new ByteArrayInputStream(b),OutputStream.nullOutputStream(),size,hash,null);}catch(IOException|NoSuchAlgorithmException e){throw new AssertionError(e);}}
 public static void main(String[] args)throws Exception{
  // Match the current APK's real-world size, well beyond the former 5MB limit.
  byte[] data=new byte[24_700_000];new Random(42).nextBytes(data);
  String sha=hash(data),path="v18/"+sha+"/MindDrop.apk";
  check(UpdatePackage.valid(18,17,data.length,sha,path));
  check(!UpdatePackage.valid(17,17,data.length,sha,"v17/"+sha+"/MindDrop.apk"));
  check(!UpdatePackage.valid(18,17,50_000_001,sha,path));
  check(!UpdatePackage.valid(18,17,data.length,sha,"../../MindDrop.apk"));
  check(!UpdatePackage.valid(18,17,data.length,sha,"v19/"+sha+"/MindDrop.apk"));
  check(!UpdatePackage.valid(18,17,data.length,"bad",path));
  List<Integer> progress=new ArrayList<>();
  ByteArrayOutputStream dest=new ByteArrayOutputStream();
  UpdatePackage.copyVerified(new ByteArrayInputStream(data),dest,data.length,sha,progress::add);
  check(Arrays.equals(dest.toByteArray(),data));check(progress.get(progress.size()-1)==100);
  rejected(()->copy(data,data.length-1,sha));
  rejected(()->copy(data,data.length+1,sha));
  rejected(()->copy(data,data.length,"0".repeat(64)));
  rejected(()->copy(data,0,sha));
  rejected(()->copy(data,50_000_001,sha));
  byte[] modified=data.clone();modified[100]^=1;rejected(()->copy(modified,data.length,sha));
  System.out.println("Update integrity policy: full-size download, path/version/size bounds and tampering checks passed");
 }
}
