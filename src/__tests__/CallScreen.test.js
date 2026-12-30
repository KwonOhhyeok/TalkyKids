import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/vue";
import { flushPromises } from "@vue/test-utils";
import CallScreen from "../components/CallScreen.vue";

const tutor = vi.hoisted(() => ({
  callbacks: null,
  startMic: vi.fn(),
  connect: vi.fn(),
  sendText: vi.fn(),
  setSystemInstruction: vi.fn(),
  setMuted: vi.fn(),
  stop: vi.fn(),
  resumeHandle: null,
}));

vi.mock("../services/geminiLive", async (importOriginal) => {
  class GeminiLiveSession {
    constructor(options) {
      tutor.callbacks = options;
    }

    setSystemInstruction = tutor.setSystemInstruction;
    startMic = tutor.startMic;
    connect = tutor.connect;
    sendText = tutor.sendText;
    setMuted = tutor.setMuted;
    stop = tutor.stop;
    get resumeHandle() { return tutor.resumeHandle; }
  }
  return { ...await importOriginal(), GeminiLiveSession };
});

vi.mock("../services/sessionArchive", () => {
  class SessionArchive {
    createSession = vi.fn().mockResolvedValue(undefined);
    ingestTranscript = vi.fn();
    ingestModelAudio = vi.fn();
    finalize = vi.fn().mockResolvedValue(undefined);
    playLastModelAudio = vi.fn().mockResolvedValue(false);
  }
  return { SessionArchive };
});

const INTEREST_POPUP_TITLE = "수업 시작";
const CHIP_TOPIC = "인형에게 모자를 씌울까?";
const UPDATED_AT = "2026-12-06T05:18:28.622484Z";
const PUBLISHED_TOPICS = [CHIP_TOPIC, ...Array.from({ length: 49 }, (_, index) => `회화 주제 ${index}를 어떻게 생각하세요?`)];
const LESSON_BODY = "Should we give the doll a hat?";
const lessonResponse = vi.fn();
const feedbackResponse = vi.fn();

async function startLesson(minutes = 5) {
  const button = await screen.findByRole("button", { name: "수업 시작" });
  await waitFor(() => expect(button).toBeEnabled());
  await fireEvent.click(button);
  if (minutes) await fireEvent.click(screen.getByRole("button", { name: `${minutes}분` }));
}

