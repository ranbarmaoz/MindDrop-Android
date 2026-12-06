// Public, read-only installer endpoint. Never accepts a bucket, object path or user ID from visitors.
import { createClient } from "npm:@supabase/supabase-js@2.95.0";
const headers = {"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
Deno.serve(async (req: Request) => {
  if (req.method !== "GET" && req.method !== "HEAD") return new Response("Method not allowed", {status:405,headers:{...headers,Allow:"GET, HEAD"}});
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const client = createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data,error} = await client.from("minddrop_updates").select("version_code,sha256,object_path").order("version_code",{ascending:false}).limit(1).maybeSingle();
    if(error || !data || !Number.isSafeInteger(data.version_code) || data.version_code < 1 || !/^[a-f0-9]{64}$/.test(data.sha256) || data.object_path !== `v${data.version_code}/${data.sha256}/MindDrop.apk`) return new Response("No verified installer is available",{status:503,headers});
    const signed = await client.storage.from("minddrop-updates").createSignedUrl(data.object_path,300,{download:"MindDrop.apk"});
    if(signed.error || !signed.data?.signedUrl) return new Response("Installer temporarily unavailable",{status:503,headers});
    const target = new URL(signed.data.signedUrl);
    if (target.origin !== new URL(url).origin || !target.pathname.startsWith("/storage/v1/object/sign/minddrop-updates/")) return new Response("Installer temporarily unavailable",{status:503,headers});
    return new Response(null,{status:302,headers:{...headers,Location:target.href}});
  } catch { return new Response("Installer temporarily unavailable",{status:503,headers}); }
});
