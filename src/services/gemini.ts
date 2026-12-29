import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import {
  QuestionSchema,
  type Question,
  type SyllabusCategory,
} from '../types/schema';
import { chunkReferenceText } from './pdfParser';

export interface GeminiModelInfo {
  name: string; // e.g., "gemini-3.8-flash" (stripped of "models/")
  displayName: string;
  description?: string;
}

const FALLBACK_MODELS: GeminiModelInfo[] = [
  { name: 'gemini-3.8-flash', displayName: 'Gemini 3.8 Flash (recommended)' },
  { name: 'gemini-4-hydrogen', displayName: 'Gemini 4 Hydrogen' },
  { name: 'gemini-2.5-flash', displayName: 'Gemini 2.5 Flash (legacy)' },
];

export async function listAvailableGeminiModels(
  apiKey: string
): Promise<GeminiModelInfo[]> {
  const trimmed = apiKey.trim();
  if (!trimmed) return FALLBACK_MODELS;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(trimmed)}`
  );
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(
      `API key verification failed (${res.status}). ${body.slice(0, 180)}`
    );
  }
  const data = (await res.json()) as {
    models?: Array<{
      name?: string;
      displayName?: string;
      description?: string;
      supportedGenerationMethods?: string[];
    }>;
  };

  const models = (data.models ?? [])
    .filter(
      (m) =>
        m.name &&
        (m.supportedGenerationMethods ?? []).includes('generateContent') &&
        m.name.includes('gemini')
    )
    .map((m) => ({
      name: (m.name ?? '').replace(/^models\//, ''),
      displayName: m.displayName || (m.name ?? '').replace(/^models\//, ''),
      description: m.description,
    }))
    // Prefer flash / hydrogen / fast text models first for Free Tier compatibility
    .sort((a, b) => {
      const score = (n: string) => {
        if (n.includes('flash') && !n.includes('image') && !n.includes('tts')) return 0;
        if (n.includes('hydrogen')) return 1;
        if (n.includes('pro')) return 2;
        return 3;
      };
      return score(a.name) - score(b.name) || b.name.localeCompare(a.name);
    });

  return models.length > 0 ? models : FALLBACK_MODELS;
}

const BatchResponseSchema = z.object({
  questions: z.array(QuestionSchema).min(1),
});

function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
    }
    throw new Error('Model returned invalid JSON format.');
  }
}

export interface GeneratePaperOptions {
  apiKey: string;
  model: string;
  title: string;
  referenceText: string;
  totalQuestions: number;
  batchSize: number;
  defaultCategory: SyllabusCategory;
  bilingual: boolean;
  extraInstructions?: string;
  signal?: AbortSignal;
  onProgress?: (info: {
    completed: number;
    target: number;
    batchIndex: number;
    totalBatches: number;
    status: string;
  }) => void;
}

export async function generateQuestionsWithGemini(
  opts: GeneratePaperOptions
): Promise<Question[]> {
  const ai = new GoogleGenAI({ apiKey: opts.apiKey.trim() });
  const batchSize = Math.max(5, Math.min(25, opts.batchSize || 20));
  const totalBatches = Math.ceil(opts.totalQuestions / batchSize);
  const chunks = chunkReferenceText(opts.referenceText, totalBatches);

  const collected: Question[] = [];
  const seenStems = new Set<string>();

  for (let b = 0; b < totalBatches; b++) {
    if (opts.signal?.aborted) {
      throw new Error('Generation cancelled by user.');
    }

    const remaining = opts.totalQuestions - collected.length;
    const countForBatch = Math.min(batchSize, remaining);
    const sourceSlice = chunks[Math.min(b, chunks.length - 1)];

    const startNum = collected.length + 1;
    const avoidSummary =
      collected.length > 0
        ? `Already covered subtopics (DO NOT duplicate): ${collected
            .slice(-30)
            .map((q) => q.subtopic || q.stem.slice(0, 45))
            .join('; ')}`
        : '';

    opts.onProgress?.({
      completed: collected.length,
      target: opts.totalQuestions,
      batchIndex: b + 1,
      totalBatches,
      status: `Generating batch ${b + 1} of ${totalBatches} (${countForBatch} MCQs)...`,
    });

    const prompt = `You are a senior UPSC Principal & Vice-Principal Exam paper setter (Advt. No. 51/2026, Exam Date: 09 Jan 2027).
