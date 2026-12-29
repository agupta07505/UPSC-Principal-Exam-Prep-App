import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import {
  QuestionSchema,
  type Question,
  type SyllabusCategory,
} from '../types/schema';
import { chunkReferenceText } from './pdfParser';

export interface GeminiModelInfo {
  name: string;
  displayName: string;
  description?: string;
}

const FALLBACK_FLASH_MODELS = [
  'gemini-3.8-flash',
  'gemini-4-hydrogen',
  'gemini-2.5-flash',
];

export async function listAvailableGeminiModels(
  apiKey: string
): Promise<GeminiModelInfo[]> {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    return FALLBACK_FLASH_MODELS.map((name) => ({ name, displayName: name }));
  }

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(trimmed)}`
  );
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(
      `API key check failed (${res.status}). ${body.slice(0, 140)}`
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
        m.name.includes('gemini') &&
        !m.name.includes('image') &&
        !m.name.includes('tts') &&
        !m.name.includes('embedding')
    )
    .map((m) => ({
      name: (m.name ?? '').replace(/^models\//, ''),
      displayName: m.displayName || (m.name ?? '').replace(/^models\//, ''),
      description: m.description,
    }))
    .sort((a, b) => {
      const score = (n: string) => {
        if (n.includes('pro')) return 0;
        if (n.includes('flash')) return 1;
        if (n.includes('hydrogen')) return 2;
        return 3;
      };
      return score(a.name) - score(b.name) || b.name.localeCompare(a.name);
    });

  return models.length > 0
    ? models
    : FALLBACK_FLASH_MODELS.map((name) => ({ name, displayName: name }));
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
    throw new Error('Model returned invalid JSON.');
  }
}

function uniqueModels(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const clean = raw.trim().replace(/^models\//, '');
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

async function resolveFallbackChain(
  apiKey: string,
  preferredModel: string
): Promise<string[]> {
  try {
    const available = await listAvailableGeminiModels(apiKey);
    const proModels = available
      .filter((m) => m.name.includes('pro'))
      .map((m) => m.name);
    const standardModels = available
      .filter((m) => m.name.includes('flash') || m.name.includes('hydrogen'))
      .map((m) => m.name);
    return uniqueModels([
      ...proModels.slice(0, 1),
      preferredModel,
      ...standardModels.slice(0, 2),
      ...FALLBACK_FLASH_MODELS,
    ]);
  } catch {
    return uniqueModels([preferredModel, ...FALLBACK_FLASH_MODELS]);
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

  opts.onProgress?.({
    completed: 0,
    target: opts.totalQuestions,
    batchIndex: 0,
    totalBatches,
    status: 'Checking best available model...',
  });

  // Try Pro/primary model first, auto-fallback to standard Flash models if unavailable or limited
  const modelChain = await resolveFallbackChain(opts.apiKey, opts.model);
  let activeModelIdx = 0;

  const collected: Question[] = [];
  const seenStems = new Set<string>();

  for (let b = 0; b < totalBatches; b++) {
    if (opts.signal?.aborted) {
      throw new Error('Cancelled.');
    }

    const remaining = opts.totalQuestions - collected.length;
    const countForBatch = Math.min(batchSize, remaining);
    const sourceSlice = chunks[Math.min(b, chunks.length - 1)];
    const startNum = collected.length + 1;
    const avoidSummary =
      collected.length > 0
        ? `Do not repeat: ${collected
            .slice(-30)
            .map((q) => q.subtopic || q.stem.slice(0, 45))
            .join('; ')}`
        : '';

    const prompt = `Create exactly ${countForBatch} accurate, exam-level English MCQs (numbered ${startNum} to ${startNum + countForBatch - 1}) for the UPSC Principal Exam (09 Jan 2027) from the text below.

Title: ${opts.title}
Category: ${opts.defaultCategory}
${opts.extraInstructions ? `Focus: ${opts.extraInstructions}\n` : ''}${avoidSummary}

Rules:
- Cover key rules, dates, limits, exceptions, and distinctions deeply.
- Verify every answer and calculation.
- Include explanation, wrongOptionsNote, sourceCitation, and a 1-line revisionTip.
- Return ONLY valid JSON:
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
      "options": [
        { "id": "A", "text": "..." },
        { "id": "B", "text": "..." },
        { "id": "C", "text": "..." },
        { "id": "D", "text": "..." }
      ],
      "correctOptionId": "B",
      "explanation": "Detailed verified solution",
      "wrongOptionsNote": "Why other options are wrong",
      "sourceCitation": "Exact section/rule/page",
      "tags": ["high-yield"],
      "highYield": true,
      "revisionTip": "1-line quick recall tip"
    }
  ]
}

Reference text (${b + 1}/${chunks.length}):
"""
${sourceSlice.slice(0, 48000)}
"""`;

    let parsedBatch: Question[] | null = null;
    let lastError: unknown;

    // Walk through model chain (Pro first → fallback to standard Flash models)
    for (let idx = activeModelIdx; idx < modelChain.length; idx++) {
      const currentModel = modelChain[idx];
      const modeLabel = idx === 0 ? currentModel : `${currentModel} (standard mode)`;

      opts.onProgress?.({
        completed: collected.length,
        target: opts.totalQuestions,
        batchIndex: b + 1,
        totalBatches,
        status: `Batch ${b + 1}/${totalBatches} · ${modeLabel}...`,
      });

      try {
        const response = await ai.models.generateContent({
          model: currentModel,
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
            validated.error.issues[0]?.message ?? 'Invalid JSON format'
          );
        }
        parsedBatch = validated.data.questions;
        activeModelIdx = idx; // stay on the working model for next batches
        break;
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        const canFallback = idx < modelChain.length - 1;
        if (canFallback) {
          opts.onProgress?.({
            completed: collected.length,
            target: opts.totalQuestions,
            batchIndex: b + 1,
            totalBatches,
            status: `Pro mode unavailable, trying standard mode...`,
          });
          await new Promise((r) => setTimeout(r, 800));
        } else if (msg.includes('429') || msg.toLowerCase().includes('quota')) {
          // One final cooldown retry on the last model
          opts.onProgress?.({
            completed: collected.length,
            target: opts.totalQuestions,
            batchIndex: b + 1,
            totalBatches,
            status: 'Waiting 12s before retrying...',
          });
          await new Promise((r) => setTimeout(r, 12000));
          try {
            const response = await ai.models.generateContent({
              model: currentModel,
              contents: prompt,
              config: {
                responseMimeType: 'application/json',
                temperature: 0.25,
              },
            });
            const validated = BatchResponseSchema.safeParse(
              extractJsonObject(response.text ?? '')
            );
            if (validated.success) {
              parsedBatch = validated.data.questions;
              break;
            }
          } catch (retryErr) {
            lastError = retryErr;
          }
        }
      }
    }

    if (!parsedBatch) {
      throw new Error(
        `Failed on batch ${b + 1}: ${lastError instanceof Error ? lastError.message : String(lastError)}`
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

    if (b < totalBatches - 1 && collected.length < opts.totalQuestions) {
      opts.onProgress?.({
        completed: collected.length,
        target: opts.totalQuestions,
        batchIndex: b + 1,
        totalBatches,
        status: `Saved ${collected.length}/${opts.totalQuestions} Qs...`,
      });
      await new Promise((r) => setTimeout(r, 2500));
    }
  }

  return collected;
}

export function extractAndValidatePaperJson(rawText: string) {
  return extractJsonObject(rawText);
}
