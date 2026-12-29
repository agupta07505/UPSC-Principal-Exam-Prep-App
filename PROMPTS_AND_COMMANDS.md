# UPSC Principal Exam (09 Jan 2027) — Prompt Commands Guide

Whenever you upload or paste reference material (PDF, DOCX, notes, rules, circulars) in chat with one of the commands below, generate a verified, bilingual (English + Hindi) question notebook saved directly into `src/data/papers/<slug>.json`.

Because this app uses Vite auto-discovery (`import.meta.glob`), **any valid `.json` file placed inside `src/data/papers/` automatically appears as a Notebook on the Goodnotes-style homepage!** You can also import the JSON anytime using **`+ New → Import JSON`** in the browser.

## Available Commands

| Command | Output | Best For |
| --- | --- | --- |
| `/create-100q` | 100 deep bilingual MCQs (+3 / −1, 100 min) | Revising a complete uploaded book, chapter, or rulebook |
| `/create-50q` | 50 high-yield bilingual MCQs | Shorter circulars, Office Memorandums (OMs), single Acts |
| `/create-120q-crt` | 120 MCQs simulating Advt. No. 51/2026 (300 marks, 2 hrs, +2.5 / −0.83) | Full dress-rehearsal mock test across all 8 syllabus heads |
| `/verify-rules` | Fact-check audit + 25 amendment-focused MCQs | Verifying GFR, CCS Leave/CCA/Conduct, NEP, RTE, RTI against latest OMs |
| `/revise-deep` | 20 fresh trap-detector MCQs from exported Mistakes | Turning weak areas into strengths |

## Required Exam Accuracy Rules
1. Verify every monetary limit, date, timeline, rule number, and amendment against latest official circulars (for example, DoE OM `F.1/3/2024-PPD` dated 10 July 2024 for GFR 2017).
2. Double-check every arithmetic / reasoning answer independently before writing the JSON.
3. Always provide `stemHi`, `options[].textHi`, and `explanationHi` for authentic bilingual UPSC Principal preparation.
4. Always include `explanation`, `wrongOptionsNote`, `sourceCitation`, and a 1-line `revisionTip`.

## Valid JSON Schema
```json
{
  "title": "GFR 2017 Complete Revision (100 Qs)",
  "subtitle": "Source: DoE Compendium + OM F.1/3/2024-PPD",
  "sourceMaterialName": "GFR_2017_Updated.pdf",
  "coverStyle": "minimal-blue",
  "examConfig": {
    "durationMinutes": 100,
    "marksPerQuestion": 3,
    "negativeFraction": 0.333333,
    "bilingual": true
  },
  "questions": [
    {
      "id": "gfr-q1",
      "number": 1,
      "category": "management-finance",
      "subtopic": "GFR Rule 155",
      "type": "single",
      "difficulty": "medium",
      "stem": "Question text in English...",
      "stemHi": "प्रश्न हिंदी में...",
      "options": [
        { "id": "A", "text": "...", "textHi": "..." },
        { "id": "B", "text": "...", "textHi": "..." },
        { "id": "C", "text": "...", "textHi": "..." },
        { "id": "D", "text": "...", "textHi": "..." }
      ],
      "correctOptionId": "B",
      "explanation": "Step-by-step verified explanation...",
      "explanationHi": "संक्षिप्त हिंदी व्याख्या...",
      "wrongOptionsNote": "Why A, C, and D are incorrect...",
      "sourceCitation": "GFR 2017, Rule 155 (OM F.1/3/2024-PPD, 10 Jul 2024)",
      "verifiedDate": "2026-12-29",
      "tags": ["gfr", "lpc", "high-yield"],
      "highYield": true,
      "revisionTip": "1-line quick recall tip..."
    }
  ]
}
```

Valid `category` values:
`educational-policies`, `management-finance`, `office-procedure`, `pedagogy-evaluation`, `digital-literacy`, `gk-current`, `reasoning-quant`, `languages`
