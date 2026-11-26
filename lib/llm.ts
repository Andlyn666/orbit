import { log } from "./log";

type ChatMessage = {
  role: "system" | "user";
  content: string;
};

export async function chat(messages: ChatMessage[], maxTokens: number): Promise<string> {
  const base = process.env.LLM_BASE_URL?.trim().replace(/\/$/, "");
  const key = process.env.LLM_API_KEY?.trim();
  const model = process.env.LLM_MODEL?.trim();
  if (!base || !key || !model) {
    throw new Error("Add LLM_BASE_URL, LLM_API_KEY, and LLM_MODEL to .env.local, then retry.");
  }

  const url = base.endsWith("/chat/completions") ? base : `${base}/chat/completions`;
  const body = {
    model,
    messages,
    temperature: 0.4,
    max_tokens: maxTokens,
    ...modelOptions(model),
  };
  const started = Date.now();
  log("info", "llm.request", { model, maxTokens });

  let response = await post(url, key, { ...body, response_format: { type: "json_object" } });
  if (!response.ok && response.status < 500) {
    const detail = await response.text();
    if (/response_format|json_object|unsupported/i.test(detail)) {
      log("info", "llm.retry", { model, status: response.status });
      response = await post(url, key, body);
    } else {
      log("error", "llm.failed", { model, status: response.status, ms: Date.now() - started });
      throw new Error(`The model request failed (${response.status}).`);
    }
  }
  if (!response.ok) {
    log("error", "llm.failed", { model, status: response.status, ms: Date.now() - started });
    throw new Error(`The model request failed (${response.status}).`);
  }

  const payload = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = payload.choices?.[0]?.message?.content;
  if (!content) {
    log("error", "llm.empty", { model, ms: Date.now() - started });
    throw new Error("The model returned an empty response.");
  }
  log("info", "llm.response", { model, ms: Date.now() - started, chars: content.length });
  return content;
}

export function parseModelJson(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (fenced) return JSON.parse(fenced[1]);
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(trimmed.slice(start, end + 1));
    throw new Error("The model did not return JSON.");
  }
}

function modelOptions(model: string): Record<string, unknown> {
  const id = model.toLowerCase();
  if (id.includes("glm-5.3")) {
    return { thinking: { type: "enabled" }, reasoning_effort: "low" };
  }
  if (id.startsWith("glm")) {
    return { thinking: { type: "disabled" } };
  }
  return {};
}

async function post(url: string, key: string, body: unknown): Promise<Response> {
  try {
    return await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(180_000),
    });
  } catch (error) {
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      log("error", "llm.timeout", { message: error.name });
      throw new Error("The model took too long to respond. Retry the build.");
    }
    throw error;
  }
}
