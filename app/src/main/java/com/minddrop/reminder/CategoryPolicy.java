package com.minddrop.reminder;

import java.util.*;
import org.json.*;

/** Stable IDs for built-ins; self-describing custom IDs survive task cloud backup/import. */
final class CategoryPolicy {
 static final String GENERAL="other";
 static final String[] KEYS={"work","home","study","recovery","personal","idea","other"};
 static final String[] NAMES={"עבודה","בית ומשפחה","לימודים","החלמה","אישי","רעיונות","כללי"};
 static final String[] EMOJIS={"💼","🏡","📚","🌱","🙋","💡","🗂️"};
 static JSONObject definition(String id) {
  for(int i=0;i<KEYS.length;i++)if(KEYS[i].equals(id))return def(NAMES[i],EMOJIS[i]);
  if(id==null||!id.startsWith("custom:")||id.length()>180)return null;
  String[] p=id.split(":",4);if(p.length!=4)return null;
  try{UUID.fromString(p[1]);if(!validName(p[2])||!validEmoji(p[3]))return null;return def(p[2],p[3]);}catch(Exception e){return null;}
 }
 static boolean validName(String name){return name!=null&&!name.isEmpty()&&name.equals(name.trim())&&name.length()<=32&&!name.contains(":")&&!name.matches("(?s).*[\\p{Cc}\\p{Cf}].*");}
 static boolean validEmoji(String emoji){return emoji!=null&&emoji.length()<=16&&emoji.codePoints().anyMatch(c->c>=0x1F000&&c<=0x1FAFF||c>=0x2600&&c<=0x27FF)&&!emoji.contains(":")&&!emoji.matches("(?s).*[\\p{Cc}].*");}
 static JSONObject def(String name,String emoji){JSONObject j=new JSONObject();TaskStore.change(j,"name",name);TaskStore.change(j,"emoji",emoji);return j;}
 static String create(String name,String emoji){if(!validName(name)||!validEmoji(emoji))throw new IllegalArgumentException("בחר שם תקין ואימוג׳י");return "custom:"+UUID.randomUUID()+":"+name+":"+emoji;}
}
