const allowedOrigins = new Set(["https://ofogeandishe.ir","https://www.ofogeandishe.ir"]);
const enc = new TextEncoder();
const json = (data,status=200,headers={}) => new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff","referrer-policy":"no-referrer","content-security-policy":"default-src 'none'; frame-ancestors 'none'",...headers}});
const hex = b => [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("");
const unhex = s => new Uint8Array((s.match(/.{2}/g)||[]).map(x=>parseInt(x,16)));
const random = n => crypto.getRandomValues(new Uint8Array(n));
const digest = async s => hex(await crypto.subtle.digest("SHA-256",enc.encode(s)));
async function passwordHash(password,salt){const key=await crypto.subtle.importKey("raw",enc.encode(password),"PBKDF2",false,["deriveBits"]);return hex(await crypto.subtle.deriveBits({name:"PBKDF2",salt:unhex(salt),iterations:100000,hash:"SHA-256"},key,256));}
function cors(request){const origin=request.headers.get("Origin");const h={"vary":"Origin"};if(origin&&allowedOrigins.has(origin)){h["access-control-allow-origin"]=origin;h["access-control-allow-credentials"]="true";}h["access-control-allow-methods"]="GET,POST,OPTIONS";h["access-control-allow-headers"]="content-type,authorization";return h;}
function validEmail(v){return typeof v==="string"&&v.length<=254&&v.indexOf("@")>0&&v.indexOf("@")===v.lastIndexOf("@")&&v.lastIndexOf(".")>v.indexOf("@")+1&&v.lastIndexOf(".")<v.length-1&&!v.split("").some(c=>c.charCodeAt(0)<=32);}
async function body(request){try{return await request.json()}catch{return null}}
async function session(request,env){const h=request.headers.get("Authorization")||"";if(!h.startsWith("Bearer "))return null;const token=h.slice(7);if(token.length<40||token.length>200)return null;return await env.DB.prepare("SELECT s.id AS session_id,u.id,u.email,u.display_name,u.status,u.must_change_password FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>CURRENT_TIMESTAMP AND u.status='active' LIMIT 1").bind(await digest(token)).first();}
async function hasRole(env,userId,role){return !!(await env.DB.prepare("SELECT 1 AS ok FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=? AND r.name=? LIMIT 1").bind(userId,role).first());}
async function moduleGrant(env,userId,moduleId,permission){if(!["can_read","can_create","can_update","can_publish"].includes(permission))return false;const row=await env.DB.prepare("SELECT "+permission+" AS granted FROM module_managers WHERE module_id=? AND user_id=?").bind(moduleId,userId).first();return row?!!row.granted:null;}
async function moduleAction(env,userId,moduleId,permission,legacyRoles=[]){if(await hasRole(env,userId,"super_admin"))return true;const grant=await moduleGrant(env,userId,moduleId,permission);if(grant!==null)return grant;for(const role of legacyRoles)if(await hasRole(env,userId,role))return true;return false;}
export default {async fetch(request,env){
 const url=new URL(request.url),headers=cors(request);
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(!["GET","POST"].includes(request.method))return json({error:"method_not_allowed"},405,{...headers,allow:"GET, POST, OPTIONS"});
 try{
  if(url.pathname==="/health"){const r=await env.DB.prepare("SELECT 1 AS ok").first();return json({service:"ofogh-core-api",version:"1.0.0",database:r?.ok===1?"connected":"unavailable"},200,headers);}
  if(url.pathname==="/api/v1/modules"&&request.method==="GET"){const {results=[]}=await env.DB.prepare("SELECT id,name,description,status,sort_order,data_classification FROM modules ORDER BY sort_order,id").all();return json({items:results},200,headers);}
  const p=url.pathname;
  let featureModule=null;
  if(p==="/api/v1/content"||p.startsWith("/api/v1/content/"))featureModule="content";
  else if(p==="/api/v1/feed"||p==="/api/v1/groups"||p==="/api/v1/posts"||p.startsWith("/api/v1/posts/"))featureModule="social";
  else if(p==="/api/v1/conversations"||p.startsWith("/api/v1/conversations/"))featureModule="messaging";
  else if(p==="/api/v1/notifications"||p.startsWith("/api/v1/notifications/"))featureModule="notifications";
  else if(p==="/api/v1/meetings")featureModule="meetings";
  else if(p==="/api/v1/documents")featureModule="documents";
  else if(p==="/api/v1/campaigns"||/^\/api\/v1\/publish\/campaigns\//.test(p))featureModule="campaigns";
  else if(p==="/api/v1/projects"||/^\/api\/v1\/publish\/projects\//.test(p))featureModule="projects";
  else if(p==="/api/v1/events"||/^\/api\/v1\/publish\/events\//.test(p))featureModule="events";
  else if(p.startsWith("/api/v1/admin/"))featureModule="governance";
  if(featureModule){
   const state=await env.DB.prepare("SELECT status FROM modules WHERE id=?").bind(featureModule).first();
   if(!state||state.status!=="active")return json({error:"not_found"},404,headers);
  }
  if(url.pathname==="/api/v1/organizations"&&request.method==="GET"){const {results=[]}=await env.DB.prepare("SELECT slug,name,organization_type,description,mission,logo_url,website_url FROM organizations WHERE status='active' AND visibility='public' ORDER BY name LIMIT 100").all();return json({items:results},200,headers);}
  if(url.pathname==="/api/v1/me/organizations"&&request.method==="GET"){
   const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);
   const {results=[]}=await env.DB.prepare("SELECT o.id,o.slug,o.name,o.organization_type,o.description,o.status,o.visibility,om.role,om.status AS membership_status FROM organization_members om JOIN organizations o ON o.id=om.organization_id WHERE om.user_id=? AND om.status='active' ORDER BY o.name").bind(u.id).all();
   return json({items:results},200,headers);
  }
  if(url.pathname==="/api/v1/organizations"&&request.method==="POST"){
   const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);
   const b=await body(request);
   const types=["ngo","association","community_group","social_activist","project"];
   if(!b||typeof b.name!=="string"||b.name.trim().length<2||b.name.trim().length>160||!types.includes(b.type)||typeof b.slug!=="string"||!/^[a-z0-9](?:[a-z0-9-]{1,58}[a-z0-9])?$/.test(b.slug))return json({error:"invalid_organization"},400,headers);
   const id=crypto.randomUUID(),slug=b.slug.toLowerCase();
   try{
    await env.DB.prepare("INSERT INTO organizations(id,slug,name,organization_type,description,mission,website_url,status,visibility,created_by) VALUES(?,?,?,?,?,?,?,'pending','private',?)").bind(id,slug,b.name.trim(),b.type,typeof b.description==="string"?b.description.slice(0,2000):"",typeof b.mission==="string"?b.mission.slice(0,2000):"",typeof b.websiteUrl==="string"?b.websiteUrl.slice(0,500):null,u.id).run();
    await env.DB.prepare("INSERT INTO organization_members(organization_id,user_id,role,status) VALUES(?,?,'owner','active')").bind(id,u.id).run();
    await env.DB.prepare("INSERT INTO organization_audit_events(id,organization_id,actor_user_id,event_type,target_type,target_id,outcome) VALUES(?,?,?,'organization.created','organization',?,'success')").bind(crypto.randomUUID(),id,u.id,id).run();
    await env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,event_type,target_type,target_id,outcome) VALUES(?,?,'organization.created','organization',?,'success')").bind(crypto.randomUUID(),u.id,id).run();
   }catch(e){if(String(e).includes("UNIQUE"))return json({error:"slug_unavailable"},409,headers);throw e;}
   return json({organization:{id,slug,name:b.name.trim(),type:b.type,status:"pending",visibility:"private",role:"owner"},message:"درخواست ایجاد مجموعه ثبت شد و پس از تأیید مدیر منتشر می‌شود."},201,headers);
  }
  if(url.pathname.startsWith("/api/v1/organizations/")&&url.pathname.endsWith("/members")&&request.method==="GET"){
   const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);
   const orgId=url.pathname.split("/")[4];
   const member=await env.DB.prepare("SELECT role FROM organization_members WHERE organization_id=? AND user_id=? AND status='active'").bind(orgId,u.id).first();
   if(!member||!["owner","admin"].includes(member.role))return json({error:"forbidden"},403,headers);
   const {results=[]}=await env.DB.prepare("SELECT u.id,u.display_name,om.role,om.status,om.joined_at FROM organization_members om JOIN users u ON u.id=om.user_id WHERE om.organization_id=? ORDER BY om.joined_at").bind(orgId).all();
   return json({items:results},200,headers);
  }

  if(url.pathname==="/api/v1/auth/bootstrap-status"&&request.method==="GET"){
   const row=await env.DB.prepare("SELECT COUNT(*) AS n FROM users").first();
   return json({setupAvailable:(row?.n||0)===0},200,headers);
  }
  if(url.pathname==="/api/v1/auth/initial-admin"&&request.method==="POST"){
   const b=await body(request);
   if(!b||!validEmail(b.email)||typeof b.displayName!=="string"||b.displayName.trim().length<2||b.displayName.length>100||typeof b.password!=="string"||b.password.length<12||b.password.length>128)
    return json({error:"invalid_setup",message:"ایمیل معتبر، نام و گذرواژه حداقل ۱۲ نویسه‌ای لازم است."},400,headers);
   const id=crypto.randomUUID(),email=b.email.trim().toLowerCase(),salt=hex(random(16)),hash=await passwordHash(b.password,salt);
   const results=await env.DB.batch([
    env.DB.prepare("INSERT INTO users(id,email,display_name,password_hash,password_salt,status) SELECT ?,?,?,?,?, 'active' WHERE NOT EXISTS(SELECT 1 FROM users)").bind(id,email,b.displayName.trim(),hash,salt),
    env.DB.prepare("INSERT INTO user_roles(user_id,role_id) SELECT ?,id FROM roles WHERE name='super_admin' AND EXISTS(SELECT 1 FROM users WHERE id=? AND status='active')").bind(id,id),
    env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,event_type,target_type,target_id,outcome) SELECT ?,?,'auth.initial_admin_created','user',?,'success' WHERE EXISTS(SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=? AND r.name='super_admin')").bind(crypto.randomUUID(),id,id,id)
   ]);
   if(!(results?.[0]?.meta?.changes>0))return json({error:"setup_closed",message:"راه‌اندازی اولیه قبلاً انجام شده یا ثبت‌نام عادی شروع شده است."},409,headers);
   if(!(results?.[1]?.meta?.changes>0))return json({error:"role_setup_failed",message:"نقش مدیر کل در پایگاه داده یافت نشد."},500,headers);
   return json({ok:true,message:"حساب نخستین مدیر کل ایجاد شد. اکنون وارد شوید."},201,headers);
  }

  if(url.pathname==="/api/v1/auth/register"&&request.method==="POST"){
   const b=await body(request);if(!b||!validEmail(b.email)||typeof b.displayName!=="string"||b.displayName.trim().length<2||b.displayName.length>100||typeof b.password!=="string"||b.password.length<12||b.password.length>128)return json({error:"invalid_registration",message:"ایمیل معتبر، نام ۲ تا ۱۰۰ نویسه و گذرواژه ۱۲ تا ۱۲۸ نویسه لازم است."},400,headers);
   const email=b.email.trim().toLowerCase(),id=crypto.randomUUID(),salt=hex(random(16)),hash=await passwordHash(b.password,salt);
   try{await env.DB.prepare("INSERT INTO users(id,email,display_name,password_hash,password_salt,status) VALUES(?,?,?,?,?,'pending')").bind(id,email,b.displayName.trim(),hash,salt).run();}
   catch(e){if(String(e).includes("UNIQUE"))return json({error:"account_exists"},409,headers);throw e;}
   await env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,event_type,target_type,target_id,outcome) VALUES(?,?,?,?,?,'success')").bind(crypto.randomUUID(),id,"auth.register","user",id).run();
   return json({status:"pending",message:"درخواست ثبت‌نام دریافت شد و پس از تأیید مدیر فعال می‌شود."},202,headers);
  }
  if(url.pathname==="/api/v1/auth/login"&&request.method==="POST"){
   const b=await body(request);if(!b||!validEmail(b.email)||typeof b.password!=="string")return json({error:"invalid_credentials"},400,headers);
   const email=b.email.trim().toLowerCase(),identifier=await digest(email);
   const recent=await env.DB.prepare("SELECT COUNT(*) AS n FROM login_attempts WHERE identifier_hash=? AND attempted_at>datetime('now','-15 minutes') AND success=0").bind(identifier).first();
   if((recent?.n||0)>=8)return json({error:"too_many_attempts"},429,headers);
   const user=await env.DB.prepare("SELECT id,email,display_name,password_hash,password_salt,status,must_change_password FROM users WHERE email=? LIMIT 1").bind(email).first();
   const computed=await passwordHash(b.password,user?.password_salt||"00000000000000000000000000000000");
   const ok=!!user&&computed===user.password_hash&&user.status==="active";
   await env.DB.prepare("INSERT INTO login_attempts(id,identifier_hash,success) VALUES(?,?,?)").bind(crypto.randomUUID(),identifier,ok?1:0).run();
   if(!ok)return json({error:"invalid_credentials"},401,headers);
   const token=hex(random(32)),expires=new Date(Date.now()+7*86400000).toISOString();
   await env.DB.prepare("INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)").bind(crypto.randomUUID(),user.id,await digest(token),expires).run();
   return json({token,tokenType:"Bearer",expiresAt:expires,user:{id:user.id,email:user.email,displayName:user.display_name,mustChangePassword:!!user.must_change_password}},200,headers);
  }
  if(url.pathname==="/api/v1/auth/me"&&request.method==="GET"){const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);const {results=[]}=await env.DB.prepare("SELECT r.name FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=? ORDER BY r.name").bind(u.id).all();return json({user:{id:u.id,email:u.email,displayName:u.display_name,status:u.status,mustChangePassword:!!u.must_change_password},roles:results.map(x=>x.name)},200,headers);}
  if(url.pathname==="/api/v1/auth/logout"&&request.method==="POST"){const u=await session(request,env);if(u)await env.DB.prepare("DELETE FROM sessions WHERE id=?").bind(u.session_id).run();return json({ok:true},200,headers);}

  if(url.pathname==="/api/v1/feed"&&request.method==="GET"){
   const {results=[]}=await env.DB.prepare("SELECT p.id,p.title,p.body,p.visibility,p.created_at,u.display_name AS author,o.name AS organization FROM social_posts p JOIN users u ON u.id=p.author_id LEFT JOIN organizations o ON o.id=p.organization_id WHERE p.status='published' AND p.visibility='public' ORDER BY p.created_at DESC LIMIT 50").all();
   return json({items:results},200,headers);
  }
  if(url.pathname==="/api/v1/groups"&&request.method==="GET"){
   const {results=[]}=await env.DB.prepare("SELECT g.id,g.slug,g.name,g.description,o.name AS organization FROM community_groups g JOIN organizations o ON o.id=g.organization_id WHERE g.visibility='public' AND g.status='active' AND o.status='active' ORDER BY g.name LIMIT 100").all();
   return json({items:results},200,headers);
  }
  if(url.pathname==="/api/v1/posts"&&request.method==="POST"){
   const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);
   const b=await body(request);if(!b||typeof b.body!=="string"||!b.body.trim()||b.body.length>12000||((b.title||"").length>180))return json({error:"invalid_post"},400,headers);
   let orgId=b.organizationId||null,groupId=b.groupId||null,visibility=["public","members","private"].includes(b.visibility)?b.visibility:"members";
   if(groupId){const m=await env.DB.prepare("SELECT g.organization_id,g.visibility,gm.status FROM community_groups g LEFT JOIN community_group_members gm ON gm.group_id=g.id AND gm.user_id=? WHERE g.id=? AND g.status='active'").bind(u.id,groupId).first();if(!m||m.status!=="active")return json({error:"forbidden"},403,headers);orgId=m.organization_id;}
   if(orgId){const m=await env.DB.prepare("SELECT 1 AS ok FROM organization_members WHERE organization_id=? AND user_id=? AND status='active'").bind(orgId,u.id).first();if(!m)return json({error:"forbidden"},403,headers);}
   const id=crypto.randomUUID();await env.DB.prepare("INSERT INTO social_posts(id,organization_id,group_id,author_id,title,body,visibility,status) VALUES(?,?,?,?,?,?,?,'published')").bind(id,orgId,groupId,u.id,(b.title||"").trim(),b.body.trim(),visibility).run();
   return json({post:{id,title:(b.title||"").trim(),body:b.body.trim(),visibility}},201,headers);
  }
  if(url.pathname.startsWith("/api/v1/posts/")&&url.pathname.endsWith("/comments")&&request.method==="POST"){
   const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);
   const id=url.pathname.split("/")[4],b=await body(request);if(!b||typeof b.body!=="string"||!b.body.trim()||b.body.length>5000)return json({error:"invalid_comment"},400,headers);
   const p=await env.DB.prepare("SELECT id,visibility,organization_id,group_id FROM social_posts WHERE id=? AND status='published'").bind(id).first();if(!p)return json({error:"not_found"},404,headers);
   if(p.visibility!=="public"){let allowed=false;if(p.organization_id)allowed=!!(await env.DB.prepare("SELECT 1 AS ok FROM organization_members WHERE organization_id=? AND user_id=? AND status='active'").bind(p.organization_id,u.id).first());if(p.group_id)allowed=!!(await env.DB.prepare("SELECT 1 AS ok FROM community_group_members WHERE group_id=? AND user_id=? AND status='active'").bind(p.group_id,u.id).first());if(!allowed)return json({error:"forbidden"},403,headers);}
   const cid=crypto.randomUUID();await env.DB.prepare("INSERT INTO social_comments(id,post_id,author_id,body) VALUES(?,?,?,?)").bind(cid,id,u.id,b.body.trim()).run();return json({comment:{id:cid,postId:id,body:b.body.trim()}},201,headers);
  }
  if(url.pathname.startsWith("/api/v1/posts/")&&url.pathname.endsWith("/reactions")&&request.method==="POST"){
   const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);
   const id=url.pathname.split("/")[4],b=await body(request),reaction=["like","support","insightful"].includes(b?.reaction)?b.reaction:"like";
   const p=await env.DB.prepare("SELECT id,visibility,organization_id,group_id FROM social_posts WHERE id=? AND status='published'").bind(id).first();if(!p)return json({error:"not_found"},404,headers);
   if(p.visibility!=="public"){let allowed=false;if(p.organization_id)allowed=!!(await env.DB.prepare("SELECT 1 AS ok FROM organization_members WHERE organization_id=? AND user_id=? AND status='active'").bind(p.organization_id,u.id).first());if(p.group_id)allowed=!!(await env.DB.prepare("SELECT 1 AS ok FROM community_group_members WHERE group_id=? AND user_id=? AND status='active'").bind(p.group_id,u.id).first());if(!allowed)return json({error:"forbidden"},403,headers);}
   await env.DB.prepare("INSERT INTO social_reactions(id,post_id,user_id,reaction) VALUES(?,?,?,?) ON CONFLICT(post_id,user_id) DO UPDATE SET reaction=excluded.reaction,created_at=CURRENT_TIMESTAMP").bind(crypto.randomUUID(),id,u.id,reaction).run();return json({ok:true,reaction},200,headers);
  }
  if(url.pathname==="/api/v1/notifications"&&request.method==="GET"){
   const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);
   const {results=[]}=await env.DB.prepare("SELECT id,kind,title,body,target_type,target_id,read_at,created_at FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 100").bind(u.id).all();return json({items:results},200,headers);
  }
  if(url.pathname==="/api/v1/conversations"&&request.method==="GET"){
   const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);
   const {results=[]}=await env.DB.prepare("SELECT c.id,c.kind,c.title,c.created_at,MAX(m.created_at) AS last_message_at FROM conversation_members cm JOIN conversations c ON c.id=cm.conversation_id LEFT JOIN messages m ON m.conversation_id=c.id AND m.deleted_at IS NULL WHERE cm.user_id=? GROUP BY c.id ORDER BY COALESCE(last_message_at,c.created_at) DESC LIMIT 100").bind(u.id).all();return json({items:results},200,headers);
  }
  if(url.pathname==="/api/v1/conversations"&&request.method==="POST"){
   const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);
   const b=await body(request),ids=Array.isArray(b?.participantIds)?[...new Set(b.participantIds.filter(x=>typeof x==="string"))]:[];if(ids.length<1||ids.length>19||ids.includes(u.id))return json({error:"invalid_participants"},400,headers);
   for(const pid of ids){const exists=await env.DB.prepare("SELECT 1 AS ok FROM users WHERE id=? AND status='active'").bind(pid).first();if(!exists)return json({error:"invalid_participant"},400,headers);}
   const id=crypto.randomUUID();await env.DB.prepare("INSERT INTO conversations(id,kind,title,created_by) VALUES(?,?,?,?)").bind(id,ids.length===1?"direct":"group",typeof b.title==="string"?b.title.slice(0,120):null,u.id).run();
   await env.DB.prepare("INSERT INTO conversation_members(conversation_id,user_id,role) VALUES(?,?,'owner')").bind(id,u.id).run();for(const pid of ids)await env.DB.prepare("INSERT INTO conversation_members(conversation_id,user_id) VALUES(?,?)").bind(id,pid).run();
   return json({conversation:{id,kind:ids.length===1?"direct":"group"}},201,headers);
  }
  if(url.pathname.startsWith("/api/v1/conversations/")&&url.pathname.endsWith("/messages")){
   const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);
   const id=url.pathname.split("/")[4],member=await env.DB.prepare("SELECT 1 AS ok FROM conversation_members WHERE conversation_id=? AND user_id=?").bind(id,u.id).first();if(!member)return json({error:"forbidden"},403,headers);
   if(request.method==="GET"){const {results=[]}=await env.DB.prepare("SELECT m.id,m.sender_id,m.body,m.created_at,u.display_name AS sender FROM messages m JOIN users u ON u.id=m.sender_id WHERE m.conversation_id=? AND m.deleted_at IS NULL ORDER BY m.created_at DESC LIMIT 100").bind(id).all();return json({items:results.reverse()},200,headers);}
   const b=await body(request);if(!b||typeof b.body!=="string"||!b.body.trim()||b.body.length>5000)return json({error:"invalid_message"},400,headers);
   const mid=crypto.randomUUID();await env.DB.prepare("INSERT INTO messages(id,conversation_id,sender_id,body) VALUES(?,?,?,?)").bind(mid,id,u.id,b.body.trim()).run();return json({message:{id:mid,conversationId:id,body:b.body.trim()}},201,headers);
  }
  if(url.pathname==="/api/v1/meetings"&&request.method==="GET"){
   const {results=[]}=await env.DB.prepare("SELECT m.id,m.title,m.description,m.starts_at,m.ends_at,m.meeting_url,o.name AS organization FROM meeting_rooms m JOIN organizations o ON o.id=m.organization_id WHERE m.visibility='public' AND m.status IN('scheduled','live') AND o.status='active' ORDER BY m.starts_at LIMIT 100").all();return json({items:results},200,headers);
  }
  if(url.pathname==="/api/v1/documents"&&request.method==="GET"){
   const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);
   const {results=[]}=await env.DB.prepare("SELECT d.id,d.organization_id,d.title,d.description,d.content_type,d.size_bytes,d.visibility,d.created_at FROM documents d WHERE d.visibility='public' OR EXISTS(SELECT 1 FROM organization_members om WHERE om.organization_id=d.organization_id AND om.user_id=? AND om.status='active') ORDER BY d.created_at DESC LIMIT 100").bind(u.id).all();return json({items:results},200,headers);
  }


  if(url.pathname==="/api/v1/campaigns"&&request.method==="GET"){
   const {results=[]}=await env.DB.prepare("SELECT c.id,c.title,c.slug,c.summary,c.body,c.goal_text,c.start_date,c.end_date,c.published_at,o.name AS organization,o.slug AS organization_slug FROM organization_campaigns c JOIN organizations o ON o.id=c.organization_id WHERE c.status='published' AND o.status='active' ORDER BY c.published_at DESC LIMIT 100").all();return json({items:results},200,headers);
  }
  if(url.pathname==="/api/v1/projects"&&request.method==="GET"){
   const {results=[]}=await env.DB.prepare("SELECT p.id,p.title,p.slug,p.summary,p.description,p.objectives,p.start_date,p.end_date,p.status,o.name AS organization FROM organization_projects p JOIN organizations o ON o.id=p.organization_id WHERE p.status IN('published','active') AND o.status='active' ORDER BY p.updated_at DESC LIMIT 100").all();return json({items:results},200,headers);
  }
  if(url.pathname==="/api/v1/groups"&&request.method==="POST"){
   const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);const b=await body(request);
   if(!b||typeof b.organizationId!=="string"||typeof b.name!=="string"||b.name.trim().length<2||b.name.length>120||typeof b.slug!=="string"||!/^[a-z0-9](?:[a-z0-9-]{1,58}[a-z0-9])?$/.test(b.slug))return json({error:"invalid_group"},400,headers);
   const m=await env.DB.prepare("SELECT role FROM organization_members WHERE organization_id=? AND user_id=? AND status='active'").bind(b.organizationId,u.id).first();if(!m||!["owner","admin"].includes(m.role))return json({error:"forbidden"},403,headers);
   const id=crypto.randomUUID(),visibility=b.visibility==="public"?"public":"private";await env.DB.prepare("INSERT INTO community_groups(id,organization_id,slug,name,description,visibility,created_by) VALUES(?,?,?,?,?,?,?)").bind(id,b.organizationId,b.slug.toLowerCase(),b.name.trim(),typeof b.description==="string"?b.description.slice(0,2000):"",visibility,u.id).run();
   await env.DB.prepare("INSERT INTO community_group_members(group_id,user_id,role) VALUES(?,?,'owner')").bind(id,u.id).run();return json({group:{id,slug:b.slug.toLowerCase(),name:b.name.trim(),visibility}},201,headers);
  }
  if(url.pathname==="/api/v1/campaigns"&&request.method==="POST"){
   const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);const b=await body(request);
   if(!b||typeof b.organizationId!=="string"||typeof b.title!=="string"||b.title.trim().length<3||b.title.length>180||typeof b.slug!=="string"||!/^[a-z0-9](?:[a-z0-9-]{1,58}[a-z0-9])?$/.test(b.slug))return json({error:"invalid_campaign"},400,headers);
   const m=await env.DB.prepare("SELECT role FROM organization_members WHERE organization_id=? AND user_id=? AND status='active'").bind(b.organizationId,u.id).first();const grant=await moduleGrant(env,u.id,"campaigns","can_create");const roleAllowed=!!m&&["owner","admin","publisher"].includes(m.role);if(!m||!(grant===null?roleAllowed:grant))return json({error:"forbidden"},403,headers);
   const id=crypto.randomUUID();await env.DB.prepare("INSERT INTO organization_campaigns(id,organization_id,title,slug,summary,body,goal_text,start_date,end_date,status,created_by) VALUES(?,?,?,?,?,?,?,?,?,'draft',?)").bind(id,b.organizationId,b.title.trim(),b.slug.toLowerCase(),typeof b.summary==="string"?b.summary.slice(0,1000):"",typeof b.body==="string"?b.body.slice(0,12000):"",typeof b.goalText==="string"?b.goalText.slice(0,1000):"",b.startDate||null,b.endDate||null,u.id).run();return json({campaign:{id,status:"draft"},message:"پیش‌نویس کارزار ثبت شد؛ انتشار نیازمند اقدام ناشر مجموعه است."},201,headers);
  }
  if(url.pathname==="/api/v1/projects"&&request.method==="POST"){
   const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);const b=await body(request);
   if(!b||typeof b.organizationId!=="string"||typeof b.title!=="string"||b.title.trim().length<3||b.title.length>180||typeof b.slug!=="string"||!/^[a-z0-9](?:[a-z0-9-]{1,58}[a-z0-9])?$/.test(b.slug))return json({error:"invalid_project"},400,headers);
   const m=await env.DB.prepare("SELECT role FROM organization_members WHERE organization_id=? AND user_id=? AND status='active'").bind(b.organizationId,u.id).first();const grant=await moduleGrant(env,u.id,"projects","can_create");const roleAllowed=!!m&&["owner","admin","editor"].includes(m.role);if(!m||!(grant===null?roleAllowed:grant))return json({error:"forbidden"},403,headers);
   const id=crypto.randomUUID();await env.DB.prepare("INSERT INTO organization_projects(id,organization_id,title,slug,summary,description,objectives,start_date,end_date,status,created_by) VALUES(?,?,?,?,?,?,?,?,?,'draft',?)").bind(id,b.organizationId,b.title.trim(),b.slug.toLowerCase(),typeof b.summary==="string"?b.summary.slice(0,1000):"",typeof b.description==="string"?b.description.slice(0,12000):"",typeof b.objectives==="string"?b.objectives.slice(0,3000):"",b.startDate||null,b.endDate||null,u.id).run();return json({project:{id,status:"draft"}},201,headers);
  }
  if(url.pathname==="/api/v1/meetings"&&request.method==="POST"){
   const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);const b=await body(request);
   if(!b||typeof b.organizationId!=="string"||typeof b.title!=="string"||b.title.trim().length<3||b.title.length>180)return json({error:"invalid_meeting"},400,headers);
   const m=await env.DB.prepare("SELECT role FROM organization_members WHERE organization_id=? AND user_id=? AND status='active'").bind(b.organizationId,u.id).first();if(!m||!["owner","admin"].includes(m.role))return json({error:"forbidden"},403,headers);
   const id=crypto.randomUUID();await env.DB.prepare("INSERT INTO meeting_rooms(id,organization_id,title,description,starts_at,ends_at,meeting_url,visibility,status,created_by) VALUES(?,?,?,?,?,?,?,?, 'scheduled',?)").bind(id,b.organizationId,b.title.trim(),typeof b.description==="string"?b.description.slice(0,2000):"",b.startsAt||null,b.endsAt||null,typeof b.meetingUrl==="string"?b.meetingUrl.slice(0,1000):null,b.visibility==="public"?"public":"members",u.id).run();return json({meeting:{id,status:"scheduled"}},201,headers);
  }
  if(url.pathname==="/api/v1/events"&&request.method==="POST"){
   const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);const b=await body(request);
   if(!b||typeof b.organizationId!=="string"||typeof b.title!=="string"||b.title.trim().length<3||typeof b.slug!=="string"||!/^[a-z0-9](?:[a-z0-9-]{1,58}[a-z0-9])?$/.test(b.slug))return json({error:"invalid_event"},400,headers);
   const m=await env.DB.prepare("SELECT role FROM organization_members WHERE organization_id=? AND user_id=? AND status='active'").bind(b.organizationId,u.id).first();const grant=await moduleGrant(env,u.id,"events","can_create");const roleAllowed=!!m&&["owner","admin","editor"].includes(m.role);if(!m||!(grant===null?roleAllowed:grant))return json({error:"forbidden"},403,headers);
   const id=crypto.randomUUID();await env.DB.prepare("INSERT INTO organization_events(id,organization_id,title,slug,summary,body,event_type,location_text,starts_at,ends_at,registration_url,status,created_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,'draft',?)").bind(id,b.organizationId,b.title.trim(),b.slug.toLowerCase(),typeof b.summary==="string"?b.summary.slice(0,1000):"",typeof b.body==="string"?b.body.slice(0,8000):"",["event","call","workshop","meeting","volunteer"].includes(b.eventType)?b.eventType:"event",typeof b.location==="string"?b.location.slice(0,500):"",b.startsAt||null,b.endsAt||null,typeof b.registrationUrl==="string"?b.registrationUrl.slice(0,1000):null,u.id).run();return json({event:{id,status:"draft"}},201,headers);
  }


  if(url.pathname==="/api/v1/events"&&request.method==="GET"){
   const {results=[]}=await env.DB.prepare("SELECT e.id,e.title,e.slug,e.summary,e.body,e.event_type,e.location_text,e.starts_at,e.ends_at,e.registration_url,e.published_at,o.name AS organization FROM organization_events e JOIN organizations o ON o.id=e.organization_id WHERE e.status='published' AND o.status='active' ORDER BY e.starts_at LIMIT 100").all();return json({items:results},200,headers);
  }
  if(url.pathname.startsWith("/api/v1/publish/")&&request.method==="POST"){
   const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);
   const parts=url.pathname.split("/"),kind=parts[4],id=parts[5];if(!id||!["campaigns","projects","events"].includes(kind))return json({error:"invalid_publish_target"},400,headers);
   const table=kind==="campaigns"?"organization_campaigns":kind==="projects"?"organization_projects":"organization_events";
   const item=await env.DB.prepare("SELECT organization_id,status FROM "+table+" WHERE id=?").bind(id).first();if(!item)return json({error:"not_found"},404,headers);
   const m=await env.DB.prepare("SELECT role FROM organization_members WHERE organization_id=? AND user_id=? AND status='active'").bind(item.organization_id,u.id).first();
   const allowed=kind==="campaigns"?["owner","admin","publisher"]:kind==="projects"?["owner","admin","editor"]:["owner","admin","publisher"];
   const grant=await moduleGrant(env,u.id,kind,"can_publish");if(!m||!(grant===null?allowed.includes(m.role):grant))return json({error:"forbidden"},403,headers);
   if(item.status==="archived"||item.status==="cancelled")return json({error:"invalid_status"},409,headers);
   await env.DB.prepare("UPDATE "+table+" SET status='published',published_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(id).run();return json({ok:true,id,status:"published"},200,headers);
  }


  if(url.pathname==="/api/v1/content"&&request.method==="GET"){
   const type=url.searchParams.get("type");const {results=[]}=await env.DB.prepare("SELECT c.id,c.title,c.slug,c.excerpt,c.body,c.type,c.published_at,c.updated_at,o.name AS organization FROM content c LEFT JOIN organizations o ON o.id=c.organization_id WHERE c.status='published' AND (? IS NULL OR c.type=?) ORDER BY c.published_at DESC LIMIT 100").bind(type,type).all();return json({items:results},200,headers);
  }
  if(url.pathname==="/api/v1/content"&&request.method==="POST"){
   const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);if(u.must_change_password)return json({error:"password_change_required"},403,headers);
   const b=await body(request);if(!b||typeof b.title!=="string"||b.title.trim().length<2||b.title.length>180||typeof b.slug!=="string"||!/^[a-z0-9](?:[a-z0-9-]{1,78}[a-z0-9])?$/.test(b.slug)||typeof b.body!=="string"||!b.body.trim()||b.body.length>50000||!["article","page","announcement"].includes(b.type||"article"))return json({error:"invalid_content"},400,headers);
   const allowed=await moduleAction(env,u.id,"content","can_create",["editor","publisher"]);if(!allowed)return json({error:"forbidden"},403,headers);
   const id=crypto.randomUUID();try{await env.DB.prepare("INSERT INTO content(id,title,slug,excerpt,body,type,status,author_id,organization_id) VALUES(?,?,?,?,?,?,'draft',?,?)").bind(id,b.title.trim(),b.slug.toLowerCase(),typeof b.excerpt==="string"?b.excerpt.slice(0,500):"",b.body.trim(),b.type||"article",u.id,b.organizationId||null).run();}catch(e){if(String(e).includes("UNIQUE"))return json({error:"slug_unavailable"},409,headers);throw e;}
   await env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,event_type,target_type,target_id,outcome) VALUES(?,?,'content.created','content',?,'success')").bind(crypto.randomUUID(),u.id,id).run();return json({content:{id,status:"draft"}},201,headers);
  }
  if(url.pathname.startsWith("/api/v1/content/")&&url.pathname.endsWith("/publish")&&request.method==="POST"){
   const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);const id=url.pathname.split("/")[4];const allowed=await moduleAction(env,u.id,"content","can_publish",["publisher"]);if(!allowed)return json({error:"forbidden"},403,headers);
   const item=await env.DB.prepare("SELECT id,status FROM content WHERE id=?").bind(id).first();if(!item)return json({error:"not_found"},404,headers);
   await env.DB.prepare("UPDATE content SET status='published',published_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(id).run();await env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,event_type,target_type,target_id,outcome) VALUES(?,?,'content.published','content',?,'success')").bind(crypto.randomUUID(),u.id,id).run();return json({ok:true,id,status:"published"},200,headers);
  }
  if(url.pathname==="/api/v1/auth/change-password"&&request.method==="POST"){
   const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);const b=await body(request);if(!b||typeof b.currentPassword!=="string"||typeof b.newPassword!=="string"||b.newPassword.length<12||b.newPassword.length>128)return json({error:"invalid_password"},400,headers);
   const full=await env.DB.prepare("SELECT password_hash,password_salt FROM users WHERE id=?").bind(u.id).first();const current=await passwordHash(b.currentPassword,full.password_salt);if(current!==full.password_hash)return json({error:"invalid_current_password"},403,headers);
   const salt=hex(random(16)),hash=await passwordHash(b.newPassword,salt);await env.DB.prepare("UPDATE users SET password_hash=?,password_salt=?,must_change_password=0,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(hash,salt,u.id).run();await env.DB.prepare("DELETE FROM sessions WHERE user_id=? AND id<>?").bind(u.id,u.session_id).run();await env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,event_type,target_type,target_id,outcome) VALUES(?,?,'auth.password_changed','user',?,'success')").bind(crypto.randomUUID(),u.id,u.id).run();return json({ok:true,message:"گذرواژه تغییر کرد."},200,headers);
  }
  if(url.pathname==="/api/v1/admin/module-managers"&&request.method==="GET"){const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);if(!await hasRole(env,u.id,"super_admin"))return json({error:"forbidden"},403,headers);const {results=[]}=await env.DB.prepare("SELECT mm.module_id,mm.user_id,mm.assigned_at,mm.can_read,mm.can_create,mm.can_update,mm.can_publish,u.display_name,u.email FROM module_managers mm JOIN users u ON u.id=mm.user_id ORDER BY mm.module_id,u.display_name").all();return json({items:results},200,headers);}
  if(url.pathname==="/api/v1/admin/module-managers"&&request.method==="POST"){const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);if(!await hasRole(env,u.id,"super_admin"))return json({error:"forbidden"},403,headers);const b=await body(request);if(typeof b?.moduleId!=="string"||!Array.isArray(b.assignments)||b.assignments.length>20||b.assignments.some(x=>!x||typeof x.userId!=="string"||["canRead","canCreate","canUpdate","canPublish"].some(k=>x[k]!==undefined&&typeof x[k]!=="boolean")))return json({error:"invalid_assignment"},400,headers);const module=await env.DB.prepare("SELECT id FROM modules WHERE id=?").bind(b.moduleId).first();if(!module)return json({error:"module_not_found"},404,headers);const assignments=[...new Map(b.assignments.map(x=>[x.userId,x])).values()];const ids=assignments.map(x=>x.userId);if(ids.length){const users=await env.DB.prepare("SELECT id FROM users WHERE status='active' AND id IN ("+ids.map(()=>"?").join(",")+")").bind(...ids).all();if((users.results||[]).length!==ids.length)return json({error:"active_users_required"},400,headers);}const stmts=[env.DB.prepare("DELETE FROM module_managers WHERE module_id=?").bind(b.moduleId),...assignments.map(x=>env.DB.prepare("INSERT INTO module_managers(module_id,user_id,assigned_by,can_read,can_create,can_update,can_publish) VALUES(?,?,?,?,?,?,?)").bind(b.moduleId,x.userId,u.id,x.canRead?1:0,x.canCreate?1:0,x.canUpdate?1:0,x.canPublish?1:0)),env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,event_type,target_type,target_id,outcome,metadata_json) VALUES(?,?,'admin.module_managers_updated','module',?,'success',?)").bind(crypto.randomUUID(),u.id,b.moduleId,JSON.stringify({assignments:assignments.map(x=>({userId:x.userId,canRead:!!x.canRead,canCreate:!!x.canCreate,canUpdate:!!x.canUpdate,canPublish:!!x.canPublish}))}))];await env.DB.batch(stmts);return json({ok:true,moduleId:b.moduleId,assignments:assignments.length},200,headers);}
  if(url.pathname==="/api/v1/admin/settings"&&request.method==="GET"){const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);if(!await hasRole(env,u.id,"super_admin"))return json({error:"forbidden"},403,headers);const {results=[]}=await env.DB.prepare("SELECT key,value,updated_at FROM settings ORDER BY key").all();return json({items:results.map(x=>({key:x.key,value:(()=>{try{return JSON.parse(x.value)}catch{return x.value}})(),updatedAt:x.updated_at}))},200,headers);}
  if(url.pathname==="/api/v1/admin/settings"&&request.method==="POST"){const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);if(!await hasRole(env,u.id,"super_admin"))return json({error:"forbidden"},403,headers);const b=await body(request),allowed=["site_name","site_description","contact_email","site_url","maintenance_mode","registration_enabled","default_locale","timezone","theme_preset","theme_primary","theme_accent","theme_background","theme_surface","theme_text","theme_muted","theme_border","theme_font","theme_radius","theme_width","theme_logo_text","theme_logo_mark"];if(!b||!b.settings||typeof b.settings!=="object"||Array.isArray(b.settings))return json({error:"invalid_settings"},400,headers);const entries=Object.entries(b.settings);if(!entries.length||entries.length>24||entries.some(([k,v])=>!allowed.includes(k)||!(typeof v==="string"||typeof v==="boolean")||(typeof v==="string"&&v.length>1000)))return json({error:"invalid_settings"},400,headers);const colors=["theme_primary","theme_accent","theme_background","theme_surface","theme_text","theme_muted","theme_border"];if(entries.some(([k,v])=>colors.includes(k)&&!/^#[0-9a-fA-F]{6}$/.test(v)))return json({error:"invalid_theme_color"},400,headers);const enums={theme_preset:["forest","ocean","warm","night"],theme_font:["tahoma","vazirmatn","system","serif"],theme_radius:["10","14","18","24"],theme_width:["1000","1100","1200","1320"]};if(entries.some(([k,v])=>enums[k]&&!enums[k].includes(v)))return json({error:"invalid_theme_option"},400,headers);if(entries.some(([k,v])=>(k==="theme_logo_mark"||k==="theme_logo_text")&&(typeof v!=="string"||[...v].length>(k==="theme_logo_mark"?3:50))))return json({error:"invalid_theme_text"},400,headers);await env.DB.batch(entries.map(([k,v])=>env.DB.prepare("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=CURRENT_TIMESTAMP").bind(k,JSON.stringify(v))));await env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,event_type,target_type,target_id,outcome) VALUES(?,?,'admin.settings_updated','settings','global','success')").bind(crypto.randomUUID(),u.id).run();return json({ok:true,updated:entries.length},200,headers);}
  if(url.pathname==="/api/v1/admin/roles"&&request.method==="GET"){const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);if(!await hasRole(env,u.id,"super_admin"))return json({error:"forbidden"},403,headers);const {results=[]}=await env.DB.prepare("SELECT id,name,description,is_system FROM roles WHERE name IN ('editor','publisher','viewer','member') ORDER BY name").all();return json({items:results},200,headers);}
  const roleMatch=url.pathname.match(/^\/api\/v1\/admin\/users\/([a-f0-9-]{36})\/roles$/);if(roleMatch&&request.method==="POST"){const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);if(!await hasRole(env,u.id,"super_admin"))return json({error:"forbidden"},403,headers);const id=roleMatch[1],b=await body(request),allowed=['editor','publisher','viewer','member'];if(!Array.isArray(b?.roles)||b.roles.length>4||b.roles.some(x=>!allowed.includes(x)))return json({error:"invalid_roles"},400,headers);if(id===u.id)return json({error:"cannot_change_own_roles"},409,headers);const target=await env.DB.prepare("SELECT id FROM users WHERE id=?").bind(id).first();if(!target)return json({error:"not_found"},404,headers);const ids=[...new Set(b.roles)];const stmts=[env.DB.prepare("DELETE FROM user_roles WHERE user_id=? AND role_id IN (SELECT id FROM roles WHERE name IN ('editor','publisher','viewer','member'))").bind(id),...ids.map(role=>env.DB.prepare("INSERT INTO user_roles(user_id,role_id,granted_by) SELECT ?,id,? FROM roles WHERE name=?").bind(id,u.id,role)),env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,event_type,target_type,target_id,outcome,metadata_json) VALUES(?,?,'admin.user_roles_updated','user',?,'success',?)").bind(crypto.randomUUID(),u.id,id,JSON.stringify({roles:ids}))];await env.DB.batch(stmts);return json({ok:true,roles:ids},200,headers);}
  const statusParts=url.pathname.split("/");const userStatusMatch=statusParts.length===7&&statusParts[1]==="api"&&statusParts[2]==="v1"&&statusParts[3]==="admin"&&statusParts[4]==="users"&&/^[a-f0-9-]{36}$/.test(statusParts[5])&&statusParts[6]==="status"?[null,statusParts[5]]:null;if(userStatusMatch&&request.method==="POST"){const actor=await session(request,env);if(!actor)return json({error:"unauthorized"},401,headers);if(!await hasRole(env,actor.id,"super_admin"))return json({error:"forbidden"},403,headers);const targetId=userStatusMatch[1],b=await body(request);if(!["active","suspended"].includes(b?.status))return json({error:"invalid_status"},400,headers);if(targetId===actor.id)return json({error:"cannot_change_own_status"},409,headers);const target=await env.DB.prepare("SELECT id,status FROM users WHERE id=?").bind(targetId).first();if(!target)return json({error:"not_found"},404,headers);if(target.status===b.status)return json({ok:true,id:targetId,status:b.status,unchanged:true},200,headers);if(target.status==="active"&&b.status==="suspended"&&await hasRole(env,targetId,"super_admin")){const activeAdmins=await env.DB.prepare("SELECT COUNT(*) AS n FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id WHERE u.status='active' AND r.name='super_admin'").first();if((activeAdmins?.n||0)<=1)return json({error:"last_active_super_admin"},409,headers);}await env.DB.batch([env.DB.prepare("UPDATE users SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(b.status,targetId),...(b.status==="suspended"?[env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(targetId)]:[]),env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,event_type,target_type,target_id,outcome,metadata_json) VALUES(?,?,'admin.user_status_changed','user',?,'success',?)").bind(crypto.randomUUID(),actor.id,targetId,JSON.stringify({from:target.status,to:b.status}))]);return json({ok:true,id:targetId,status:b.status},200,headers);}
  if(url.pathname==="/api/v1/admin/users"&&request.method==="GET"){const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);if(!await hasRole(env,u.id,"super_admin"))return json({error:"forbidden"},403,headers);const {results=[]}=await env.DB.prepare("SELECT u.id,u.email,u.display_name,u.status,u.created_at,GROUP_CONCAT(r.name) AS roles FROM users u LEFT JOIN user_roles ur ON ur.user_id=u.id LEFT JOIN roles r ON r.id=ur.role_id GROUP BY u.id ORDER BY u.created_at DESC LIMIT 200").all();return json({items:results},200,headers);}
  if(url.pathname==="/api/v1/admin/modules"&&request.method==="GET"){const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);if(!await hasRole(env,u.id,"super_admin"))return json({error:"forbidden"},403,headers);const {results=[]}=await env.DB.prepare("SELECT id,name,description,version,status,sort_order FROM modules ORDER BY sort_order,id").all();return json({items:results},200,headers);}
  const mm=url.pathname.match(/^\/api\/v1\/admin\/modules\/([a-z0-9-]+)\/status$/);if(mm&&request.method==="POST"){const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);if(!await hasRole(env,u.id,"super_admin"))return json({error:"forbidden"},403,headers);const b=await body(request),id=mm[1];if(!["active","disabled","planned"].includes(b?.status))return json({error:"invalid_status"},400,headers);if(["identity","governance"].includes(id)&&b.status!=="active")return json({error:"protected_module"},409,headers);const r=await env.DB.prepare("UPDATE modules SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(b.status,id).run();if(!(r.meta?.changes>0))return json({error:"not_found"},404,headers);await env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,event_type,target_type,target_id,outcome) VALUES(?,?,'admin.module_status_changed','module',?,'success')").bind(crypto.randomUUID(),u.id,id).run();return json({ok:true,id,status:b.status},200,headers);}
  if(url.pathname==="/api/v1/admin/overview"&&request.method==="GET"){
   const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);if(!await hasRole(env,u.id,"super_admin"))return json({error:"forbidden"},403,headers);
   const [users,orgs,contentCount,campaigns,events,projects]=await Promise.all([
    env.DB.prepare("SELECT status,COUNT(*) AS count FROM users GROUP BY status").all(),
    env.DB.prepare("SELECT status,COUNT(*) AS count FROM organizations GROUP BY status").all(),
    env.DB.prepare("SELECT status,COUNT(*) AS count FROM content GROUP BY status").all(),
    env.DB.prepare("SELECT status,COUNT(*) AS count FROM organization_campaigns GROUP BY status").all(),
    env.DB.prepare("SELECT status,COUNT(*) AS count FROM organization_events GROUP BY status").all(),
    env.DB.prepare("SELECT status,COUNT(*) AS count FROM organization_projects GROUP BY status").all()
   ]);return json({users:users.results||[],organizations:orgs.results||[],content:contentCount.results||[],campaigns:campaigns.results||[],events:events.results||[],projects:projects.results||[]},200,headers);
  }
  if(url.pathname==="/api/v1/admin/pending"&&request.method==="GET"){
   const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);if(!await hasRole(env,u.id,"super_admin"))return json({error:"forbidden"},403,headers);
   const [users,orgs]=await Promise.all([env.DB.prepare("SELECT id,email,display_name,created_at FROM users WHERE status='pending' ORDER BY created_at LIMIT 100").all(),env.DB.prepare("SELECT id,name,slug,organization_type,description,created_at FROM organizations WHERE status='pending' ORDER BY created_at LIMIT 100").all()]);return json({users:users.results||[],organizations:orgs.results||[]},200,headers);
  }
  if(url.pathname.startsWith("/api/v1/admin/approve/")&&request.method==="POST"){
   const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);if(!await hasRole(env,u.id,"super_admin"))return json({error:"forbidden"},403,headers);
   const parts=url.pathname.split("/"),kind=parts[5],id=parts[6];if(!id||!["users","organizations"].includes(kind))return json({error:"invalid_target"},400,headers);
   if(kind==="users"){const item=await env.DB.prepare("SELECT id,status FROM users WHERE id=?").bind(id).first();if(!item)return json({error:"not_found"},404,headers);if(item.status!=="pending")return json({error:"invalid_status"},409,headers);await env.DB.prepare("UPDATE users SET status='active',updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(id).run();}
   else{const item=await env.DB.prepare("SELECT id,status FROM organizations WHERE id=?").bind(id).first();if(!item)return json({error:"not_found"},404,headers);if(item.status!=="pending")return json({error:"invalid_status"},409,headers);await env.DB.prepare("UPDATE organizations SET status='active',visibility='public',approved_by=?,approved_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(u.id,id).run();}
   await env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,event_type,target_type,target_id,outcome) VALUES(?,?,?,?,?,'success')").bind(crypto.randomUUID(),u.id,kind==="users"?"user.approved":"organization.approved",kind.slice(0,-1),id).run();return json({ok:true,id,status:"active"},200,headers);
  }
  if(url.pathname==="/api/v1/admin/audit"&&request.method==="GET"){
   const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);if(!await hasRole(env,u.id,"super_admin"))return json({error:"forbidden"},403,headers);
   const {results=[]}=await env.DB.prepare("SELECT id,actor_user_id,event_type,target_type,target_id,outcome,metadata_json,created_at FROM audit_events ORDER BY created_at DESC LIMIT 200").all();return json({items:results},200,headers);
  }


  if(url.pathname.startsWith("/api/v1/organizations/")&&url.pathname.endsWith("/invitations")&&request.method==="GET"){
   const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);const orgId=url.pathname.split("/")[4];const m=await env.DB.prepare("SELECT role FROM organization_members WHERE organization_id=? AND user_id=? AND status='active'").bind(orgId,u.id).first();if(!m||!["owner","admin"].includes(m.role))return json({error:"forbidden"},403,headers);
   const {results=[]}=await env.DB.prepare("SELECT id,email,role,expires_at,accepted_at,created_at FROM organization_invitations WHERE organization_id=? ORDER BY created_at DESC LIMIT 100").bind(orgId).all();return json({items:results},200,headers);
  }
  if(url.pathname.startsWith("/api/v1/organizations/")&&url.pathname.endsWith("/invitations")&&request.method==="POST"){
   const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);const orgId=url.pathname.split("/")[4],b=await body(request);const m=await env.DB.prepare("SELECT role FROM organization_members WHERE organization_id=? AND user_id=? AND status='active'").bind(orgId,u.id).first();if(!m||!["owner","admin"].includes(m.role))return json({error:"forbidden"},403,headers);
   const roles=["admin","editor","publisher","member","viewer"];if(!b||!validEmail(b.email)||!roles.includes(b.role))return json({error:"invalid_invitation"},400,headers);
   const email=b.email.trim().toLowerCase(),token=hex(random(32)),id=crypto.randomUUID(),expires=new Date(Date.now()+7*86400000).toISOString();
   const exists=await env.DB.prepare("SELECT id FROM users WHERE email=? AND status='active'").bind(email).first();if(exists){const member=await env.DB.prepare("SELECT 1 AS ok FROM organization_members WHERE organization_id=? AND user_id=?").bind(orgId,exists.id).first();if(member)return json({error:"already_member"},409,headers);}
   try{await env.DB.prepare("INSERT INTO organization_invitations(id,organization_id,email,role,token_hash,expires_at,created_by) VALUES(?,?,?,?,?,?,?)").bind(id,orgId,email,b.role,await digest(token),expires,u.id).run();}catch(e){if(String(e).includes("UNIQUE"))return json({error:"invitation_conflict"},409,headers);throw e;}
   await env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,event_type,target_type,target_id,outcome) VALUES(?,?,'organization.invitation_created','organization',?,'success')").bind(crypto.randomUUID(),u.id,orgId).run();return json({invitation:{id,email,role:b.role,expiresAt:expires,token},message:"پیوند دعوت را به‌صورت امن برای فرد دعوت‌شده ارسال کنید."},201,headers);
  }
  if(url.pathname==="/api/v1/invitations/accept"&&request.method==="POST"){
   const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);const b=await body(request);if(typeof b?.token!=="string"||b.token.length!==64)return json({error:"invalid_invitation"},400,headers);
   const inv=await env.DB.prepare("SELECT id,organization_id,email,role,expires_at,accepted_at FROM organization_invitations WHERE token_hash=?").bind(await digest(b.token)).first();if(!inv||inv.accepted_at||inv.expires_at<=new Date().toISOString()||inv.email.toLowerCase()!==u.email.toLowerCase())return json({error:"invitation_invalid_or_expired"},410,headers);
   await env.DB.prepare("INSERT INTO organization_members(organization_id,user_id,role,status,invited_by) VALUES(?,?,?,'active',(SELECT created_by FROM organization_invitations WHERE id=?)) ON CONFLICT(organization_id,user_id) DO UPDATE SET role=excluded.role,status='active',joined_at=CURRENT_TIMESTAMP").bind(inv.organization_id,u.id,inv.role,inv.id).run();
   await env.DB.prepare("UPDATE organization_invitations SET accepted_at=CURRENT_TIMESTAMP WHERE id=?").bind(inv.id).run();await env.DB.prepare("INSERT INTO organization_audit_events(id,organization_id,actor_user_id,event_type,target_type,target_id,outcome) VALUES(?,?,?,'organization.invitation_accepted','membership',?,'success')").bind(crypto.randomUUID(),inv.organization_id,u.id,u.id).run();return json({ok:true,organizationId:inv.organization_id,role:inv.role},200,headers);
  }
  if(url.pathname.startsWith("/api/v1/organizations/")&&url.pathname.includes("/members/")&&request.method==="POST"){
   const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);const parts=url.pathname.split("/"),orgId=parts[4],memberId=parts[6],b=await body(request);if(!memberId||!["role","status"].includes(b?.field))return json({error:"invalid_member_update"},400,headers);
   const actor=await env.DB.prepare("SELECT role FROM organization_members WHERE organization_id=? AND user_id=? AND status='active'").bind(orgId,u.id).first();if(!actor||!["owner","admin"].includes(actor.role))return json({error:"forbidden"},403,headers);
   const target=await env.DB.prepare("SELECT role,status FROM organization_members WHERE organization_id=? AND user_id=?").bind(orgId,memberId).first();if(!target)return json({error:"not_found"},404,headers);if(target.role==="owner")return json({error:"owner_protected"},409,headers);
   if(b.field==="role"){if(!["admin","editor","publisher","member","viewer"].includes(b.value))return json({error:"invalid_role"},400,headers);if(actor.role!=="owner"&&b.value==="admin")return json({error:"forbidden"},403,headers);await env.DB.prepare("UPDATE organization_members SET role=? WHERE organization_id=? AND user_id=?").bind(b.value,orgId,memberId).run();}
   else{if(!["suspended","left","active"].includes(b.value))return json({error:"invalid_status"},400,headers);if(actor.role!=="owner"&&target.role==="admin")return json({error:"forbidden"},403,headers);await env.DB.prepare("UPDATE organization_members SET status=? WHERE organization_id=? AND user_id=?").bind(b.value,orgId,memberId).run();}
   await env.DB.prepare("INSERT INTO organization_audit_events(id,organization_id,actor_user_id,event_type,target_type,target_id,outcome) VALUES(?,?,?,'organization.member_updated','membership',?,'success')").bind(crypto.randomUUID(),orgId,u.id,memberId).run();return json({ok:true},200,headers);
  }
  if(url.pathname.startsWith("/api/v1/notifications/")&&url.pathname.endsWith("/read")&&request.method==="POST"){
   const u=await session(request,env);if(!u)return json({error:"unauthorized"},401,headers);const id=url.pathname.split("/")[4];const r=await env.DB.prepare("UPDATE notifications SET read_at=CURRENT_TIMESTAMP WHERE id=? AND user_id=?").bind(id,u.id).run();return json({ok:true},200,headers);
  }

  return json({error:"not_found"},404,headers);
 }catch(e){const requestId=crypto.randomUUID();console.error(JSON.stringify({event:"core_request_failed",requestId,path:url.pathname,method:request.method,errorName:e instanceof Error?e.name:"unknown",errorMessage:e instanceof Error?e.message:String(e)}));return json({error:"internal_error",requestId},500,headers);}
}};
