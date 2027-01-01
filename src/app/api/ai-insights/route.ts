import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CardInputSchema = z.object({
  id: z.string().min(1).max(60),
  label: z.string().min(1).max(120),
  value: z.string().max(120),
  note: z.string().max(240).optional(),
});

const ChartInputSchema = z.object({
  id: z.string().min(1).max(60),
  label: z.string().min(1).max(120),
  data: z.string().max(800),
});

const RequestSchema = z.object({
  page: z.string().min(1).max(80),
  period: z.string().min(1).max(120),
  tolerancePercent: z.number().min(0.1).max(50),
  cards: z.array(CardInputSchema).max(20),
  charts: z.array(ChartInputSchema).max(8).optional().default([]),
  context: z.string().max(1500).optional(),
});

const AiOutputSchema = z.object({
  summary: z.array(z.string().min(1).max(260)).min(1).max(3),
  cards: z.record(z.string(), z.string().max(160)),
  charts: z.record(z.string(), z.string().max(200)).optional().default({}),
});

interface CachedInsight {
  expiresAt: number;
  payload: {
    source: "anthropic" | "fallback";
    model: string;
    summary: string[];
    cards: Record<string, string>;
    charts: Record<string, string>;
  };
}

const CACHE_TTL_MS = 5 * 60 * 1000;
const cache = new Map<string, CachedInsight>();
let workingModel: string | null = null;

function buildFallback(input: z.infer<typeof RequestSchema>) {
  const cards: Record<string, string> = {};
  for (const c of input.cards) {
    cards[c.id] = c.note ? c.note.slice(0, 68) : `${c.label}: ${c.value}`;
  }
  const charts: Record<string, string> = {};
  for (const ch of input.charts) {
    charts[ch.id] = `${ch.label} reflects ${input.period} (±${input.tolerancePercent.toFixed(1)}%).`;
  }
  const topTwo = input.cards
    .slice(0, 2)
    .map((c) => `${c.label} is ${c.value}`)
    .join("; ");
  const nextTwo = input.cards
    .slice(2, 4)
    .map((c) => `${c.label}: ${c.value}`)
    .join(", ");
  return {
    source: "fallback" as const,
    model: "deterministic",
    summary: [
      `${input.page} (${input.period}, ±${input.tolerancePercent.toFixed(1)}%): ${topTwo || "live metrics loaded"}.`,
      nextTwo ? `Key metrics — ${nextTwo}.` : "Review the KPI cards above for current shift performance.",
      "Check outlier products or shifts first to tighten compliance toward the target band.",
    ],
    cards,
    charts,
  };
}

function extractJsonObject(text: string): string | null {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start >= 0 && end > start) return trimmed.slice(start, end + 1);
  return null;
}

