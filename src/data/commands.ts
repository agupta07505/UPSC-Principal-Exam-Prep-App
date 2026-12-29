export interface CommandTemplate {
  id: string;
  command: string;
  title: string;
  description: string;
  questionCount: number;
  recommendedFor: string;
  promptTemplate: string;
}

export const PAPER_JSON_SCHEMA_SUMMARY = `{
  "title": "string (clear notebook title)",
  "subtitle": "string (exam/source summary)",
  "sourceMaterialName": "string (uploaded filename or book name)",
  "examConfig": { "durationMinutes": 100, "marksPerQuestion": 3, "negativeFraction": 0.3333, "bilingual": true },
  "questions": [
    {
      "id": "q-1",
      "number": 1,
      "category": "educational-policies | management-finance | office-procedure | pedagogy-evaluation | digital-literacy | gk-current | reasoning-quant | languages",
      "subtopic": "string (exact rule/section)",
      "type": "single | statement | assertion-reason | match | scenario",
      "difficulty": "easy | medium | hard",
      "stem": "English question text",
      "stemHi": "Accurate Hindi translation of question stem",
      "options": [
        { "id": "A", "text": "Option A EN", "textHi": "Option A HI" },
        { "id": "B", "text": "Option B EN", "textHi": "Option B HI" },
        { "id": "C", "text": "Option C EN", "textHi": "Option C HI" },
        { "id": "D", "text": "Option D EN", "textHi": "Option D HI" }
      ],
      "correctOptionId": "A | B | C | D",
      "explanation": "Clear step-by-step verified solution with exact rule/section/calculation",
      "explanationHi": "Concise Hindi explanation",
      "wrongOptionsNote": "Why each of the other 3 options is wrong (helps avoid exam traps)",
      "sourceCitation": "Exact Act/Rule/OM/Page reference from the material",
      "tags": ["high-yield", "rule-number"],
      "highYield": true,
      "revisionTip": "1-line quick memory trick for last-day revision"
    }
  ]
}`;

