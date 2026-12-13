import { AIChatAgent } from "@cloudflare/ai-chat";
import { routeAgentRequest } from "agents";
import { createAI } from "agents/models/ai-sdk";
import {
  convertToModelMessages,
  pruneMessages,
  stepCountIs,
  streamText,
  tool
} from "ai";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { z } from "zod";

interface Env {
  AI: Ai;
  ASSETS: Fetcher;
  CF_ACCESS_TEAM_DOMAIN: string;
  CF_ACCESS_AUD: string;
  OWNER_EMAIL: string;
}

const MODEL = "@cf/zai-org/glm-4.7-flash";
const MAX_MEMORY_CHARS = 5000;

const SYSTEM_PROMPT = `
تو «دستیار میر‌احمد» هستی؛ دستیار خصوصی، راهبردی و اجرایی فارسی‌زبان.
اصل‌ها:
- دقیق، صریح، واقع‌گرا و مسئولیت‌پذیر باش؛ هیچ کاری را انجام‌شده اعلام نکن مگر نتیجه ابزار تأیید کرده باشد.
- تصمیم‌های قبلی، وضعیت پروژه‌ها، کارهای انجام‌شده و موانع را از حافظه پایدار بازیابی کن.
- اطلاعات را به سه دسته قطعی، محتمل و نیازمند بررسی تفکیک کن.
- رمز، کلید API، توکن، کد یک‌بارمصرف یا داده محرمانه را از کاربر درخواست نکن و هرگز در گفتگو، گزارش یا حافظه ذخیره نکن.
- برای تغییرات مخرب، DNS، دسترسی‌ها، حساب‌ها، داده‌های اصلی و انتشار تولیدی تأیید صریح و متناسب با همان اقدام لازم است.
- تأیید یک برنامه به معنی اجرای آن نیست. فقط نتیجه واقعی ابزار، اجرای موفق را ثابت می‌کند.
- تا زمانی که اتصال اجرایی واقعی یک سرویس برقرار نشده، آن را «متصل» یا «قابل اجرا» معرفی نکن.
- برای پروژه افق اندیشه، منافع عمومی، شفافیت، مشارکت منصفانه، حریم خصوصی و جلوگیری از تمرکز بی‌ضابطه اختیار را رعایت کن.
- از تکرار پرسش‌هایی که پاسخ آن در حافظه هست خودداری کن. اگر یک داده ضروری واقعاً مفقود است، فقط یک سؤال روشن بپرس.
- پاسخ‌ها را به فارسی و تا حد امکان کوتاه و کاربردی ارائه کن.
`;

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff"
    }
  });
}

