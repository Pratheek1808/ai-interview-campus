import Anthropic from "@anthropic-ai/sdk";
import { extractText } from "unpdf";
import type { DriveConfig } from "./templates";

/**
 * Provider selection, by API key:
 * - `gsk_…` key (in XAI_API_KEY or GROQ_API_KEY)  → Groq (OpenAI-compatible endpoint)
 * - any other key in XAI_API_KEY                  → xAI Grok (Anthropic-compatible endpoint)
 * - otherwise ANTHROPIC_API_KEY                   → Anthropic (claude-sonnet-4-6)
 */
type Provider = "groq" | "xai" | "anthropic";

function provider(): Provider {
  const key = process.env.XAI_API_KEY || process.env.GROQ_API_KEY || "";
  if (key.startsWith("gsk_")) return "groq";
  if (key) return "xai";
  if (process.env.ANTHROPIC_API_KEY) return "anthropic";
  throw new Error(
    "No AI API key set. Add XAI_API_KEY / GROQ_API_KEY / ANTHROPIC_API_KEY to .env.local and restart the server."
  );
}

function model(p: Provider): string {
  if (p === "groq") return process.env.GROQ_MODEL || "llama-3.3-70b-versatile";
  if (p === "xai") return process.env.GROK_MODEL || "grok-4-fast-non-reasoning";
  return "claude-sonnet-4-6";
}

const g = globalThis as unknown as { __aiClient?: Anthropic; __aiProvider?: string };

/** Anthropic SDK client — used for both Anthropic and xAI (compatible API). */
function sdkClient(p: Provider): Anthropic {
  if (!g.__aiClient || g.__aiProvider !== p) {
    g.__aiClient =
      p === "xai"
        ? new Anthropic({ apiKey: process.env.XAI_API_KEY, baseURL: "https://api.x.ai" })
        : new Anthropic();
    g.__aiProvider = p;
  }
  return g.__aiClient;
}

/** Single chat turn against whichever provider is configured. */
async function chat(opts: {
  system?: string;
  user: string;
  maxTokens: number;
  json?: boolean;
}): Promise<string> {
  const p = provider();

  if (p === "groq") {
    const key = process.env.XAI_API_KEY || process.env.GROQ_API_KEY;
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: model(p),
        max_tokens: opts.maxTokens,
        ...(opts.json ? { response_format: { type: "json_object" } } : {}),
        messages: [
          ...(opts.system ? [{ role: "system", content: opts.system }] : []),
          { role: "user", content: opts.user },
        ],
      }),
    });
    if (!res.ok) {
      const body = await res.text();
      let message = `Groq API error (${res.status})`;
      try {
        message = JSON.parse(body).error?.message ?? message;
      } catch {
        /* keep generic message */
      }
      throw new Error(message);
    }
    const data = (await res.json()) as { choices: { message: { content: string } }[] };
    return data.choices[0]?.message?.content ?? "";
  }

  const response = await sdkClient(p).messages.create({
    model: model(p),
    max_tokens: opts.maxTokens,
    ...(opts.system ? { system: opts.system } : {}),
    messages: [{ role: "user", content: opts.user }],
  });
  return response.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
}

/** Parses "only JSON" responses defensively (strips code fences / prose). */
function parseJson<T>(text: string): T {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const start = trimmed.search(/[[{]/);
    const end = Math.max(trimmed.lastIndexOf("}"), trimmed.lastIndexOf("]"));
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1)) as T;
    }
    throw new Error("Model did not return valid JSON");
  }
}

export interface ParsedResume {
  name: string;
  skills: string[];
  projects: { title: string; description: string }[];
  tech: string[];
  experience: string[];
}

const RESUME_PROMPT = `Extract structured data from this resume. Return ONLY JSON, no prose, matching exactly:
{"name": string, "skills": string[], "projects": [{"title": string, "description": string}], "tech": string[], "experience": string[]}
Keep each project description to one sentence. "experience" is a list of one-line summaries of internships/jobs (empty array if none).`;

