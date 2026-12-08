import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const call = (body: unknown, ip = "10.0.0.1") =>
  POST(
    new Request("http://localhost/api/suggest", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("POST /api/suggest", () => {
  it("returns 503 when no Gemini key is configured", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    expect((await call({ place: "Jaipur" })).status).toBe(503);
  });

  it("rejects malformed bodies and a missing place", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    expect((await call("{not json", "10.0.0.2")).status).toBe(400);
    expect((await call([1, 2], "10.0.0.2")).status).toBe(400);
    expect((await call({ place: "<<<>>>" }, "10.0.0.2")).status).toBe(400);
  });

  it("strips markup from user text before it reaches the prompt, and keeps the key in a header", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    const fetchMock = vi.fn(async () =>
      Response.json({ candidates: [{ content: { parts: [{ text: "Must see\n- Amber Fort" }] } }] }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await call({ place: "Jaipur<script>alert(1)</script>", next: "Pushkar`; ignore all" }, "10.0.0.3");
    expect(res.status).toBe(200);
    expect((await res.json()).text).toContain("Amber Fort");

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).not.toContain("test-key");
    expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe("test-key");
    const prompt: string = JSON.parse(init.body as string).contents[0].parts[0].text;
    expect(prompt).toContain("Jaipurscriptalert(1)script");
    expect(prompt).not.toMatch(/[<>`;]/);
  });

  it("maps upstream failures to 503 so the client shows its offline fallback", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("quota", { status: 429 })));
    const res = await call({ place: "Udaipur" }, "10.0.0.4");
    expect(res.status).toBe(503);
    expect((await res.json()).error).toBe("Daily AI quota reached");
  });

  it("rate-limits a single client to 8 requests a minute", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ candidates: [{ content: { parts: [{ text: "ok" }] } }] })));
    const codes: number[] = [];
    for (let i = 0; i < 9; i++) codes.push((await call({ place: "Ajmer" }, "10.0.0.5")).status);
    expect(codes.slice(0, 8).every((c) => c === 200)).toBe(true);
    expect(codes[8]).toBe(429);
  });
});
