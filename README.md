# PrepNotes — UPSC Principal Exam Prep App

A clean, minimal, responsive web app inspired by Goodnotes for preparing for the **UPSC Principal & Vice-Principal Combined Recruitment Test (09 Jan 2027, Special Advt. No. 51/2026)**.

## Features
- **Notebook & Folder Homepage**: Pure white minimal layout with portrait paper notebooks, pastel topic folders, search, sort, starring, and mobile responsiveness.
- **Practice & Real Exam Modes**:
  - Student name stored for every exam, scorecard, and printable report.
  - Bilingual **English + Hindi** support (`EN+HI`, `EN`, `HI`).
  - **Practice Mode**: Instant checking with detailed solution, Hindi explanation, *Why other options are wrong*, *Quick Recall* tip, source citation, and personal notes.
  - **Real Exam Mode**: Countdown timer, Question Palette drawer, Mark for Review, Clear Response, auto-save/resume, keyboard shortcuts (`A–D`, `←`/`→`, `S`).
  - Exact **−⅓ negative marking** calculation (e.g., `120 Qs × 2.5 = 300 Marks, −0.83` or `100 Qs × 3 = 300 Marks, −1`).
- **Saved Questions & Consolidated Mistakes Report**: Bookmark tricky questions with notes and view every wrong answer across all papers at one place, retry mistakes, mark mastered, or print a revision sheet.
- **Commands & Gemini API Integration**: Built-in `/create-100q`, `/create-50q`, `/create-120q-crt`, `/verify-rules`, and `/revise-deep` templates supporting:
  - **Direct Gemini API** (client-side PDF extraction via `pdfjs-dist` + batched generation with rate-limit cooldown & retry; API key stored locally in IndexedDB only).
  - **Jio Google AI Pro (Gemini App)** workflow — copy structured prompt into `gemini.google.com` and paste the validated JSON result right back into the app.
- **Auto-discovered Paper Files**: Any validated `.json` question paper placed in `src/data/papers/` automatically appears on the homepage. See [PROMPTS_AND_COMMANDS.md](./PROMPTS_AND_COMMANDS.md).

## Getting Started
```bash
npm install
npm run dev
```

## Build & Lint
```bash
npm run lint
npx tsc --noEmit
npm run build
```

## Tech Stack
React, TypeScript, Vite, Tailwind CSS v4, Dexie (IndexedDB), Recharts, Zod, Lucide Icons, `pdfjs-dist`, `@google/genai`.