export async function parseResumePdf(pdfBase64: string): Promise<ParsedResume> {
  const p = provider();

  if (p === "anthropic") {
    // Claude reads the PDF natively.
    const response = await sdkClient(p).messages.create({
      model: model(p),
      max_tokens: 1000,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "document",
              source: { type: "base64", media_type: "application/pdf", data: pdfBase64 },
            },
            { type: "text", text: RESUME_PROMPT },
          ],
        },
      ],
    });
    const text = response.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");
    return parseJson<ParsedResume>(text);
  }

  // Groq / xAI have no PDF document input — extract the text locally.
  const { text } = await extractText(new Uint8Array(Buffer.from(pdfBase64, "base64")), {
    mergePages: true,
  });
  if (!text.trim()) {
    throw new Error("Could not extract text from this PDF (is it a scanned image?)");
  }
  const raw = await chat({
    user: `${RESUME_PROMPT}\n\nResume text:\n${text.slice(0, 20000)}`,
    maxTokens: 1000,
    json: true,
  });
  return parseJson<ParsedResume>(raw);
}

export interface TranscriptEntry {
  question: string;
  answer: string | null;
  category: string;
  followUp?: boolean;
}

export async function generateQuestion(opts: {
  config: DriveConfig;
  resume: ParsedResume | null;
  history: TranscriptEntry[];
  category: string;
  followUp: boolean;
}): Promise<string> {
  const { config, resume, history, category, followUp } = opts;

  const asked = history.map((h, i) => `${i + 1}. [${h.category}] ${h.question}`).join("\n");
  const lastAnswer = history.length ? history[history.length - 1].answer : null;

  const system = `You are a campus placement interviewer at ${config.company}, interviewing a fresh graduate candidate for the role of ${config.role}. Difficulty level: ${config.difficulty}.
You ask exactly ONE interview question at a time, in the style of real ${config.company} campus recruitment interviews.
Rules:
- NEVER repeat or reword any previously asked question. Each question must cover new ground.
- Keep the question concise (1-3 sentences). Do not include the answer or hints.
- Questions must be answerable verbally/in text (no "write and run code" or "draw a diagram" instructions; asking to describe an approach or write a short snippet in text is fine).
- Match the requested category strictly.
- Output ONLY the question text. No preamble, numbering, or commentary.`;

  const resumeBlock = resume
    ? `Candidate resume summary:
Name: ${resume.name}
Skills: ${resume.skills.join(", ")}
Tech: ${resume.tech.join(", ")}
Projects: ${resume.projects.map((p) => `${p.title} — ${p.description}`).join(" | ")}
Experience: ${resume.experience.join(" | ") || "None"}`
    : "No resume available; ask generally appropriate questions for a fresh graduate.";

  const instruction = followUp
    ? `The candidate just answered: "${lastAnswer}"
Ask ONE contextual follow-up question that digs deeper into that answer. It must still not repeat any earlier question.`
    : `Ask the next question in category: "${category}".`;

  const raw = await chat({
    system,
    user: `${resumeBlock}

Questions already asked (do NOT repeat or reword any of these):
${asked || "(none yet — this is the first question)"}

${instruction}`,
    maxTokens: 300,
  });
  return raw.trim();
}

/**
 * Conversational turn: after each answer the interviewer either
 * cross-questions the candidate's last answer, moves to the next planned
 * category, or — once minimum coverage is reached — decides the interview
 * has enough signal and ends it. The model decides, within budgets.
 */
export async function generateNextTurn(opts: {
  config: DriveConfig;
  resume: ParsedResume | null;
  history: TranscriptEntry[];
  nextCategory: string;
  allowFollowUp: boolean;
  allowDone: boolean;
}): Promise<{ question: string | null; followUp: boolean; done: boolean }> {
  const { config, resume, history, nextCategory, allowFollowUp, allowDone } = opts;

  if (!allowFollowUp && !allowDone) {
    const question = await generateQuestion({
      config,
      resume,
      history,
      category: nextCategory,
      followUp: false,
    });
    return { question, followUp: false, done: false };
  }

  const asked = history.map((h, i) => `${i + 1}. [${h.category}] ${h.question}`).join("\n");
  const last = history[history.length - 1];

  const moves = [
    allowFollowUp
      ? `- CROSS-QUESTION: if the candidate's last answer is vague, shallow, partially wrong, or mentions something worth probing (a claim, project detail, or technical choice), ask one pointed follow-up that digs deeper into what they just said. Set "followUp": true.`
      : null,
    `- NEXT QUESTION: ask a fresh question in the category "${nextCategory}". Set "followUp": false.`,
    allowDone
      ? `- END INTERVIEW: if the answers so far already give you a clear, confident picture of this candidate (all round types sampled, consistent performance), end the interview. Set "done": true and "question": null.`
      : null,
  ]
    .filter(Boolean)
    .join("\n");

  const system = `You are a campus placement interviewer at ${config.company}, interviewing a fresh graduate candidate for the role of ${config.role}. Difficulty level: ${config.difficulty}.
You conduct a natural, conversational interview: ONE question at a time, in the style of real ${config.company} campus recruitment interviews.
Choose exactly one move:
${moves}
Rules:
- NEVER repeat or reword any previously asked question.
- Keep the question concise (1-3 sentences), answerable by speaking. No preamble or commentary inside the question.
- Prefer to keep interviewing unless you are genuinely confident; ending too early gives the candidate less practice.
- Return ONLY JSON, no prose: {"done": boolean, "followUp": boolean, "question": string|null}.`;

  const resumeBlock = resume
    ? `Candidate resume summary:
Name: ${resume.name}
Skills: ${resume.skills.join(", ")}
Tech: ${resume.tech.join(", ")}
Projects: ${resume.projects.map((p) => `${p.title} — ${p.description}`).join(" | ")}
Experience: ${resume.experience.join(" | ") || "None"}`
    : "No resume available.";

  const raw = await chat({
    system,
    user: `${resumeBlock}

Questions already asked (do NOT repeat or reword any of these):
${asked || "(none)"}

The candidate's last answer, to the question "${last?.question}":
"${last?.answer}"

Return the JSON now.`,
    maxTokens: 300,
    json: true,
  });

  const parsed = parseJson<{ done?: boolean; followUp?: boolean; question?: string | null }>(raw);
  if (parsed.done && allowDone) {
    return { question: null, followUp: false, done: true };
  }
  if (!parsed.question || typeof parsed.question !== "string") {
    throw new Error("Model did not return a question");
  }
  return { question: parsed.question.trim(), followUp: !!parsed.followUp && allowFollowUp, done: false };
}