describe("CallScreen", () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState(null, "");
    tutor.startMic.mockReset().mockResolvedValue(undefined);
    tutor.connect.mockReset().mockResolvedValue(undefined);
    tutor.sendText.mockClear();
    tutor.setSystemInstruction.mockClear();
    tutor.setMuted.mockClear();
    tutor.stop.mockClear();
    tutor.resumeHandle = null;
    HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    feedbackResponse.mockReset();
    vi.spyOn(Math, "random").mockReturnValue(0);
    lessonResponse.mockReset().mockResolvedValue({
      ok: true,
      json: async () => ({ lessonMaterial: `A Little Hat\n${LESSON_BODY}` }),
    });
    vi.stubGlobal("fetch", vi.fn(async (url) => {
      if (url.endsWith("/api/topics")) {
        return { ok: true, json: async () => ({ topics: PUBLISHED_TOPICS, updatedAt: UPDATED_AT, hasLessonMaterials: true }) };
      }
      if (url.endsWith("/api/ephemeral-token")) {
        return { ok: true, json: async () => ({ token: "auth_tokens/test" }) };
      }
      if (url.endsWith("/api/conversation-feedback")) {
        return feedbackResponse();
      }
      return lessonResponse();
    }));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("renders idle screen with InterestPopup", () => {
    render(CallScreen);

    expect(screen.getByRole("heading", { name: "TalkyKids" })).toBeInTheDocument();
    expect(screen.getByText("00:00")).toBeInTheDocument();
    expect(screen.getByText(INTEREST_POPUP_TITLE)).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button", { name: "시작하기" })).not.toBeInTheDocument();
  });

  it("loads a recommendation from its published catalog without requesting generation", async () => {
    render(CallScreen);

    await startLesson(null);
    expect(screen.getByRole("dialog", { name: "얼마나 대화할까요?" })).toBeInTheDocument();
    expect(await screen.findByText("영어 수업 자료가 준비됐어요.")).toBeInTheDocument();
    expect(screen.queryByText(LESSON_BODY, { exact: false })).not.toBeInTheDocument();
    await fireEvent.click(screen.getByRole("button", { name: "10분" }));

    expect(await screen.findByRole("region", { name: "수업 그림" })).not.toHaveTextContent(LESSON_BODY);
    expect(screen.getByRole("img", { name: "모자" })).toBeInTheDocument();
    expect(screen.getByText("10:00")).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith(
      `/api/topics/lesson?${new URLSearchParams({ interest: CHIP_TOPIC, updatedAt: UPDATED_AT })}`,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(vi.mocked(fetch).mock.calls.some(([url]) => url.endsWith("/api/generate-lesson"))).toBe(false);
    expect(screen.queryByText(INTEREST_POPUP_TITLE)).not.toBeInTheDocument();
  });

  it("automatically connects after choosing a duration and lets the tutor greet first", async () => {
    let finishConnecting;
    tutor.connect.mockReturnValueOnce(new Promise((resolve) => { finishConnecting = resolve; }));
    render(CallScreen);
    await startLesson();

    expect(await screen.findByText("선생님 준비 중...")).toBeInTheDocument();
    expect(tutor.startMic).toHaveBeenCalledTimes(1);
    expect(tutor.connect).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "시작하기" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "마이크 켜기" })).toBeDisabled();
    expect(tutor.setMuted).toHaveBeenCalledWith(true);
    expect(tutor.sendText).not.toHaveBeenCalled();

    finishConnecting();
    await waitFor(() => expect(tutor.sendText).toHaveBeenCalledWith(expect.stringContaining("Greet the learner briefly in English")));
    expect(screen.getByRole("button", { name: "통화 종료" })).toBeInTheDocument();
    expect(tutor.sendText).toHaveBeenCalledTimes(1);
    expect(tutor.setMuted).not.toHaveBeenCalledWith(false);

    expect(screen.getByRole("img", { name: /영어 선생님/ }).parentElement).not.toHaveClass("speaking");
    tutor.callbacks.onAudioStart();
    const muteButton = await screen.findByRole("button", { name: "마이크 끄기" });
    expect(muteButton).toBeEnabled();
    expect(screen.getByRole("img", { name: /영어 선생님/ }).parentElement).toHaveClass("speaking");
    tutor.callbacks.onAudioEnd();
    await flushPromises();
    expect(screen.getByRole("img", { name: /영어 선생님/ }).parentElement).not.toHaveClass("speaking");
    await fireEvent.click(muteButton);
    expect(tutor.setMuted).toHaveBeenLastCalledWith(true);
    expect(screen.getByRole("button", { name: "마이크 켜기" })).toBeEnabled();
  });

  it("allows a new duration after cancellation and ignores the old microphone request", async () => {
    let finishMic;
    tutor.startMic.mockReturnValueOnce(new Promise((resolve) => { finishMic = resolve; }));
    render(CallScreen);
    await startLesson();
    expect(await screen.findByText("마이크 준비 중...")).toBeInTheDocument();
    await fireEvent.click(screen.getByRole("button", { name: "취소" }));
    await fireEvent.click(screen.getByRole("button", { name: "10분" }));
    await screen.findByRole("button", { name: "통화 종료" });
    finishMic();
    await flushPromises();

    expect(screen.getByText("10:00")).toBeInTheDocument();
    expect(tutor.stop).toHaveBeenCalledTimes(1);
    expect(tutor.connect).toHaveBeenCalledTimes(1);
    expect(tutor.sendText).toHaveBeenCalledTimes(1);
  });

  it("changes illustrations with live speech even when captions are disabled", async () => {
    render(CallScreen);
    await startLesson();
    await screen.findByRole("button", { name: "통화 종료" });
    await fireEvent.click(screen.getByRole("button", { name: "튜터 자막" }));
    const ts = Date.now();
    tutor.callbacks.onTranscript({ speaker: "model", text: "Can you find", ts });
    tutor.callbacks.onTranscript({ speaker: "model", text: "red?", ts: ts + 50 });
    const red = await screen.findByRole("button", { name: "빨간색 풍선" });
    expect(screen.getAllByRole("button", { name: /풍선/ })).toHaveLength(3);
    await fireEvent.click(red);
    expect(red).toHaveTextContent("✦");
    tutor.callbacks.onTranscript({ speaker: "user", text: "Yes!", ts: ts + 100 });
    await flushPromises();
    expect(red).toBeInTheDocument();
    tutor.callbacks.onTranscript({ speaker: "model", text: "Let's jump like a rabbit!", ts: ts + 200 });
    expect(await screen.findByRole("img", { name: "토끼" })).toHaveClass("hop");
    expect(screen.queryByRole("button", { name: "빨간색 풍선" })).toBeNull();
  });

  it("streams both captions independently and keeps hidden speech in the history", async () => {
    render(CallScreen);
    await startLesson();
    await screen.findByRole("button", { name: "통화 종료" });
    const tutorSwitch = screen.getByRole("button", { name: "튜터 자막" });
    const userSwitch = screen.getByRole("button", { name: "나 자막" });
    const captions = screen.getByRole("region", { name: "실시간 자막" });
    const scene = screen.getByRole("region", { name: "수업 그림" });
    expect(scene).not.toContainElement(captions);
    expect(scene).not.toHaveTextContent(LESSON_BODY);
    expect(tutor.setSystemInstruction).toHaveBeenCalledWith(expect.stringContaining(LESSON_BODY));
    const ts = Date.now();
    tutor.callbacks.onTranscript({ speaker: "model", text: "How are", ts });
    tutor.callbacks.onTranscript({ speaker: "model", text: "you?", ts: ts + 100 });
    tutor.callbacks.onTranscript({ speaker: "user", text: "Fine.", ts: ts + 200 });
    await flushPromises();
    expect(captions).toHaveTextContent("How are you?");
    expect(captions).toHaveTextContent("Fine.");
    await fireEvent.click(userSwitch);
    tutor.callbacks.onTranscript({ speaker: "user", text: "Thank you.", ts: ts + 300 });
    await flushPromises();
    expect(captions).not.toHaveTextContent("Thank you.");
    expect(captions).toHaveTextContent("How are you?");
    await fireEvent.click(tutorSwitch);
    await fireEvent.click(userSwitch);
    expect(captions).toHaveTextContent("Thank you.");
    expect(captions).not.toHaveTextContent("How are you?");
    await fireEvent.click(screen.getByLabelText("Toggle chat"));
    expect(screen.getByRole("dialog", { name: "대화 기록" })).toHaveTextContent("Thank you.");
    window.history.back();
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "대화 기록" })).toBeNull());
  });

  it("returns from history via the arrow or browser back without interrupting the call", async () => {
    render(CallScreen);
    await startLesson();
    await screen.findByRole("button", { name: "통화 종료" });
    const openHistory = () => fireEvent.click(screen.getByLabelText("Toggle chat"));
    await openHistory();
    await fireEvent.click(screen.getByRole("button", { name: "대화 화면으로 돌아가기" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "대화 기록" })).toBeNull());
    await openHistory();
    window.history.back();
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "대화 기록" })).toBeNull());
    expect(screen.getByRole("button", { name: "통화 종료" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "모자" })).toBeInTheDocument();
    expect(tutor.stop).not.toHaveBeenCalled();
    expect(tutor.connect).toHaveBeenCalledTimes(1);
  });

  it("loads a fresh lesson after going back from the scene", async () => {
    render(CallScreen);
    await startLesson();
    await screen.findByRole("button", { name: "통화 종료" });
    expect(screen.getByRole("img", { name: "모자" })).toBeInTheDocument();
    expect(tutor.sendText).toHaveBeenCalledTimes(1);

    vi.mocked(Math.random).mockReturnValue(0.5);
    window.history.back();
    await screen.findByText(INTEREST_POPUP_TITLE);
    expect(screen.queryByText(LESSON_BODY, { exact: false })).not.toBeInTheDocument();

    let resolveLesson;
    lessonResponse.mockReturnValueOnce(new Promise((resolve) => { resolveLesson = resolve; }));
    const nextTopic = PUBLISHED_TOPICS[25];
    const nextBody = "Should the bear wear a hat?";
    await startLesson(null);

    expect(screen.getByText("준비된 영어 수업 자료를 불러오는 중이에요.")).toBeInTheDocument();
    await fireEvent.click(screen.getByRole("button", { name: "5분" }));
    expect(screen.getByRole("dialog", { name: "수업 준비 중" })).toBeInTheDocument();
    expect(screen.getByText("준비된 영어 수업 자료를 불러오는 중이에요.")).toBeInTheDocument();
    expect(screen.queryByText("Today's Scenario")).not.toBeInTheDocument();
    expect(fetch).toHaveBeenLastCalledWith(
      `/api/topics/lesson?${new URLSearchParams({ interest: nextTopic, updatedAt: UPDATED_AT })}`,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );

    resolveLesson({ ok: true, json: async () => ({ lessonMaterial: `The Bear’s Hat\n${nextBody}` }) });
    expect(await screen.findByRole("img", { name: "곰인형" })).toBeInTheDocument();
    expect(screen.queryByText(nextBody, { exact: false })).toBeNull();
    expect(screen.queryByText(nextTopic)).toBeNull();
    await screen.findByRole("button", { name: "통화 종료" });
    expect(tutor.sendText).toHaveBeenCalledTimes(2);
    window.history.back();
    await screen.findByText(INTEREST_POPUP_TITLE);
  });

  it("ignores an earlier response that arrives during loading for a different topic", async () => {
    let resolveFirst;
    let resolveSecond;
    lessonResponse
      .mockReturnValueOnce(new Promise((resolve) => { resolveFirst = resolve; }))
      .mockReturnValueOnce(new Promise((resolve) => { resolveSecond = resolve; }));
    render(CallScreen);
    await startLesson();

    vi.mocked(Math.random).mockReturnValue(0.5);
    window.history.back();
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "수업 준비 중" })).toBeNull());
    await startLesson();
    resolveFirst({ ok: true, json: async () => ({ lessonMaterial: `A Little Hat\n${LESSON_BODY}` }) });
    await flushPromises();

    expect(screen.getByText("준비된 영어 수업 자료를 불러오는 중이에요.")).toBeInTheDocument();
    expect(screen.queryByText(LESSON_BODY, { exact: false })).not.toBeInTheDocument();
    resolveSecond({ ok: true, json: async () => ({ lessonMaterial: "The Bear’s Hat\nShould the bear wear a hat?" }) });
    expect(await screen.findByRole("img", { name: "곰인형" })).toBeInTheDocument();
    expect(screen.queryByText(LESSON_BODY, { exact: false })).toBeNull();
  });

  it("keeps the topic available for retry after a failed lesson request", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const lessonBody = "We can give the doll a hat.";
    lessonResponse.mockResolvedValueOnce({
      ok: false, status: 502, text: async () => "Failed to generate lesson",
    }).mockResolvedValueOnce({
      ok: true, json: async () => ({ lessonMaterial: `A Little Hat\n${lessonBody}` }),
    });
    render(CallScreen);

    await startLesson(null);

    expect(await screen.findByRole("alert")).toHaveTextContent("수업 자료를 불러오지 못했어요.");
    expect(screen.getByText(INTEREST_POPUP_TITLE)).toBeInTheDocument();
    expect(screen.queryByText(/Will A\.I\. Kill Translation Jobs/)).not.toBeInTheDocument();

    await fireEvent.click(screen.getByRole("button", { name: "수업 시작" }));
    await fireEvent.click(screen.getByRole("button", { name: "5분" }));

    expect(await screen.findByRole("img", { name: "모자" })).toBeInTheDocument();
    expect(screen.queryByText(lessonBody, { exact: false })).toBeNull();
    const requests = vi.mocked(fetch).mock.calls.filter(([url]) => url.includes("/api/topics/lesson?"));
    expect(requests).toHaveLength(2);
    expect(requests[0][0]).toBe(requests[1][0]);
  });

  it("reopens the duration picker after canceling a prepared lesson without opening the material", async () => {
    render(CallScreen);
    await startLesson(null);
    await fireEvent.click(screen.getByRole("button", { name: "첫 화면으로 돌아가기" }));
    expect(screen.getByRole("button", { name: "수업 시작" })).toBeEnabled();
    expect(screen.queryByText("Today's Scenario")).not.toBeInTheDocument();
    await fireEvent.click(screen.getByRole("button", { name: "수업 시작" }));
    await fireEvent.click(screen.getByRole("button", { name: "30분" }));
    expect(await screen.findByText("30:00")).toBeInTheDocument();
  });

  it.each([5, 10, 30])("stops the call at %i minutes and requests feedback only after confirming", async (minutes) => {
    localStorage.setItem("talkykids:last_session_id", "previous-session");
    localStorage.setItem("talkykids:session:previous-session", JSON.stringify([
      { speaker: "user", text: "This was a previous call.", ts: 1 },
    ]));
    const original = "I am agree with that.";
    const suggestion = "I agree with that.";
    let resolveFeedback;
    feedbackResponse.mockReturnValue(new Promise((resolve) => { resolveFeedback = resolve; }));
    render(CallScreen);
    await startLesson(null);

    vi.useFakeTimers();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(screen.getByText("00:00")).toBeInTheDocument();
    expect(tutor.connect).not.toHaveBeenCalled();
    await fireEvent.click(screen.getByRole("button", { name: `${minutes}분` }));
    await flushPromises();
    tutor.callbacks.onTranscript({ speaker: "model", text: "Do you agree?", ts: Date.now() });
    await fireEvent.click(screen.getByRole("button", { name: "나 자막" }));
    tutor.callbacks.onTranscript({ speaker: "user", text: original, ts: Date.now() + 1000 });

    await vi.advanceTimersByTimeAsync(minutes * 60_000 - 1000);
    expect(screen.getByText("00:01")).toBeInTheDocument();
    expect(tutor.stop).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1000);
    expect(tutor.stop).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("timer", { name: "남은 통화 시간" })).toHaveTextContent("00:00");
    expect(screen.getByRole("dialog", { name: "통화가 종료되었어요" })).toBeInTheDocument();
    expect(feedbackResponse).not.toHaveBeenCalled();
    expect(screen.queryByText("말하기 피드백")).not.toBeInTheDocument();

    await fireEvent.click(screen.getByRole("button", { name: "확인" }));
    expect(screen.getByText("이번 수업에서 말한 표현을 살펴보고 있어요.")).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith("/api/conversation-feedback", expect.objectContaining({
      body: JSON.stringify({ utterances: [original] }),
    }));
    resolveFeedback({
      ok: true,
      json: async () => ({
        items: [{ kind: "correction", original, suggestion, explanation: "agree는 동사로 바로 써요." }],
      }),
    });
    await flushPromises();
    expect(screen.getByText(suggestion)).toBeInTheDocument();
    await fireEvent.click(screen.getByRole("button", { name: "같은 주제로 다시 연습" }));
    await flushPromises();
    expect(tutor.sendText).toHaveBeenCalledTimes(2);
  });

  it("keeps the remaining time and transcript when the voice connection resumes", async () => {
    feedbackResponse.mockResolvedValue({ ok: true, json: async () => ({ items: [] }) });
    render(CallScreen);
    await startLesson(30);
    const end = await screen.findByRole("button", { name: "통화 종료" });
    const start = Date.now();
    tutor.callbacks.onTranscript({ speaker: "user", text: "I like to work at home.", ts: start });
    tutor.resumeHandle = "resume-token";
    tutor.callbacks.onStatus("closed");
    await waitFor(() => expect(tutor.connect).toHaveBeenLastCalledWith({
      ephemeralToken: "auth_tokens/test",
      resumeHandle: "resume-token",
    }));
    expect(tutor.sendText).toHaveBeenCalledTimes(1);
    expect(tutor.stop).not.toHaveBeenCalled();
    expect(screen.queryByText("통화가 종료되었어요")).not.toBeInTheDocument();
    tutor.callbacks.onTranscript({ speaker: "user", text: "The office is too loud.", ts: start + 6000 });
    await fireEvent.click(end);
    await fireEvent.click(screen.getByRole("button", { name: "종료" }));
    await fireEvent.click(screen.getByRole("button", { name: "확인" }));
    expect(fetch).toHaveBeenCalledWith("/api/conversation-feedback", expect.objectContaining({
      body: JSON.stringify({ utterances: ["I like to work at home.", "The office is too loud."] }),
    }));
  });
});
