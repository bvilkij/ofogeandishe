# Mirahmad Agent v2

A separate, private-by-default Cloudflare Agents SDK application for the personal assistant "دستیار میر‌احمد".

## Implemented in this branch

- Cloudflare `AIChatAgent` on SQLite-backed Durable Objects.
- Workers AI model: `@cf/zai-org/glm-4.7-flash`.
- Persisted conversations and resumable streaming supplied by `@cloudflare/ai-chat`.
- Persistent project memory and action-proposal audit tables in the Agent's SQLite database.
- Human-in-the-loop approval for recording an administrative action plan.
- React chat UI with RTL Persian layout and PWA manifest.
- Cloudflare Access JWT validation, including audience, issuer and owner-email allowlisting.
- No production domain, DNS, existing Worker, CMS, or production database is changed by this branch.

## Security prerequisites before deployment

Set these Worker variables/secrets in the new Cloudflare account:

- `CF_ACCESS_TEAM_DOMAIN` — Access team issuer, for example `https://<team>.cloudflareaccess.com`.
- `CF_ACCESS_AUD` — the Access application's AUD tag (secret).
- `OWNER_EMAIL` — the single owner email permitted by this initial build.

Create a Cloudflare Access application for the eventual hostname and allow only the owner's identity. The Worker independently validates the Access JWT and rejects all requests if the required configuration is missing or invalid.

The health endpoint is deliberately informational only. The agent routes and UI require a valid owner Access JWT.

## Install and build

```bash
npm install
npm run typecheck
npm run build
```

## Deploy

Use the Cloudflare account ID for the new assistant account and a dedicated API token with only the required Workers Script, Durable Objects, Workers AI, and account-level deployment permissions. Store the token in GitHub Actions secrets; never commit it.

```bash
npx wrangler deploy
```

The Wrangler configuration sets `workers_dev: false` and defines no custom routes. It cannot become publicly reachable on a workers.dev hostname or take over the association website by accident.

## Current execution boundary

This initial secure base provides persistent chat, durable project notes, and approval-recorded action plans. It does **not** yet execute Cloudflare, GitHub, CMS, DNS, database, or filesystem mutations. Those connectors must be added as individually scoped server-side tools, with server-enforced approvals, audit records, and rollback plans. Approving a plan in this version records the plan; it is not represented as a completed change.

## Supabase foundation

The dedicated Supabase organization is on the Free tier. Its active project is currently named `foq-andis` (project ref `xoqxnqvjcwmyuagcuyxv`), in `us-east-2`. The project is healthy.

The following owner-scoped Postgres tables have been created and verified in that project:

- `public.agent_project_memory`
- `public.agent_action_proposals`
- `public.agent_audit`

Row Level Security is enabled on all three tables, with policies restricting rows to the authenticated owner. The security advisor returned no findings at the time of setup. The reproducible schema is recorded in `supabase/migrations/202612130001_agent_core.sql`.

**Important:** The current Worker code has not yet been switched from its Durable Object SQLite memory to these Supabase tables. Supabase Auth is also not yet wired into the web UI or Worker. The existing Worker still expects Cloudflare Access, which is not enabled in the connected Cloudflare accounts. Do not treat the Supabase foundation as a completed end-to-end integration or deploy-ready authentication system.

## Next integration stages

1. Pin dependency versions and add a lockfile after the first clean CI build.
2. Add scoped Cloudflare and GitHub connector adapters using secrets stored only in Worker secret bindings.
3. Add durable Workflows for multi-step operations and retryable deployments.
4. Add specialized sub-agents (research, repository/code, Cloudflare/site operations) with isolated state.
5. Add Code Mode and browser automation only behind strict tool allowlists and approval gates.
6. Add operational tests, rate limits, retention controls, backup/export and owner-only audit review.