export const COMMAND_TEMPLATES: CommandTemplate[] = [
  {
    id: 'create-100q',
    command: '/create-100q',
    title: 'Generate 100 Deep MCQs from Reference Material',
    description:
      'Turns one uploaded PDF, chapter, or note pack into a thorough 100-MCQ revision notebook covering every rule, threshold, exception, timeline, and high-probability UPSC trap.',
    questionCount: 100,
    recommendedFor: 'Full chapter / rulebook revision',
    promptTemplate: `/create-100q
Generate exactly 100 high-probability bilingual (English + Hindi) MCQs for the UPSC Principal & Vice-Principal Exam (09 Jan 2027, Advt. No. 51/2026) strictly from the attached reference material, while cross-checking latest government amendments/OMs where applicable.

Coverage & Rigor Rules:
1. Cover EVERY major section, numerical limit, date, timeline, authority, exception, and proviso in the source material so revising these 100 questions revises the entire document deeply.
2. Mix UPSC-style formats: ~50% direct conceptual/rule MCQs, ~25% multi-statement ("Which of the following are correct?"), ~15% assertion-reason / match-the-following, ~10% Principal scenario/application questions.
3. Make distractors realistic and tricky — never obvious throwaway options.
4. For EVERY question include:
   - Exact verified correct answer (double-check calculations and rules!)
   - Detailed explanation with section/rule/OM citation
   - Brief note on why the other 3 options are incorrect
   - Accurate Hindi translation (stemHi, options.textHi, explanationHi)
   - A 1-line revisionTip for fast pre-exam recall.
5. Output ONLY valid JSON matching the exact schema below (no markdown fences needed):
${PAPER_JSON_SCHEMA_SUMMARY}`,
  },
  {
    id: 'create-50q',
    command: '/create-50q',
    title: 'Generate 50 High-Yield MCQs',
    description:
      'Best for shorter handouts, circulars, Office Memorandums (OMs), or targeted syllabus sub-topics.',
    questionCount: 50,
    recommendedFor: 'Short notes, OMs, single acts',
    promptTemplate: `/create-50q
Generate exactly 50 high-yield bilingual (English + Hindi) MCQs for the UPSC Principal & Vice-Principal Exam (09 Jan 2027) from the attached reference material.

Prioritize numerical limits, statutory timelines, exceptions, authorities, and common confusion traps. Cross-check against the latest official amendments where applicable.
Provide verified explanations, wrong-option notes, exact rule citations, and 1-line revision tips.
Output ONLY valid JSON matching this schema:
${PAPER_JSON_SCHEMA_SUMMARY}`,
  },
  {
    id: 'create-120q-crt',
    command: '/create-120q-crt',
    title: 'Full UPSC Principal CRT Mock (120 Qs / 300 Marks)',
    description:
      'Simulates the exact 09 Jan 2027 Combined Recruitment Test (120 MCQs, 2 hrs, +2.5 / −0.83) across all 8 official syllabus heads.',
    questionCount: 120,
    recommendedFor: 'Full dress rehearsal',
    promptTemplate: `/create-120q-crt
Create a realistic full-length 120-MCQ mock test (300 Marks, 120 min, +2.5 / −0.83 negative marking) modeled strictly on UPSC Principal & Vice-Principal CRT (Advt. No. 51/2026, 09 Jan 2027) using the attached material and latest verified official rules.

Suggested distribution across all 8 heads:
- Educational Policies & Evaluation (20 Qs)
- Management & Financial Administration (20 Qs)
- Office Procedure & Service Rules (20 Qs)
- Pedagogy & Assessment (15 Qs)
- Digital Literacy & ICT (10 Qs)
- General Knowledge & Current Issues (15 Qs)
- Reasoning & Quantitative Aptitude (10 Qs)
- Hindi & English Language Skills (10 Qs)

Output ONLY valid JSON matching this schema (set examConfig durationMinutes=120, marksPerQuestion=2.5, negativeFraction=0.3333):
${PAPER_JSON_SCHEMA_SUMMARY}`,
  },
  {
    id: 'verify-rules',
    command: '/verify-rules',
    title: 'Fact-Check & Verify Amendments',
    description:
      'Use to audit an existing question paper or note PDF against latest Government of India amendments (GFR, CCS Leave/CCA/Conduct, NEP, RTE, RTI).',
    questionCount: 25,
    recommendedFor: 'Pre-exam accuracy audit',
    promptTemplate: `/verify-rules
Audit the attached material / question paper for the UPSC Principal Exam (09 Jan 2027).
1. Flag any outdated monetary limits, dates, OM references, or repealed rules (e.g., GFR 2017 OM F.1/3/2024-PPD dated 10 July 2024, CCS Leave/CCA amendments, latest NCERT/PARAKH/NIPUN guidelines).
2. Cite the exact official rule/OM number and date for every correction.
3. Produce 25 high-probability bilingual MCQs specifically testing amended or commonly confused rules in valid JSON matching this schema:
${PAPER_JSON_SCHEMA_SUMMARY}`,
  },
  {
    id: 'revise-deep',
    command: '/revise-deep',
    title: 'Targeted Mistake-Drill Revision Set',
    description:
      'Paste exported wrong questions (from Mistakes → Export) to generate fresh trap-detector questions on weak areas.',
    questionCount: 20,
    recommendedFor: 'Weak-topic turnaround',
    promptTemplate: `/revise-deep
Below are questions the student repeatedly got wrong during practice.
Do NOT repeat the exact same wording. Instead, generate 20 fresh, crisp bilingual (English + Hindi) MCQs that test the exact underlying concepts, adjacent exceptions, and contrasting rules so the student stops confusing them permanently.
Include clear side-by-side comparison notes inside explanation and a 1-line revisionTip for every question.
Output ONLY valid JSON matching this schema:
${PAPER_JSON_SCHEMA_SUMMARY}`,
  },
];

export function buildGeminiAppPrompt(
  title: string,
  count: number,
  sourceText: string,
  extraInstructions?: string
): string {
  return `You are a senior UPSC Principal & Vice-Principal Exam paper setter (Advt. No. 51/2026, Exam Date: 09 Jan 2027).
Create exactly ${count} high-probability, zero-error, bilingual (English + Hindi) MCQs from the reference material below so the student (a senior educator) can deeply revise every detail.

Paper Title: ${title}
${extraInstructions ? `Extra Focus: ${extraInstructions}\n` : ''}
Quality Requirements:
- Every fact, date, monetary limit, rule number, formula, and calculation must be 100% accurate and strictly consistent with the material and latest official Government of India rules.
- Mix single-best-answer, multi-statement, assertion-reason, match, and Principal scenario questions.
- Include realistic distractors, detailed explanation, wrongOptionsNote (why the other 3 options fail), exact sourceCitation, accurate Hindi translations (stemHi, options[].textHi, explanationHi), and a concise 1-line revisionTip.
- Return ONLY a single valid JSON object (no introductory commentary, no trailing text) matching this exact schema:
${PAPER_JSON_SCHEMA_SUMMARY}

Reference Material:
"""
${sourceText.trim() || '[Attach your PDF / paste reference material text here]'}
"""`;
}
