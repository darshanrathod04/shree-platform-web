const BACKEND = process.env.NEXT_PUBLIC_PLAYGROUND_API_URL ?? "http://localhost:8080";
const BASE_URL = `${BACKEND}/api/playground`;

export const PLAYGROUND_BACKEND = BACKEND;


export interface SDKResponse {
  answer: string;
  confidence: number;
  reasoningAvailable: boolean;
  metadata: string;
  structuredPayload: Record<string, unknown> | null;
  timestamp: string;
}

class PlaygroundApi {
  private async post<T>(url: string, body: unknown): Promise<T> {
    const response = await fetch(`${BASE_URL}${url}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(text || "Request failed");
    }

    return response.json();
  }

  // =========================
  // Chat SDK
  // =========================

  chat(message: string) {
    return this.post<SDKResponse>("/chat", { message });
  }

  async chatStream(
    message: string,
    onToken: (accumulated: string) => void
  ): Promise<SDKResponse> {
    const response = await fetch(`${BASE_URL}/chat/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message }),
    });
    if (!response.ok || !response.body) {
      return this.chat(message);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let accumulated = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const raw = line.slice(5).trim();
        if (!raw) continue;
        try {
          const parsed = JSON.parse(raw) as { token?: string; answer?: string; error?: string };
          if (parsed.error) {
            throw new Error(parsed.error);
          }
          if (typeof parsed.token === "string") {
            accumulated += parsed.token;
            onToken(accumulated);
          } else if (typeof parsed.answer === "string" && parsed.answer.length > accumulated.length) {
            accumulated = parsed.answer;
            onToken(accumulated);
          }
        } catch (err) {
          if (err instanceof Error && !err.message.includes("JSON")) {
            throw err;
          }
        }
      }
    }

    return {
      answer: accumulated,
      confidence: 0.8,
      reasoningAvailable: true,
      metadata: "sse-stream",
      structuredPayload: null,
      timestamp: new Date().toISOString(),
    };
  }

  // =========================
  // Identity SDK
  // =========================

  getIdentity(identityId: string) {
    return this.post<SDKResponse>("/identity/get", { identityId });
  }

  createIdentity(data: {
    identityId: string;
    identityType: string;
    profile: Record<string, unknown>;
  }) {
    return this.post<SDKResponse>("/identity/create", data);
  }

  // =========================
  // Memory SDK
  // =========================

  memoryStore(title: string, content: string) {
    return this.post<SDKResponse>("/memory/store", {
      title,
      content,
    });
  }

  memorySearch(query: string) {
    return this.post<SDKResponse>("/memory/search", {
      query,
    });
  }

  memoryRecall(query: string) {
    return this.post<SDKResponse>("/memory/recall", {
      query,
    });
  }

  // =========================
  // Knowledge SDK
  // =========================

  knowledgeSearch(query: string) {
    return this.post<SDKResponse>("/knowledge/search", {
      query,
    });
  }

  knowledgeQuery(query: string) {
    return this.post<SDKResponse>("/knowledge/query", {
      query,
    });
  }

  knowledgeIngest(title: string, content: string) {
    return this.post<SDKResponse>("/knowledge/ingest", {
      title,
      content,
    });
  }

  // =========================
  // Planning SDK
  // =========================

  createPlan(data: {
    objectiveId: string;
    objective: string;
    scope: string;
  }) {
    return this.post<SDKResponse>("/planning/create", data);
  }

  refinePlan(planId: string, refinement: string) {
    return this.post<SDKResponse>("/planning/refine", {
      planId,
      refinement,
    });
  }

  validatePlan(planId: string) {
    return this.post<SDKResponse>("/planning/validate", {
      planId,
    });
  }

  // =========================
  // Execution SDK
  // =========================

  execute(capability: string, input: string) {
    return this.post<SDKResponse>("/execution", {
      capability,
      input,
    });
  }

  verifyExecution(executionId: string) {
    return this.post<SDKResponse>("/execution/verify", {
      executionId,
    });
  }

  // =========================
  // Reflection SDK
  // =========================

  reflect(executionId: string) {
    return this.post<SDKResponse>("/reflection/run", {
      executionId,
    });
  }

  reflectionHistory(tenantId: string, limit: number) {
    return this.post<SDKResponse>("/reflection/history", {
      tenantId,
      limit,
    });
  }

  reflectionAnalytics(tenantId: string, window: number) {
    return this.post<SDKResponse>("/reflection/analytics", {
      tenantId,
      window,
    });
  }

  // =========================
  // Agent & Telemetry
  // =========================

  runAgent(goal: string, model = "default", maxSteps = 5) {
    return this.post<SDKResponse>("/agent", {
      goal,
      model,
      maxSteps,
    });
  }

  async telemetry(): Promise<SDKResponse> {
    const response = await fetch(`${BASE_URL}/telemetry`);
    if (!response.ok) {
      throw new Error(await response.text() || "Telemetry request failed");
    }
    const payload = (await response.json()) as Record<string, unknown>;
    return {
      answer: JSON.stringify(payload, null, 2),
      confidence: 1,
      reasoningAvailable: false,
      metadata: "router-telemetry",
      structuredPayload: payload,
      timestamp: new Date().toISOString(),
    };
  }

  async traces(): Promise<SDKResponse> {
    const response = await fetch(`${BASE_URL}/traces`);
    if (!response.ok) {
      throw new Error(await response.text() || "Traces request failed");
    }
    const payload = (await response.json()) as Record<string, unknown>;
    return {
      answer: JSON.stringify(payload, null, 2),
      confidence: 1,
      reasoningAvailable: false,
      metadata: "genai-traces",
      structuredPayload: payload,
      timestamp: new Date().toISOString(),
    };
  }
}

export const playgroundApi = new PlaygroundApi();