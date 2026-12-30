export const apiBase = import.meta.env.DEV
  ? ""
  : "https://talkykids-api-399277644361.asia-northeast3.run.app";

export async function postJsonWithTimeout(url, body, timeoutMs, label) {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: "POST",
      signal: controller.signal,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    return response;
  } catch (err) {
    if (err?.name === "AbortError") {
      throw new Error(`${label} timed out after ${timeoutMs}ms`);
    }
    throw err;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function getGeminiToken() {
  const response = await postJsonWithTimeout(`${apiBase}/api/ephemeral-token`, null, 12000, "Token request");
  if (!response.ok) throw new Error(`Token request failed (${response.status})`);
  const data = await response.json();
  if (typeof data?.token !== "string" || !data.token.trim()) {
    throw new Error("Token request failed: empty response token");
  }
  return data.token;
}
