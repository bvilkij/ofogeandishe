const ORIGINS = new Set(["https://ofogeandishe.ir", "https://www.ofogeandishe.ir"]);
const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer" };
const reply = (data, status = 200, extra = {}) => new Response(JSON.stringify(data), { status, headers: { ...JSON_HEADERS, ...extra } });
const sha256 = async value => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
};
const cors = request => {
  const origin = request.headers.get("Origin");
  const headers = { vary: "Origin", "access-control-allow-methods": "GET,POST,PUT,DELETE,OPTIONS", "access-control-allow-headers": "content-type,authorization" };
  if (origin && ORIGINS.has(origin)) headers["access-control-allow-origin"] = origin;
  return headers;
};
const parseBody = async request => {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > 100_000) throw new Error("payload_too_large");
  const body = await request.json();
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("invalid_json");
  return body;
};
const slugOk = slug => typeof slug === "string" && /^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/.test(slug);
const snapshot = page => JSON.stringify({ slug: page.slug, title: page.title, summary: page.summary, body_json: page.body_json, status: page.status, seo_json: page.seo_json });
async function authenticate(request, env) {
  const header = request.headers.get("Authorization") || "";
  if (!header.startsWith("Bearer ")) return null;
  const token = header.slice(7);
  if (token.length < 40 || token.length > 200) return null;
  const user = await env.DB.prepare("SELECT u.id,u.email,u.display_name,u.status FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>CURRENT_TIMESTAMP AND u.status='active' LIMIT 1").bind(await sha256(token)).first();
  if (!user) return null;
  const { results = [] } = await env.DB.prepare("SELECT r.name FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=?").bind(user.id).all();
  return { ...user, roles: results.map(row => row.name) };
}
async function canManage(env,user,permission){if(!user)return false;if(isSuper(user))return true;if(!["can_read","can_create","can_update","can_publish"].includes(permission))return false;const row=await env.DB.prepare("SELECT "+permission+" AS granted FROM module_managers WHERE module_id='content' AND user_id=?").bind(user.id).first();if(row)return !!row.granted;return user.roles.some(role=>["admin","content_manager"].includes(role));}
const isSuper = user => user && user.roles.includes("super_admin");
const audit = (env, user, action, entity, id, details = {}) => env.DB.prepare("INSERT INTO cms_audit_log(id,actor_user_id,action,entity_type,entity_id,details_json) VALUES(?,?,?,?,?,?)").bind(crypto.randomUUID(), user.id, action, entity, id || null, JSON.stringify(details));
async function fetchPage(env, id) {
  return env.DB.prepare("SELECT * FROM cms_pages WHERE id=?").bind(id).first();
}
export default {
  async fetch(request, env) {
    const headers = cors(request);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/$/, "");
    try {
      if (path === "/health" && request.method === "GET") {
        const row = await env.DB.prepare("SELECT 1 AS ok").first();
        return reply({ service: "ofogh-cms-api", database: row?.ok === 1 ? "connected" : "unavailable", version: "0.1.0" }, 200, headers);
      }
      if (!path.startsWith("/api/v1/cms/")) return reply({ error: "not_found" }, 404, headers);
      const user = await authenticate(request, env);
      const mediaPath = "/api/v1/cms/media";
      if (path === mediaPath && request.method === "GET") {
        if (!await canManage(env,user,"can_read")) return reply({error:"forbidden"},user?403:401,headers);
        const q=(url.searchParams.get("q")||"").trim().slice(0,100);
        const {results=[]}=await env.DB.prepare("SELECT id,file_name,content_type,size_bytes,alt_text,object_key,uploaded_by,created_at FROM cms_media WHERE (?='' OR file_name LIKE ? OR alt_text LIKE ?) ORDER BY created_at DESC LIMIT 200").bind(q,q+"%", "%"+q+"%").all();
        return reply({items:results.map(x=>({...x,url:"/media/"+x.object_key}))},200,headers);
      }
      if (path === mediaPath && request.method === "POST") {
        if (!await canManage(env,user,"can_create")) return reply({error:"forbidden"},user?403:401,headers);
        if (!env.MEDIA) return reply({error:"media_storage_unavailable"},503,headers);
        const length=Number(request.headers.get("content-length")||0);
        if(length>8*1024*1024) return reply({error:"file_too_large"},413,headers);
        const form=await request.formData(),file=form.get("file");
        if(!file||typeof file.arrayBuffer!=="function"||!file.size) return reply({error:"file_required"},400,headers);
        if(file.size>8*1024*1024) return reply({error:"file_too_large"},413,headers);
        const mime=String(file.type||"").toLowerCase();
        const extensions={"image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif","application/pdf":"pdf"};
        if(!extensions[mime]) return reply({error:"unsupported_file_type"},415,headers);
        const bytes=await file.arrayBuffer(),u=new Uint8Array(bytes);
        const valid=mime==="image/jpeg"?u[0]===0xff&&u[1]===0xd8&&u[2]===0xff:
          mime==="image/png"?u.length>=8&&u[0]===0x89&&u[1]===0x50&&u[2]===0x4e&&u[3]===0x47:
          mime==="image/gif"?u[0]===0x47&&u[1]===0x49&&u[2]===0x46&&u[3]===0x38:
          mime==="image/webp"?u.length>=12&&String.fromCharCode(...u.slice(0,4))==="RIFF"&&String.fromCharCode(...u.slice(8,12))==="WEBP":
          mime==="application/pdf"?String.fromCharCode(...u.slice(0,5))==="%PDF-":false;
        if(!valid) return reply({error:"file_signature_mismatch"},415,headers);
        const id=crypto.randomUUID(),objectKey=id+"."+extensions[mime];
        const fileName=String(file.name||"file").replace(/[\\/\x00-\x1f]/g,"_").slice(0,180)||"file";
        const altText=String(form.get("altText")||"").trim().slice(0,300);
        await env.MEDIA.put(objectKey,bytes,{httpMetadata:{contentType:mime,cacheControl:"public, max-age=31536000, immutable"},customMetadata:{originalName:fileName}});
        try {
          await env.DB.batch([
            env.DB.prepare("INSERT INTO cms_media(id,object_key,file_name,content_type,size_bytes,alt_text,uploaded_by) VALUES(?,?,?,?,?,?,?)").bind(id,objectKey,fileName,mime,file.size,altText,user.id),
            audit(env,user,"media.uploaded","media",id,{contentType:mime,size:file.size})
          ]);
        } catch(error) { await env.MEDIA.delete(objectKey); throw error; }
        return reply({item:{id,object_key:objectKey,file_name:fileName,content_type:mime,size_bytes:file.size,alt_text:altText,url:"/media/"+objectKey}},201,headers);
      }
      const mediaDelete=path.match(/^\/api\/v1\/cms\/media\/([a-f0-9-]{36})$/);
      if(mediaDelete&&request.method==="DELETE") {
        if(!await canManage(env,user,"can_update")) return reply({error:"forbidden"},user?403:401,headers);
        if(!env.MEDIA) return reply({error:"media_storage_unavailable"},503,headers);
        const item=await env.DB.prepare("SELECT id,object_key FROM cms_media WHERE id=?").bind(mediaDelete[1]).first();
        if(!item) return reply({error:"not_found"},404,headers);
        await env.MEDIA.delete(item.object_key);
        await env.DB.batch([
          env.DB.prepare("DELETE FROM cms_media WHERE id=?").bind(item.id),
          audit(env,user,"media.deleted","media",item.id)
        ]);
        return reply({ok:true},200,headers);
      }
      const pagesPath = "/api/v1/cms/pages";
      if (path === pagesPath && request.method === "GET") {
        if (user && await canManage(env,user,"can_read")) {
          const { results = [] } = await env.DB.prepare("SELECT id,slug,title,summary,status,published_at,created_at,updated_at FROM cms_pages ORDER BY updated_at DESC LIMIT 200").all();
          return reply({ items: results }, 200, headers);
        }
        const { results = [] } = await env.DB.prepare("SELECT id,slug,title,summary,published_at,updated_at FROM cms_pages WHERE status='published' ORDER BY published_at DESC LIMIT 100").all();
        return reply({ items: results }, 200, headers);
      }
      if (path === pagesPath && request.method === "POST") {
        if (!await canManage(env,user,"can_create")) return reply({ error: "forbidden" }, user ? 403 : 401, headers);
        const body = await parseBody(request);
        if (!slugOk(body.slug) || typeof body.title !== "string" || body.title.trim().length < 2 || body.title.length > 180) return reply({ error: "invalid_page" }, 400, headers);
        const page = { id: crypto.randomUUID(), slug: body.slug, title: body.title.trim(), summary: typeof body.summary === "string" ? body.summary.slice(0, 1000) : "", body_json: JSON.stringify(body.content ?? {}), status: "draft", seo_json: JSON.stringify(body.seo ?? {}), created_by: user.id, updated_by: user.id };
        const revision = { id: crypto.randomUUID(), page_id: page.id, revision_number: 1, snapshot_json: snapshot(page), changed_by: user.id, change_note: "Initial draft" };
        await env.DB.batch([
          env.DB.prepare("INSERT INTO cms_pages(id,slug,title,summary,body_json,status,seo_json,created_by,updated_by) VALUES(?,?,?,?,?,'draft',?,?,?)").bind(page.id,page.slug,page.title,page.summary,page.body_json,page.seo_json,user.id,user.id),
          env.DB.prepare("INSERT INTO cms_page_revisions(id,page_id,revision_number,snapshot_json,changed_by,change_note) VALUES(?,?,?,?,?,?)").bind(revision.id,revision.page_id,revision.revision_number,revision.snapshot_json,revision.changed_by,revision.change_note),
          audit(env,user,"page.created","page",page.id,{slug:page.slug})
        ]);
        return reply({ page: { id: page.id, slug: page.slug, title: page.title, status: "draft" } }, 201, headers);
      }
      const match = path.match(/^\/api\/v1\/cms\/pages\/([a-f0-9-]{36})(?:\/(publish|revisions))?$/);
      if (match) {
        const [, id, action] = match;
        const page = await fetchPage(env, id);
        if (!page) return reply({ error: "not_found" }, 404, headers);
        if (action === "revisions" && request.method === "GET") {
          if (!await canManage(env,user,"can_read")) return reply({ error: "forbidden" }, user ? 403 : 401, headers);
          const { results = [] } = await env.DB.prepare("SELECT id,revision_number,change_note,changed_by,created_at FROM cms_page_revisions WHERE page_id=? ORDER BY revision_number DESC LIMIT 100").bind(id).all();
          return reply({ items: results }, 200, headers);
        }
        if (!action && request.method === "GET") {
          if (page.status !== "published" && !await canManage(env,user,"can_read")) return reply({ error: "not_found" }, 404, headers);
          return reply({ page: { id: page.id, slug: page.slug, title: page.title, summary: page.summary, content: JSON.parse(page.body_json), status: page.status, seo: JSON.parse(page.seo_json), publishedAt: page.published_at, updatedAt: page.updated_at } }, 200, headers);
        }
        if (!user) return reply({ error: "forbidden" }, 401, headers);
        if (action === "publish" && request.method === "POST") {
          if (!await canManage(env,user,"can_publish")) return reply({ error: "forbidden" }, 403, headers);
          await env.DB.batch([
            env.DB.prepare("UPDATE cms_pages SET status='published',published_at=CURRENT_TIMESTAMP,updated_by=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(user.id,id),
            audit(env,user,"page.published","page",id)
          ]);
          return reply({ ok: true, status: "published" }, 200, headers);
        }
        if (!action && request.method === "PUT") {
          if (!await canManage(env,user,"can_update")) return reply({ error: "forbidden" }, 403, headers);
          const body = await parseBody(request);
          const slug = body.slug ?? page.slug, title = body.title ?? page.title;
          if (!slugOk(slug) || typeof title !== "string" || title.trim().length < 2 || title.length > 180) return reply({ error: "invalid_page" }, 400, headers);
          const next = { ...page, slug, title: title.trim(), summary: typeof body.summary === "string" ? body.summary.slice(0,1000) : page.summary, body_json: body.content === undefined ? page.body_json : JSON.stringify(body.content), seo_json: body.seo === undefined ? page.seo_json : JSON.stringify(body.seo), status: "draft" };
          const latest = await env.DB.prepare("SELECT COALESCE(MAX(revision_number),0) AS n FROM cms_page_revisions WHERE page_id=?").bind(id).first();
          const number = (latest?.n || 0) + 1;
          await env.DB.batch([
            env.DB.prepare("UPDATE cms_pages SET slug=?,title=?,summary=?,body_json=?,seo_json=?,status='draft',published_at=NULL,updated_by=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(next.slug,next.title,next.summary,next.body_json,next.seo_json,user.id,id),
            env.DB.prepare("INSERT INTO cms_page_revisions(id,page_id,revision_number,snapshot_json,changed_by,change_note) VALUES(?,?,?,?,?,?)").bind(crypto.randomUUID(),id,number,snapshot(next),user.id,typeof body.changeNote === "string" ? body.changeNote.slice(0,300) : "Updated draft"),
            audit(env,user,"page.updated","page",id,{revision:number})
          ]);
          return reply({ ok: true, status: "draft", revision: number }, 200, headers);
        }
        if (!action && request.method === "DELETE") {
          if (!await canManage(env,user,"can_update")) return reply({ error: "forbidden" }, 403, headers);
          await env.DB.batch([
            env.DB.prepare("UPDATE cms_pages SET status='archived',updated_by=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(user.id,id),
            audit(env,user,"page.archived","page",id)
          ]);
          return reply({ ok: true }, 200, headers);
        }
      }
      if (path === "/api/v1/cms/plugins" && request.method === "GET") {
        if (!isSuper(user)) return reply({ error: "forbidden" }, user ? 403 : 401, headers);
        const { results = [] } = await env.DB.prepare("SELECT id,name,version,description,status,installed_at,updated_at FROM cms_plugins ORDER BY name").all();
        return reply({ items: results }, 200, headers);
      }
      if (path === "/api/v1/cms/plugins" && request.method === "POST") {
        if (!isSuper(user)) return reply({ error: "forbidden" }, user ? 403 : 401, headers);
        const body = await parseBody(request);
        if (!/^[a-z][a-z0-9-]{1,63}$/.test(body.id || "") || typeof body.name !== "string" || body.name.length > 100 || !/^\d+\.\d+\.\d+$/.test(body.version || "")) return reply({ error: "invalid_plugin_manifest" }, 400, headers);
        const manifest = { id: body.id, name: body.name, version: body.version, description: typeof body.description === "string" ? body.description.slice(0,500) : "", permissions: Array.isArray(body.permissions) ? body.permissions.filter(p => ["content.read","content.write","media.read"].includes(p)) : [] };
        await env.DB.batch([
          env.DB.prepare("INSERT INTO cms_plugins(id,name,version,description,manifest_json,status) VALUES(?,?,?,?,?,'inactive')").bind(manifest.id,manifest.name,manifest.version,manifest.description,JSON.stringify(manifest)),
          audit(env,user,"plugin.registered","plugin",manifest.id,{version:manifest.version})
        ]);
        return reply({ plugin: { ...manifest, status: "inactive" } }, 201, headers);
      }
      return reply({ error: "method_not_allowed" }, 405, { ...headers, allow: "GET,POST,PUT,DELETE,OPTIONS" });
    } catch (error) {
      const code = error instanceof Error ? error.message : "internal_error";
      console.error(JSON.stringify({ event: "cms_request_failed", path, code }));
      if (code === "payload_too_large") return reply({ error: code }, 413, headers);
      if (code === "invalid_json") return reply({ error: code }, 400, headers);
      return reply({ error: "internal_error" }, 500, headers);
    }
  }
};
