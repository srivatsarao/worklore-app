# Worklore

**Remember what you actually achieved.**

Worklore is a guided interview that helps you recover the results, decisions and story behind a past project, then turns your own answers into resume bullets. It never invents a number.

Live: **https://worklore.vercel.app**

---

## The problem

When it's time to update a resume, most people remember the project but not the proof: the numbers, the decisions, why it mattered. Asking a chatbot to "write my bullets" doesn't help with that. It polishes what you bring and suggests adding a number "if you have one", but it can't help you recover what you've forgotten.

## How it works

1. **Set up a project.** Name it, add your role, and optionally paste an old resume line. List any client or company names you need to keep private.
2. **Answer one question at a time.** Worklore asks about the goal, the problem, your role, your decisions, what you did and the result. Weak answers get a specific follow-up. "Not sure", "Rough idea" and "Skip" are always available, and you can type or speak.
3. **Watch your story fill in.** A live *Story strength* panel shows which parts are covered, rough or still missing.
4. **Review three bullets.** Result, decision and ownership bullets are written from your answers, with a before-and-after view against your old resume line.
5. **Save it.** Sign in to keep your projects and come back to them.

## Guardrails (checked in code, not just prompted)

Every AI-written bullet is validated before it's shown:

- **Numbers must trace back** to something you said. An unsupported number rejects the bullet.
- **No inflated roles.** Words like "led" or "managed" are allowed only if they appear in your own answers or resume line.
- **Hidden names stay hidden.** Names you list are replaced before anything is saved or sent to the AI.
- **No fragments.** Bullets under five words are discarded.
- **Estimates stay labelled.** Approximate numbers carry an "(estimate)" tag.
- **Nothing lost.** Facts from your pasted resume line about the same project carry into the bullets, and anything missing is flagged for you to add.

If the AI is slow or unavailable, Worklore falls back to built-in follow-up questions and bullets, so the interview never dead-ends.

## Privacy

- Hidden names are replaced in the browser before answers reach the AI or the database.
- Saved projects are protected by row-level security: each user can read only their own rows.
- The AI key lives only on the server; the browser never sees it.
- Analytics (PostHog, EU region) record events, not what you type.
- Voice input uses the browser's built-in speech recognition (in Chrome, processed by Google). Worklore receives only the text.

## Built with

| Layer | Tool |
| --- | --- |
| Front end | React, TypeScript, Vite, Tailwind CSS |
| AI | Google Gemini, called from Vercel serverless functions (`/api`) |
| Accounts and storage | Supabase (email sign-in, Postgres with row-level security) |
| Hosting | Vercel |
| Analytics and surveys | PostHog (EU), proxied through `/ingest` |

The API routes are POST-only, check that requests come from the same site, cap input sizes and rate-limit per instance.

## Run it locally

```bash
npm install
cp .env.example .env   # then fill in the values
npm run dev            # http://localhost:3000
```

| Variable | Where it's used |
| --- | --- |
| `GEMINI_API_KEY` | Server only. Never prefix it with `VITE_`. |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Browser (safe to expose; protected by row-level security) |
| `VITE_POSTHOG_KEY` | Browser, optional |

Set up the database by running `supabase/schema.sql` in your Supabase project's SQL editor.

## Project structure

```
api/                 Serverless functions: interview follow-ups, bullet generation, bullet rewrites
api/_lib/            Gemini client, prompts and request security
src/components/      Screens: home, setup, interview, review, experiences
src/utils/           Interview engine, guardrails, name hiding, storage
src/lib/             Analytics, Supabase client, speech input
supabase/schema.sql  Tables and row-level security policies
```