Generate exactly ${countForBatch} DEEP, HIGH-PROBABILITY, ZERO-ERROR MCQs (numbered ${startNum} to ${startNum + countForBatch - 1}) from the reference material slice below so a senior educator can deeply revise every rule, number, exception, and nuance.

Notebook Title: ${opts.title}
Default Category: ${opts.defaultCategory} (use the exact matching category enum for each question)
${opts.extraInstructions ? `Extra Focus: ${opts.extraInstructions}\n` : ''}${avoidSummary}

Quality Rules:
- Test every date, monetary threshold, rule number, proviso, exception, authority, and conceptual distinction in this slice.
- Mix single-best-answer, multi-statement, assertion-reason, match, and Principal scenario questions.
- Make distractors realistic and exam-worthy.
- Verify every answer, rule citation, and calculation carefully before outputting.
${opts.bilingual ? '- Include accurate Hindi translations in stemHi, options[].textHi, and explanationHi.' : '- Hindi translations are optional.'}
- Always include explanation, wrongOptionsNote (why the other 3 options fail), sourceCitation, and a concise 1-line revisionTip.

Return ONLY valid JSON of shape:
{
  "questions": [
    {
      "id": "gen-${b + 1}-1",
      "number": ${startNum},
      "category": "${opts.defaultCategory}",
      "subtopic": "specific rule or section",
      "type": "single",
      "difficulty": "medium",
      "stem": "Question text",
      "stemHi": "Hindi translation",
      "options": [
        { "id": "A", "text": "...", "textHi": "..." },
        { "id": "B", "text": "...", "textHi": "..." },
        { "id": "C", "text": "...", "textHi": "..." },
        { "id": "D", "text": "...", "textHi": "..." }
      ],
      "correctOptionId": "B",
      "explanation": "Detailed verified solution",
      "explanationHi": "Hindi explanation",
      "wrongOptionsNote": "Why other options are wrong",
      "sourceCitation": "Exact section/rule/page",
      "tags": ["high-yield"],
      "highYield": true,
      "revisionTip": "1-line quick recall tip"
    }
  ]
}

Reference Material Slice (${b + 1}/${chunks.length}):
"""
${sourceSlice.slice(0, 48000)}
"""`;

    let parsedBatch: Question[] | null = null;
    let lastError: unknown;

    // Up to 3 attempts per batch with backoff for Free Tier 429 rate limits
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model: opts.model,
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            temperature: 0.25,
          },
        });
        const text = response.text ?? '';
        const rawObj = extractJsonObject(text);
        const validated = BatchResponseSchema.safeParse(rawObj);
        if (!validated.success) {
          throw new Error(
            `Schema mismatch: ${validated.error.issues[0]?.message ?? 'Invalid question array'}`
          );
        }
        parsedBatch = validated.data.questions;
        break;
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        if (attempt < 3) {
          const waitSec = msg.includes('429') || msg.toLowerCase().includes('quota') ? 15 : 4;
          opts.onProgress?.({
            completed: collected.length,
            target: opts.totalQuestions,
            batchIndex: b + 1,
            totalBatches,
            status: `Rate limit / retry ${attempt}/2 — waiting ${waitSec}s before retrying batch ${b + 1}...`,
          });
          await new Promise((r) => setTimeout(r, waitSec * 1000));
        }
      }
    }

    if (!parsedBatch) {
      throw new Error(
        `Batch ${b + 1} failed: ${lastError instanceof Error ? lastError.message : String(lastError)}. (${collected.length} questions generated so far)`
      );
    }

    for (const q of parsedBatch) {
      const normalized = q.stem.toLowerCase().replace(/\s+/g, ' ').slice(0, 120);
      if (seenStems.has(normalized)) continue;
      seenStems.add(normalized);
      collected.push({
        ...q,
        id: `q-${Date.now().toString(36)}-${collected.length + 1}`,
        number: collected.length + 1,
        verifiedDate: new Date().toISOString().slice(0, 10),
      });
    }

    // Small pause between batches to stay friendly to Gemini Free Tier RPM
    if (b < totalBatches - 1 && collected.length < opts.totalQuestions) {
      opts.onProgress?.({
        completed: collected.length,
        target: opts.totalQuestions,
        batchIndex: b + 1,
        totalBatches,
        status: `Saved ${collected.length}/${opts.totalQuestions} Qs. Cooling down 3s for API rate limits...`,
      });
      await new Promise((r) => setTimeout(r, 3000));
    }
  }

  return collected;
}

export function extractAndValidatePaperJson(rawText: string) {
  const obj = extractJsonObject(rawText);
  return obj;
}
