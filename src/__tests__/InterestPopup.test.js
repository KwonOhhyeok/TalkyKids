import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/vue";
import InterestPopup from "../components/InterestPopup.vue";

const UPDATED_AT = "2026-12-06T05:18:28.622484Z";
const PUBLISHED_TOPICS = Array.from({ length: 50 }, (_, index) => `회화 주제 ${index}를 어떻게 생각하세요?`);

function publishedCatalog(topics = PUBLISHED_TOPICS) {
  return { ok: true, json: async () => ({ topics, updatedAt: UPDATED_AT, hasLessonMaterials: true }) };
}

function renderPopup(props = {}) {
  const onStart = vi.fn();
  render(InterestPopup, {
    props: {
      ...props,
      onStart,
    },
  });
  return { onStart };
}

describe("InterestPopup", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    vi.spyOn(Math, "random").mockReturnValue(0.999);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(publishedCatalog()));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("chooses one topic automatically and submits its catalog version", async () => {
    vi.mocked(Math.random).mockReturnValue(0.5);
    const { onStart } = renderPopup({ apiBase: "https://talkykids-api.example" });
    const button = screen.getByRole("button", { name: "수업 시작" });
    expect(button).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("수업을 준비하고 있어요");
    expect(button.querySelector(".smile")).toHaveAttribute("aria-hidden", "true");
    await waitFor(() => expect(button).toBeEnabled());
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(fetch).toHaveBeenCalledWith("https://talkykids-api.example/api/topics", expect.any(Object));
    await fireEvent.click(button);
    expect(onStart).toHaveBeenCalledWith(PUBLISHED_TOPICS[25], UPDATED_AT);
  });

  it("allows retry if a catalog is incomplete", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(publishedCatalog(PUBLISHED_TOPICS.slice(0, 49)));
    const { onStart } = renderPopup();
    const retry = await screen.findByRole("button", { name: "다시 시도" });
    expect(screen.queryByRole("status")).toBeNull();
    await fireEvent.click(retry);
    const button = await screen.findByRole("button", { name: "수업 시작" });
    await waitFor(() => expect(button).toBeEnabled());
    expect(screen.queryByRole("status")).toBeNull();
    await fireEvent.click(button);
    expect(onStart).toHaveBeenCalledWith(PUBLISHED_TOPICS[49], UPDATED_AT);
  });
});
