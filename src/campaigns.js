const SUPABASE_URL = "https://yfwdxkjiisbewsvwgmpk.supabase.co";
const SUPABASE_KEY = "sb_publishable_H5ULcXNvx32vjPWVWwovLg_9AfBvVGe";
const HEADERS = { apikey: SUPABASE_KEY, "content-type": "application/json" };
const html = `<!doctype html>
<html lang="fa" dir="rtl">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#173f36"><meta name="description" content="مرکز مستقل ایجاد، انتشار و پیگیری کارزارهای مدنی در زیست‌بوم افق اندیشه."><title>مرکز کارزارها | افق اندیشه</title><link rel="stylesheet" href="/campaigns/styles.css"><script src="/campaigns/app.js" defer></script></head>
<body><header><a class="brand" href="/">افق اندیشه</a><nav><a href="/">صفحه اصلی</a><a href="/campaigns" aria-current="page">مرکز کارزارها</a></nav></header>
<main><section class="hero"><p class="eyebrow">یکی از بخش‌های مستقل افق اندیشه</p><h1>مرکز کارزارها</h1><p>ایجاد و پیگیری کارزارهای اجتماعی، محلی و مدنی؛ با صفحه مستقل، امکان مشارکت عمومی و مدیریت شفاف.</p><div class="facts"><span>ایجاد کارزار رایگان</span><span>صفحه مستقل برای هر کارزار</span><span>پایگاه داده جداگانه</span></div></section>
<section class="panel"><div class="section-head"><div><p class="eyebrow">کارزارهای منتشرشده</p><h2>کارزارها را ببینید</h2></div><button id="refresh" class="quiet">به‌روزرسانی</button></div><div id="campaign-list" class="campaign-list"><p>در حال دریافت کارزارها…</p></div></section>
<section class="panel"><div class="section-head"><div><p class="eyebrow">مشارکت و مدیریت</p><h2>ساخت کارزار تازه</h2></div></div><p class="muted">برای ساخت کارزار، وارد حساب شوید یا حساب جدید بسازید. کارزار ابتدا به‌صورت پیش‌نویس ثبت می‌شود و پس از بررسی و انتشار در فهرست عمومی قرار می‌گیرد.</p>
<div class="auth-grid"><form id="auth-form"><h3>ورود یا ایجاد حساب</h3><label>ایمیل<input type="email" id="email" required autocomplete="email"></label><label>گذرواژه<input type="password" id="password" minlength="8" required autocomplete="current-password"></label><div class="actions"><button type="submit" name="mode" value="login">ورود</button><button type="button" id="signup" class="secondary">ایجاد حساب</button><button type="button" id="logout" class="quiet" hidden>خروج</button></div><p id="auth-status" class="status" role="status"></p></form>
<form id="campaign-form"><h3>فرم ایجاد کارزار</h3><label>عنوان کارزار<input id="title" maxlength="180" required placeholder="عنوان روشن و دقیق"></label><label>شناسه صفحه (لاتین)<input id="slug" maxlength="80" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" required placeholder="example-campaign"></label><label>خلاصه کارزار<textarea id="summary" maxlength="600" required rows="2"></textarea></label><label>متن کامل و شرح مطالبه<textarea id="body" rows="6" required></textarea></label><label>نام انجمن یا برگزارکننده (اختیاری)<input id="organizer" maxlength="160"></label><button type="submit">ذخیره پیش‌نویس کارزار</button><p id="create-status" class="status" role="status"></p></form></div></section>
<section id="detail" class="panel" hidden><div id="detail-content"></div></section>
<section class="notice"><strong>حریم خصوصی و شفافیت</strong><p>اطلاعات حامیان به‌صورت پیش‌فرض عمومی نمایش داده نمی‌شود. انتشار نام یا پیام حامی فقط با رضایت جداگانه انجام می‌شود. مستندات ارسالی پیش از تأیید عمومی بررسی خواهند شد.</p></section></main>
<footer><span>افق اندیشه · مرکز کارزارها</span><a href="/">بازگشت به سایت اصلی</a></footer></body></html>`;
const css = `:root{font-family:Tahoma,Arial,sans-serif;color:#193b33;background:#f6f7f2;line-height:1.9}*{box-sizing:border-box}body{margin:0}header,footer{display:flex;justify-content:space-between;align-items:center;gap:18px;padding:16px max(5vw,20px);background:#fff;border-bottom:1px solid #e3e9e1}footer{border-top:1px solid #e3e9e1;border-bottom:0}a{color:#1c5947;text-decoration:none}.brand{font-weight:800;font-size:19px}nav{display:flex;gap:18px}.hero,main{max-width:1080px;margin:auto}.hero{padding:55px 24px 35px}.hero h1{font-size:clamp(32px,5vw,48px);margin:0}.hero>p:not(.eyebrow){max-width:750px;color:#617369}.eyebrow{color:#a16c32;font-size:12px;font-weight:700;margin:0 0 8px}.facts{display:flex;gap:10px;flex-wrap:wrap;margin-top:22px}.facts span,.notice{background:#eaf1e9;border:1px solid #dce8da;border-radius:12px;padding:8px 13px;font-size:13px}.panel{margin:18px 20px 24px;padding:clamp(18px,3vw,30px);border:1px solid #e1e8df;border-radius:18px;background:#fff}.section-head{display:flex;justify-content:space-between;align-items:center;gap:12px}.section-head h2{margin:0}.muted{color:#68796f}.auth-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(270px,1fr));gap:26px;margin-top:18px}.auth-grid form{display:flex;flex-direction:column;gap:12px}.auth-grid h3{margin:0 0 5px}label{display:flex;flex-direction:column;gap:5px;font-size:13px}input,textarea{width:100%;padding:11px 12px;border:1px solid #ccd8cd;border-radius:9px;font:inherit;background:#fcfdfb}button{border:0;border-radius:9px;background:#1c4b3e;color:white;padding:11px 16px;font:inherit;cursor:pointer}button.secondary{background:#b27a3e}button.quiet{background:#edf2eb;color:#345a47}.actions{display:flex;gap:8px;flex-wrap:wrap}.campaign-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:14px}.campaign-card{border:1px solid #e2e9e1;border-radius:13px;padding:16px}.campaign-card h3{margin:0 0 6px}.campaign-card p{color:#637469}.campaign-card button{margin-top:8px}.status{font-size:13px;color:#426b4e;min-height:20px}.notice{margin:20px;padding:18px 22px}.notice p{margin-bottom:0;color:#586b60}main{padding-bottom:35px}[hidden]{display:none!important}@media(max-width:600px){header{align-items:flex-start;flex-direction:column}nav{flex-wrap:wrap}.hero{padding-top:35px}}`;
const js = `const BASE = ${JSON.stringify(SUPABASE_URL)};
const KEY = ${JSON.stringify(SUPABASE_KEY)};
const $ = id => document.getElementById(id);
let session = null;
try { session = JSON.parse(localStorage.getItem("karzar_session") || "null"); } catch {}
const headers = (extra={}) => ({apikey:KEY, ...(session?.access_token?{Authorization:"Bearer "+session.access_token}:{}), ...extra});
async function api(path, options={}) {
 const res = await fetch(BASE+path,{...options,headers:headers(options.headers||{})});
 const raw = await res.text(); let data={}; try{data=raw?JSON.parse(raw):{}}catch{data={message:raw}}
 if(!res.ok) throw new Error(data.msg||data.message||data.error_description||data.message||"درخواست انجام نشد ("+res.status+")");
 return data;
}
function status(id,msg){$(id).textContent=msg;}
function setSession(s){session=s; if(s)localStorage.setItem("karzar_session",JSON.stringify(s));else localStorage.removeItem("karzar_session"); $("logout").hidden=!s; $("auth-status").textContent=s?"وارد حساب شده‌اید.":"";}
async function loadCampaigns(){
 const box=$("campaign-list");box.innerHTML="<p>در حال دریافت…</p>";
 try{const rows=await api("/rest/v1/campaigns?select=id,slug,title,summary,organizer_name,published_at&status=eq.published&order=published_at.desc");
 box.innerHTML=rows.length?rows.map(c=>'<article class="campaign-card"><h3>'+escapeHtml(c.title)+'</h3><p>'+escapeHtml(c.summary||"")+'</p><small>'+escapeHtml(c.organizer_name||"کارزار مستقل")+'</small><br><button data-slug="'+escapeHtml(c.slug)+'">مشاهده و حمایت</button></article>').join(""):"<p>هنوز کارزاری منتشر نشده است.</p>";
 box.querySelectorAll("button[data-slug]").forEach(b=>b.addEventListener("click",()=>showCampaign(b.dataset.slug)));
 }catch(e){box.textContent="دریافت فهرست ممکن نشد: "+e.message;}
}
function escapeHtml(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
async function showCampaign(slug){
 try{const rows=await api("/rest/v1/campaigns?select=id,slug,title,summary,body,organizer_name&id=not.is.null&slug=eq."+encodeURIComponent(slug)+"&status=eq.published");
 const c=rows[0];if(!c)return;
 $("detail").hidden=false;
 $("detail-content").innerHTML='<p class="eyebrow">کارزار منتشرشده</p><h2>'+escapeHtml(c.title)+'</h2><p>'+escapeHtml(c.summary)+'</p><div>'+escapeHtml(c.body).replace(/\n/g,"<br>")+'</div><p class="muted">'+escapeHtml(c.organizer_name||"")+'</p><form id="support-form"><h3>ثبت حمایت</h3><label>نام نمایشی (اختیاری)<input id="support-name" maxlength="100"></label><label>پیام (اختیاری)<textarea id="support-message" maxlength="1000" rows="3"></textarea></label><label><input id="support-consent" type="checkbox" required> با ثبت حمایت از این کارزار موافقم.</label><label><input id="public-consent" type="checkbox"> با نمایش عمومی نام و پیامم موافقم (اختیاری).</label><button>ثبت حمایت</button><p id="support-status" class="status"></p></form>';
 $("support-form").addEventListener("submit",async e=>{e.preventDefault();try{await api("/rest/v1/campaign_support",{method:"POST",headers:{"content-type":"application/json","Prefer":"return=minimal"},body:JSON.stringify({campaign_id:c.id,supporter_user_id:session?.user?.id||null,display_name:$("support-name").value||null,message:$("support-message").value||null,consent_to_support:$("support-consent").checked,consent_to_public_display:$("public-consent").checked})});status("support-status","حمایت شما ثبت شد. سپاسگزاریم.");e.target.reset();}catch(err){status("support-status",err.message);}});
 $("detail").scrollIntoView({behavior:"smooth"});
 }catch(e){$("detail-content").textContent=e.message;}
}
$("auth-form").addEventListener("submit",async e=>{e.preventDefault();try{const email=$("email").value,password=$("password").value;const data=await api("/auth/v1/token?grant_type=password",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({email,password})});setSession(data);status("auth-status","ورود موفق بود.");}catch(err){status("auth-status",err.message);}});
$("signup").addEventListener("click",async()=>{try{const data=await api("/auth/v1/signup",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({email:$("email").value,password:$("password").value})});if(data.access_token)setSession(data);status("auth-status",data.access_token?"حساب ایجاد و وارد شدید.":"حساب ایجاد شد؛ در صورت فعال بودن تأیید ایمیل، صندوق ایمیل را بررسی کنید.");}catch(e){status("auth-status",e.message);}});
$("logout").addEventListener("click",async()=>{try{if(session?.access_token)await api("/auth/v1/logout",{method:"POST"});}catch{}setSession(null);});
$("campaign-form").addEventListener("submit",async e=>{e.preventDefault();if(!session?.access_token){status("create-status","ابتدا وارد حساب شوید.");return;}try{const slug=$("slug").value.trim().toLowerCase();await api("/rest/v1/campaigns",{method:"POST",headers:{"content-type":"application/json","Prefer":"return=minimal"},body:JSON.stringify({slug,title:$("title").value.trim(),summary:$("summary").value.trim(),body:$("body").value.trim(),organizer_name:$("organizer").value.trim()||null,created_by:session.user.id,status:"draft"})});status("create-status","پیش‌نویس کارزار ذخیره شد. انتشار پس از بررسی مدیر انجام می‌شود.");e.target.reset();}catch(err){status("create-status",err.message);}});
$("refresh").addEventListener("click",loadCampaigns);
if(session?.access_token){try{const u=await api("/auth/v1/user");session.user=u;setSession(session);}catch{setSession(null);}}
loadCampaigns();
`;
export async function handleCampaigns(request){
 const path=new URL(request.url).pathname;
 if(path==="/campaigns"||path==="/campaigns/")return new Response(html,{headers:{"content-type":"text/html; charset=utf-8","cache-control":"no-store","content-security-policy":"default-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self' https://yfwdxkjiisbewsvwgmpk.supabase.co; img-src 'self' data:; base-uri 'self'; frame-ancestors 'none'","x-content-type-options":"nosniff","referrer-policy":"strict-origin-when-cross-origin"}});
 if(path==="/campaigns/app.js")return new Response(js,{headers:{"content-type":"text/javascript; charset=utf-8","cache-control":"no-store","content-security-policy":"default-src 'none'; frame-ancestors 'none'","x-content-type-options":"nosniff"}});
 if(path==="/campaigns/styles.css")return new Response(css,{headers:{"content-type":"text/css; charset=utf-8","cache-control":"public, max-age=300","x-content-type-options":"nosniff"}});
 return null;
}