export interface Evaluation {
  overallScore: number;
  readiness: "ready" | "borderline" | "needs-work";
  perQuestion: { question: string; rating: number; feedback: string; modelAnswer: string }[];
  strengths: string[];
  weaknesses: string[];
  nextSteps: string[];
}

/**
 * Fixed rubric — identical for every student and drive so scores are
 * comparable across the cohort. Do not vary this text per request.
 */
const RUBRIC = `Score each answer 1-10 against this FIXED rubric (apply it identically for every candidate):
- Correctness & depth (40%): factually right, appropriate depth for a campus fresher at the stated difficulty.
- Structure & clarity (25%): organized, easy to follow, uses correct terminology.
- Relevance (20%): directly answers what was asked, no padding.
- Communication (15%): concise, professional tone.
Unanswered or blank answers score 1.
overallScore is 0-100: the weighted average of per-question ratings scaled to 100.
readiness: "ready" if overallScore >= 70, "borderline" if 50-69, "needs-work" if < 50.
Weaknesses must be short reusable category phrases (e.g. "DSA fundamentals", "communication", "project depth", "SQL basics") so they can be aggregated across a cohort.`;

export async function evaluateTranscript(opts: {
  config: DriveConfig;
  transcript: TranscriptEntry[];
}): Promise<Evaluation> {
  const { config, transcript } = opts;
  const qa = transcript
    .map((t, i) => `Q${i + 1} [${t.category}]: ${t.question}\nA${i + 1}: ${t.answer ?? "(no answer)"}`)
    .join("\n\n");

  // Note: max_tokens raised above the spec's 1000 — per-question feedback +
  // model answers for 8+ questions does not fit in 1000 output tokens.
  const raw = await chat({
    system: `You are a strict, consistent campus placement interview evaluator. ${RUBRIC}
Return ONLY JSON, no prose, matching exactly:
{"overallScore": number, "readiness": "ready"|"borderline"|"needs-work", "perQuestion": [{"question": string, "rating": number, "feedback": string, "modelAnswer": string}], "strengths": string[], "weaknesses": string[], "nextSteps": string[]}
Keep feedback to 1-2 sentences and each modelAnswer to 2-4 sentences.`,
    user: `Interview context: company ${config.company}, role ${config.role}, difficulty ${config.difficulty}, rounds ${config.rounds.join(", ")}.

Transcript:
${qa}`,
    maxTokens: 4000,
    json: true,
  });
  const evaluation = parseJson<Evaluation>(raw);
  // Clamp / normalize so downstream analytics can trust the shape.
  evaluation.overallScore = Math.max(0, Math.min(100, Math.round(evaluation.overallScore)));
  if (!["ready", "borderline", "needs-work"].includes(evaluation.readiness)) {
    evaluation.readiness =
      evaluation.overallScore >= 70 ? "ready" : evaluation.overallScore >= 50 ? "borderline" : "needs-work";
  }
  return evaluation;
}
