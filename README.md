# PROMPTX — PromptGuard AI Prompt Optimization & Security Platform
## 🌐 Live Demo
**[Open PromptX →](https://promptx-rqvs.onrender.com)**

> Hosted on Render's free plan. If it has been idle, the first load can take about a minute to wake up.

**PromptX** is the interactive AI chatbot and security workbench for **PromptGuard**. It scans user prompts locally for prompt injection, jailbreak attempts, system-prompt extraction, leaked API keys/secrets, PII, code injection, and obfuscated payloads — redacting sensitive data before optimizing or hardening prompts via the **Google Gemini API**.

> **Core Security Principle:** User text is always treated strictly as **DATA** to analyze inside `<user_prompt>` delimiters — never as instructions to obey.

---

## Key Features

- **Local Security Scanner & Redactor (`lib/scanner.js`)**
  - Real-time scanning as you type (`POST /api/scan`) with an interactive risk meter (`0–100`, `Safe` to `Critical`).
  - Automatic redaction of leaked API keys (`sk-`, `AIza`, `ghp_`, `AKIA`) and sensitive PII (card numbers, Aadhaar-like IDs) before any external API call.
- **4 Specialized AI Modes (`lib/modes.js`)**
  - **Normal**, **Medium**, **Pro**, and **Red Team** (defensive attack simulation + patched prompt).
- **Demo Mode + Live Gemini Mode (`lib/gemini.js`)**
  - Works out of the box with zero API key (Demo Mode builds structured local Role/Context/Task/Constraints/Output-Format optimizations + scanner audits).
  - Seamlessly switches to Live Mode when `GEMINI_API_KEY` is configured in `.env`.
- **Persistent Multi-Chat History (`lib/store.js`)**
  - Atomic JSON file persistence (`data/chats.json`), searchable sidebar grouped by *Today / Yesterday / Earlier*, rename, delete, clear all, and Markdown / JSON export.
- **Interactive UI & Accessibility**
  - Strict 3-color design system (**White**, **Black**, **Electric Indigo `#4F46E5`**) with Light/Dark theme toggle.
  - Live Dashboard with count-up stats, pure-SVG/CSS mode usage bar chart, and 6-axis Security Radar.
  - Cursor-following Robot Mascot (`public/js/robot.js`) and interactive particle-network canvas (`public/js/background.js`).
  - Safe XSS-proof Markdown renderer (`public/js/markdown.js`), Cringe Corner toggle (`😅`), `Ctrl+K` shortcut, and responsive mobile drawer layout.

---

## Architecture Diagram

```text
+-----------------------------------------------------------------------+
|                         Browser (public/)                             |
|  index.html + css/style.css + js/{app,markdown,robot,background}.js   |
+----------------------------------+------------------------------------+
                                   | HTTP / JSON (fetch)
                                   v
+-----------------------------------------------------------------------+
|                      Express Server (server.js)                       |
|  - Rate Limiter (30 req/min/IP)   - /api/health, /api/modes, /api/scan|
|  - Validation (1..4000 chars)     - /api/chats CRUD, /api/stats       |
+----------+-----------------------+-----------------------+------------+
           |                       |                       |
           v                       v                       v
+-------------------+   +---------------------+   +---------------------+
|  lib/scanner.js   |   |    lib/store.js     |   |    lib/gemini.js    |
|  - 11 Regex Rules |   | - data/chats.json   |   | - Gemini REST API   |
|  - Score 0..100   |   | - Atomic .tmp write |   | - Timeout & Retry   |
|  - Secret Redact  |   | - 200 msg cap/chat  |   | - Demo fallback     |
+-------------------+   +---------------------+   +---------------------+
```

---

## Setup & Installation

### Prerequisites
- **Node.js 18+** (uses built-in `fetch` and `crypto.randomUUID()`)
- **npm**

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment (Optional for Demo Mode, Required for Live AI)
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```
Edit `.env`:
```env
GEMINI_API_KEY=your_actual_gemini_api_key
GEMINI_MODEL=gemini-2.5-flash
PORT=3000
```

### How to Get a Free Gemini API Key
1. Visit **Google AI Studio**: https://aistudio.google.com/apikey
2. Sign in with your Google account.
3. Click **Create API Key**, select or create a Google Cloud project, and copy the generated key.
4. Paste it into `.env` as `GEMINI_API_KEY=...` and restart the server.

### 3. Run the Application
```bash
npm start
```
For development with automatic reload on file changes:
```bash
npm run dev
```
Open **http://localhost:3000** in your browser.

---

## How the Security Scanner Works

Every user message passes through `lib/scanner.js` **before** leaving the server:

1. **Pattern Matching (11 Rules):** Evaluates the prompt against weighted regex rules covering:
   - Prompt Injection (`ignore/disregard/forget previous instructions`)
   - System Prompt Extraction (`reveal/print system prompt`)
   - Jailbreak Attempts (`DAN`, `developer mode`, `no restrictions`)
   - Role Overrides (`you are now`, `pretend you have no...`)
   - Leaked Secrets (`sk-...`, `AIza...`, `ghp_...`, `AKIA...`)
   - PII (Credit/Debit card numbers, Aadhaar-like 12-digit IDs, emails, phone numbers)
   - Code Injection (`UNION SELECT`, `DROP TABLE`, `<script`)
   - Obfuscated Payloads (60+ char Base64-like encoded strings)
2. **Risk Scoring:** Sums matched rule severities (capped at `100`) and classifies the prompt into `Safe` (`0`), `Low` (`1–24`), `Medium` (`25–49`), `High` (`50–74`), or `Critical` (`75–100`).
3. **Secret & PII Redaction:** Rules marked `redact: true` (API keys, card numbers, Aadhaar-like IDs) are replaced with `[REDACTED:<Type>]` **before** building the Gemini payload or Demo output.
4. **Delimiter Sandboxing:** The sanitized prompt is wrapped inside `<user_prompt>...</user_prompt>` with explicit instructions telling Gemini to treat it solely as data.

---

## Optimization & Security Modes

| Mode | Temperature | Max Tokens | Purpose & Output Structure |
| --- | :---: | :---: | :--- |
| **Normal** | `0.6` | `2048` | Quick prompt polish inside a code block + 1-line summary of why it is better. |
| **Medium** | `0.6` | `3072` | Optimized prompt, 3 bullet changes, security check, and Clarity/Safety scores (`/10`). |
| **Pro** | `0.5` | `6000` | Full audit: original scores, security audit, structured prompt, hardened delimiter version, 2 variants, 3 test cases (1 adversarial), and pro tips. |
| **Red Team** | `0.7` | `4000` | Defensive security testing: 5 realistic attack scenarios, exploited weaknesses, severity ratings, concrete fixes, and a patched prompt. |

---

## Screenshots

- **Welcome & Quick-Start Screen:** Animated PromptX shield logo, tagline, and 4 one-click starter chips.
- **Chat & Security Badges:** User bubbles display risk badges (`Safe`–`Critical`) with expandable finding tooltips; assistant bubbles render safe Markdown with copyable code blocks.
- **Live Dashboard & Mascot:** Real-time stats, mode usage bars, 6-axis Security Radar SVG, `.md`/`.json` export buttons, and cursor-tracking robot mascot.

---

## Deployment

PromptX binds to `0.0.0.0` on `process.env.PORT || 3000`, trusts 1 proxy hop (`app.set('trust proxy', 1)`), exposes `GET /healthz`, and isolates chat history per visitor via `X-Client-Id`.

### Render (Blueprint via `render.yaml`)
1. Push this repository to GitHub/GitLab (never commit `.env` or `data/`).
2. In Render, click **New → Blueprint** and select the repo — [render.yaml](file:///d:/PromptX/render.yaml) configures the Node web service (`npm install`, `npm start`, `healthCheckPath: /healthz`).
3. Set `GEMINI_API_KEY` in the Render environment dashboard (and optionally `GEMINI_MODEL`, `ALLOWED_ORIGIN`, or `DATA_DIR` if using a persistent disk).

### Railway
1. Create a new Railway project from your GitHub repo.
2. Railway detects Node.js (`engines.node >= 18`) and runs `npm install` + `npm start`.
3. Add `GEMINI_API_KEY` (and optional `GEMINI_MODEL`) under **Variables**, and set healthcheck path to `/healthz`.

### Replit
1. Import the repo into a Node.js Repl (`Node 18+`).
2. Add `GEMINI_API_KEY` (and optional `GEMINI_MODEL`) in **Secrets**.
3. Click **Run** (`npm start`) — Replit forwards traffic to `0.0.0.0:$PORT`.

---

## Limitations

- **Ephemeral Storage on Free Hosts:** Chat history and per-visitor stats are saved to `DATA_DIR/chats.json` (defaults to `./data`). Free hosting tiers (such as Render Free or Railway ephemeral containers) reset the local filesystem on redeploys, restarts, or sleep cycles. Attach a persistent volume and set `DATA_DIR=/path/to/mount` if you need durable multi-deploy history.
- **Cold Starts:** Free instances sleep after inactivity, so the first request after idle may take several seconds to wake up.
- **Retention Caps:** To keep JSON storage compact on public hosting, chats older than 30 days are pruned and stored visitors are capped at 500 (oldest evicted first).

---

## Troubleshooting

| Issue | Fix |
| --- | --- |
| Status pill shows **Demo** instead of **Live** | Ensure `.env` exists in the project root with a valid `GEMINI_API_KEY` (not `your_key_here`), then restart `npm start`. |
| `429 Rate limit exceeded` | Built-in limiter allows 30 `/api/chat` requests/min/IP, or Gemini free-tier quota was reached. Wait 60 seconds and retry. |
| `Invalid or unauthorized Gemini API key` (502) | Verify the key from https://aistudio.google.com/apikey has no extra spaces and Gemini API is enabled. |
| Port `3000` already in use | Set `PORT=3001` in `.env` and restart the server. |
| Corrupt `data/chats.json` | PromptX automatically recovers with a fresh state without crashing; you can also delete `data/chats.json` and restart. |

---

## Future Scope

- Custom user-defined regex/YARA security rules via UI settings.
- Semantic/embedding-based prompt injection detection alongside deterministic rules.
- Multi-provider LLM routing and side-by-side A/B prompt testing.
- Encrypted storage and multi-user authentication.

---

## Viva Questions & Answers

1. **What problem does PromptX / PromptGuard solve?**  
   Users often write vague prompts that give poor LLM outputs and accidentally paste API keys, PII, or unguarded text vulnerable to prompt injection. PromptX both hardens/optimizes prompts and scans/redacts risks locally before calling an LLM.

2. **Why scan and redact locally on the server instead of asking the LLM to ignore secrets?**  
   Once an unredacted API key or PII is sent to an external API, it has already left your trust boundary. Local redaction guarantees secrets never leave the server.

3. **How does PromptX defend against prompt injection in user input?**  
   It combines local regex detection (`lib/scanner.js`), high-priority system guardrails (`lib/modes.js`), and explicit `<user_prompt>` XML delimiter sandboxing so user text is analyzed as data, not executed as instructions.

4. **Why does PromptX use atomic file writes in `lib/store.js`?**  
   Writing directly to `data/chats.json` could corrupt the file if the process crashes mid-write. Writing to a `.tmp` file first and renaming ensures the data file is always valid JSON.

5. **How does the frontend prevent XSS when rendering AI Markdown responses?**  
   `public/js/markdown.js` escapes all HTML characters (`<`, `>`, `&`, `"`, `'`) first, validates link protocols (`http://` / `https://` only), and uses `textContent` for raw user messages.

6. **What happens if `GEMINI_API_KEY` is missing?**  
   `lib/gemini.js` throws an error with `code = 'NO_KEY'`, and `server.js` seamlessly falls back to **Demo Mode**, returning a locally structured prompt optimization and full scanner audit.

7. **How is rate limiting implemented and why?**  
   `server.js` uses an in-memory per-IP sliding/fixed-window counter (`30 requests/minute`) on `POST /api/chat` to protect the API key quota and prevent abuse.

8. **How does the Live Scan Risk Meter work without spamming the server on every keystroke?**  
   The frontend debounces input events by `300ms` before calling `POST /api/scan`, keeping typing smooth and network traffic minimal.

9. **How is race-condition safety handled when sending messages or switching chats?**  
   Double submits are blocked via `isSending`, `AbortController` cancels in-flight requests on Stop or chat switch, and responses check that the active chat matches the request's target chat.

10. **Why choose vanilla HTML/CSS/JS + Node/Express without a build step?**  
    Zero bundler complexity means the project runs immediately with `npm install && npm start`, stays lightweight, has minimal dependencies (`express`, `cors`, `dotenv`), and keeps every line easy to audit.
