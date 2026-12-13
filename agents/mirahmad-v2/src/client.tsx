import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { getToolName, isToolUIPart } from "ai";
import { useAgent } from "agents/react";
import {
  getToolApproval,
  getToolPartState,
  getToolOutput,
  useAgentChat
} from "@cloudflare/ai-chat/react";
import "./style.css";

function App() {
  const [draft, setDraft] = useState("");
  const agent = useAgent({ agent: "MirahmadAgent", name: "owner-private" });
  const {
    messages,
    sendMessage,
    clearHistory,
    addToolApprovalResponse,
    status,
    isStreaming,
    isRecovering
  } = useAgentChat({ agent });

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || status !== "ready") return;
    sendMessage({ text });
    setDraft("");
  }

  return (
    <main className="shell">
      <header className="topbar">
        <div className="brand-mark">م</div>
        <div>
          <h1>دستیار میر‌احمد</h1>
          <p>محیط خصوصی مدیریت، پژوهش و اجرای پروژه‌ها</p>
        </div>
        <span className="secure">اتصال محافظت‌شده</span>
      </header>

      <section className="notice">
        این نسخه مستقل است. حافظه گفتگو پایدار است؛ اجرای تغییرات مدیریتی تا زمان اتصال ابزارهای مجاز، غیرفعال می‌ماند.
      </section>

      <section className="conversation" aria-live="polite">
        {messages.length === 0 && (
          <div className="welcome">
            <h2>از کجا ادامه بدهیم؟</h2>
            <p>می‌توانی درباره پروژه‌ها سؤال کنی، تصمیم‌ها را ثبت کنی یا یک اقدام مدیریتی را برای بررسی آماده کنی.</p>
          </div>
        )}
        {messages.map((message: { id: string; role: string; parts: Array<any> }) => (
          <article className={message.role === "user" ? "message user" : "message assistant"} key={message.id}>
            <div className="role">{message.role === "user" ? "شما" : "میر‌احمد"}</div>
            {message.parts.map((part: any, index: number) => {
              if (part.type === "text") return <p key={index}>{part.text}</p>;

              if (isToolUIPart(part) && getToolPartState(part) === "waiting-approval") {
                const approval = getToolApproval(part);
                if (!approval) return null;
                return (
                  <div className="approval" key={part.toolCallId}>
                    <strong>درخواست تأیید اقدام</strong>
                    <pre>{JSON.stringify(part.input, null, 2)}</pre>
                    <p>تأیید فقط ثبت این طرح را مجاز می‌کند؛ اجرای واقعی نیازمند اتصال ابزار اجرایی است.</p>
                    <div className="actions">
                      <button onClick={() => addToolApprovalResponse({ id: approval.id, approved: true })}>تأیید ثبت طرح</button>
                      <button className="secondary" onClick={() => addToolApprovalResponse({ id: approval.id, approved: false })}>رد</button>
                    </div>
                  </div>
                );
              }

              if (isToolUIPart(part) && getToolPartState(part) === "complete") {
                return <details className="tool-result" key={part.toolCallId}>
                  <summary>نتیجه ابزار: {getToolName(part)}</summary>
                  <pre>{JSON.stringify(getToolOutput(part), null, 2)}</pre>
                </details>;
              }
              return null;
            })}
          </article>
        ))}
      </section>

      <form className="composer" onSubmit={submit}>
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="پیام خود را بنویسید…"
          rows={2}
        />
        <button type="submit" disabled={!draft.trim() || status !== "ready"}>
          {isStreaming ? "در حال پاسخ…" : "ارسال"}
        </button>
      </form>
      <footer>
        <span>{isRecovering ? "بازیابی پاسخ ناتمام…" : isStreaming ? "در حال پردازش" : status === "error" ? "خطا در اتصال" : "آماده"}</span>
        <button className="clear" onClick={clearHistory} type="button">پاک‌کردن تاریخچه گفتگو</button>
      </footer>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode><App /></React.StrictMode>
);