function getAnthropicKey(): string | null {
  const raw = process.env.Anthropic_API_KEY || process.env.ANTHROPIC_API_KEY || "";
  const cleaned = raw.trim().replace(/^["']|["']$/g, "");
  return cleaned.length > 10 ? cleaned : null;
}

export async function POST(req: NextRequest) {
  let body: z.infer<typeof RequestSchema>;
  try {
    const raw = await req.json();
    const parsed = RequestSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid insight request payload" },
        { status: 400 }
      );
    }
    body = parsed.data;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const keyHash = createHash("sha256").update(JSON.stringify(body)).digest("hex");
  const now = Date.now();
  const hit = cache.get(keyHash);
  if (hit && hit.expiresAt > now) {
    return NextResponse.json(hit.payload, {
      headers: { "Cache-Control": "no-store", "X-Insight-Cache": "HIT" },
    });
  }

  const apiKey = getAnthropicKey();
  if (!apiKey) {
    const fb = buildFallback(body);
    return NextResponse.json(fb, { headers: { "Cache-Control": "no-store" } });
  }

  const modelCandidates = Array.from(
    new Set(
      [
        process.env.ANTHROPIC_MODEL?.trim(),
        workingModel,
        "claude-haiku-4-5",
        "claude-3-5-haiku-20241022",
        "claude-haiku-5-5",
      ].filter((m): m is string => Boolean(m))
    )
  );

  const systemPrompt = [
    "You are an expert food-manufacturing QA & production analyst for BONN Nutrient's Weight Intelligence portal.",
    "Interpret ONLY the exact numbers provided. Never invent figures or causes not supported by the data.",
    "Output STRICT valid JSON only (no markdown, no explanation outside JSON) with keys:",
    '{ "summary": [line1, line2, line3], "cards": { "<cardId>": "<insight>" }, "charts": { "<chartId>": "<insight>" } }',
    "Rules:",
    "- summary: EXACTLY 3 concise, plain-English lines (max 140 chars each) written for a non-technical plant supervisor.",
    "  * Line 1: State clearly whether this covers a single product or all products, plus volume and compliance verdict.",
    "  * Line 2: Highlight the primary risk/driver (drift side, net excess vs shortfall, top SKU/operator, or target gap).",
    "  * Line 3: One concrete, prioritized next step naming the exact product, operator, or time window supported by the data.",
    "  * NEVER say 'daily' unless the period is a single day; use 'in this period' for multi-day ranges.",
    "- cards: For EVERY card id provided, write ONE ultra-short insightful phrase (4–7 words, max 44 chars). Interpret what the number means (e.g. 'Low compliance; audit scale zero', 'Morning carries 62% volume', 'Strong target discipline'). NEVER confuse combined (sum) with net (difference), and do NOT repeat the card title verbatim.",
    "- charts: For EVERY chart id provided (if any), write ONE crisp takeaway sentence (8–14 words, max 90 chars).",
    "- Tone: direct, calm, professional plant-operations English. No emojis, no exclamation marks.",
  ].join("\n");

  const userPayload = JSON.stringify({
    page: body.page,
    period: body.period,
    tolerancePercent: body.tolerancePercent,
    context: body.context ?? "",
    cards: body.cards,
    charts: body.charts,
  });

  let lastStatus = 0;

  for (const model of modelCandidates) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 14000);
    try {
      const resp = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model,
          max_tokens: 900,
          temperature: 0.2,
          system: systemPrompt,
          messages: [{ role: "user", content: userPayload }],
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      lastStatus = resp.status;

      if (!resp.ok) {
        // Retry next candidate model only on 404/400 model-not-found style responses
        if (resp.status === 404 || resp.status === 400) continue;
        break;
      }

      const data = (await resp.json()) as {
        content?: Array<{ type?: string; text?: string }>;
      };
      const text = data.content?.find((c) => c.type === "text")?.text ?? "";
      const jsonStr = extractJsonObject(text);
      if (!jsonStr) continue;

      const parsedJson = AiOutputSchema.safeParse(JSON.parse(jsonStr));
      if (!parsedJson.success) continue;

      workingModel = model;
      const result = {
        source: "anthropic" as const,
        model,
        summary: parsedJson.data.summary.slice(0, 3),
        cards: parsedJson.data.cards,
        charts: parsedJson.data.charts ?? {},
      };

      // Keep cache bounded
      if (cache.size > 150) {
        const oldestKey = cache.keys().next().value;
        if (oldestKey) cache.delete(oldestKey);
      }
      cache.set(keyHash, { expiresAt: now + CACHE_TTL_MS, payload: result });

      return NextResponse.json(result, {
        headers: { "Cache-Control": "no-store", "X-Insight-Cache": "MISS" },
      });
    } catch {
      clearTimeout(timer);
      continue;
    }
  }

  const fb = buildFallback(body);
  return NextResponse.json(
    { ...fb, reason: lastStatus ? `anthropic_http_${lastStatus}` : "unavailable" },
    { headers: { "Cache-Control": "no-store" } }
  );
}