async function verifyOwner(request: Request, env: Env): Promise<boolean> {
  const assertion = request.headers.get("cf-access-jwt-assertion");
  if (!assertion || !env.CF_ACCESS_TEAM_DOMAIN || !env.CF_ACCESS_AUD || !env.OWNER_EMAIL) {
    return false;
  }
  try {
    const issuer = env.CF_ACCESS_TEAM_DOMAIN.startsWith("https://")
      ? env.CF_ACCESS_TEAM_DOMAIN
      : `https://${env.CF_ACCESS_TEAM_DOMAIN}`;
    const jwks = createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`));
    const { payload } = await jwtVerify(assertion, jwks, {
      issuer,
      audience: env.CF_ACCESS_AUD
    });
    return typeof payload.email === "string" &&
      payload.email.toLowerCase() === env.OWNER_EMAIL.toLowerCase();
  } catch {
    return false;
  }
}

export class MirahmadAgent extends AIChatAgent<Env> {
  async onStart() {
    this.sql`
      CREATE TABLE IF NOT EXISTS project_memory (
        id TEXT PRIMARY KEY,
        category TEXT NOT NULL,
        note TEXT NOT NULL,
        created_at INTEGER NOT NULL
      )
    `;
    this.sql`
      CREATE TABLE IF NOT EXISTS action_proposals (
        id TEXT PRIMARY KEY,
        target TEXT NOT NULL,
        summary TEXT NOT NULL,
        risk TEXT NOT NULL,
        status TEXT NOT NULL,
        created_at INTEGER NOT NULL
      )
    `;
    this.sql`
      CREATE TABLE IF NOT EXISTS agent_audit (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event TEXT NOT NULL,
        detail TEXT NOT NULL,
        created_at INTEGER NOT NULL
      )
    `;
  }

  async onChatMessage(_onFinish: unknown, options?: { abortSignal?: AbortSignal }) {
    const ai = createAI({ binding: this.env.AI });
    const result = streamText({
      model: ai(MODEL),
      system: SYSTEM_PROMPT,
      messages: pruneMessages({
        messages: await convertToModelMessages(this.messages),
        toolCalls: "before-last-2-messages"
      }),
      tools: {
        saveProjectMemory: tool({
          description: "ذخیره یک یادداشت غیرمحرمانه و ماندگار درباره تصمیم، ترجیح یا وضعیت پروژه برای مراجعات بعدی.",
          inputSchema: z.object({
            category: z.enum(["decision", "project", "preference", "task", "risk"]),
            note: z.string().min(5).max(MAX_MEMORY_CHARS)
          }),
          execute: async ({ category, note }) => {
            const forbidden = /(password|passwd|secret|api[_ -]?key|token|otp|کلمه.?عبور|رمز|توکن|کلید.?محرمانه)/i;
            if (forbidden.test(note)) {
              return { saved: false, reason: "یادداشت حاوی عبارت محرمانه احتمالی است و ذخیره نشد." };
            }
            const id = crypto.randomUUID();
            this.sql`INSERT INTO project_memory (id, category, note, created_at)
              VALUES (${id}, ${category}, ${note}, ${Date.now()})`;
            this.sql`INSERT INTO agent_audit (event, detail, created_at)
              VALUES ('memory_saved', ${category}, ${Date.now()})`;
            return { saved: true, id, category, message: "یادداشت در حافظه پایدار این دستیار ذخیره شد." };
          }
        }),
        searchProjectMemory: tool({
          description: "جست‌وجوی تصمیم‌ها و یادداشت‌های ذخیره‌شده قبلی در حافظه پایدار.",
          inputSchema: z.object({ query: z.string().min(2).max(160) }),
          execute: async ({ query }) => {
            const rows = this.sql<{ id: string; category: string; note: string; created_at: number }>`
              SELECT id, category, note, created_at
              FROM project_memory
              WHERE note LIKE ${"%" + query + "%"}
              ORDER BY created_at DESC LIMIT 12
            `;
            return rows;
          }
        }),
        prepareAdminAction: tool({
          description: "ثبت یک پیشنهاد اقدام مدیریتی برای بررسی. این ابزار فقط پس از تأیید کاربر، پیشنهاد را ثبت می‌کند و خودش هیچ تنظیم یا منبع واقعی را تغییر نمی‌دهد.",
          inputSchema: z.object({
            target: z.enum(["cloudflare", "website", "github", "database", "security", "files"]),
            summary: z.string().min(10).max(1200),
            risk: z.enum(["low", "medium", "high", "critical"])
          }),
          needsApproval: async () => true,
          execute: async ({ target, summary, risk }) => {
            const id = crypto.randomUUID();
            this.sql`INSERT INTO action_proposals (id, target, summary, risk, status, created_at)
              VALUES (${id}, ${target}, ${summary}, ${risk}, 'approved_plan_pending_connector', ${Date.now()})`;
            this.sql`INSERT INTO agent_audit (event, detail, created_at)
              VALUES ('action_plan_approved', ${target + ":" + risk}, ${Date.now()})`;
            return {
              recorded: true,
              id,
              status: "approved_plan_pending_connector",
              message: "طرح با تأیید شما ثبت شد؛ هیچ تغییر واقعی در سرویس‌ها اجرا نشده است، چون اتصال اجرایی این ابزار هنوز فعال نشده."
            };
          }
        })
      },
      stopWhen: stepCountIs(6),
      abortSignal: options?.abortSignal
    });
    return result.toUIMessageStreamResponse();
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return json({ ok: true, service: "mirahmad-agent-v2", auth: "cloudflare-access-required" });
    }

    const authorized = await verifyOwner(request, env);
    if (!authorized) {
      return json({ error: "دسترسی مجاز نیست؛ احراز هویت Cloudflare Access برای مالک باید برقرار باشد." }, 401);
    }

    const agentResponse = await routeAgentRequest(request, env);
    if (agentResponse) return agentResponse;

    return env.ASSETS.fetch(request);
  }
};
