import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import ChatRoomClient from "@/components/dashboard/ChatRoomClient";
import {
    DashboardShellProvider,
    type DashboardShellContextValue,
} from "@/components/dashboard/DashboardShellContext";
import type { Message } from "@/types/dashboard";
import { askToLlm, createChatSession } from "@/utils/dashboardApi";
import { getPreferences, notifyChatResponseReady } from "@/utils/preferences";
import { ThemeMode } from "@/utils/store/preferenceStore";
import { useChatRuntimeStore } from "@/utils/store/chatRuntimeStore";
import { createHttpError } from "@/__tests__/helpers/http";
import {
    resetNavigationMocks,
    setMockPathname,
} from "@/__tests__/helpers/nextNavigation";

vi.mock(
    "next/navigation",
    async () =>
        (await import("@/__tests__/helpers/nextNavigation")).nextNavigationMock,
);

vi.mock("@/utils/dashboardApi", () => ({
    askToLlm: vi.fn(),
    createChatSession: vi.fn(),
}));

vi.mock("@/utils/preferences", () => ({
    getPreferences: vi.fn(),
    notifyChatResponseReady: vi.fn(),
}));

const INPUT_PLACEHOLDER = "무엇이든 물어보세요...";
const SHELL_TITLE = "채팅 제목";
const ISO_OLD = "2026-03-01T09:00:00+09:00";
const ISO_NEW = "2026-03-01T10:00:00+09:00";

/**
 * 테스트용 대시보드 셸 컨텍스트 값을 만듭니다.
 * @param overrides 기본값을 덮어쓸 필드
 * @returns 셸 컨텍스트 값
 */
function createShell(
    overrides: Partial<DashboardShellContextValue> = {},
): DashboardShellContextValue {
    return {
        companyName: "테스트 회사",
        newChatResetKey: 0,
        openFilePicker: vi.fn(),
        addSessionToSidebar: vi.fn(),
        getSessionTitle: vi.fn(() => SHELL_TITLE),
        isSettingsOpenRef: { current: false },
        handleApiError: vi.fn(async () => false),
        ...overrides,
    };
}

/**
 * 셸 컨텍스트로 감싼 ChatRoomClient 를 렌더링합니다.
 * @param shell 셸 컨텍스트 값
 * @param props ChatRoomClient props
 * @returns render 결과
 */
function renderRoom(
    shell: DashboardShellContextValue,
    props: { chatId?: string; initialMessages?: Message[] } = {},
) {
    return render(
        <DashboardShellProvider value={shell}>
            <ChatRoomClient {...props} />
        </DashboardShellProvider>,
    );
}

/**
 * 입력창에 질문을 입력하고 Enter 를 눌러 전송합니다.
 * @param text 질문 내용
 */
function typeAndSend(text: string) {
    const textarea = screen.getByPlaceholderText(INPUT_PLACEHOLDER);
    fireEvent.change(textarea, { target: { value: text } });
    fireEvent.keyDown(textarea, { key: "Enter" });
}

/**
 * AI 답변 메시지를 만듭니다.
 * @param text 답변 내용
 * @returns 답변 메시지
 */
function createBotMessage(text: string): Message {
    return { id: `bot-${text}`, text, sender: "bot", timestamp: ISO_NEW };
}

/**
 * 런타임 스토어에 메시지를 미리 넣습니다.
 * @param chatId 대화방 ID
 * @param messages 런타임 메시지
 */
function seedRuntime(chatId: string, messages: Message[]) {
    useChatRuntimeStore.setState({ runtimeMessages: { [chatId]: messages } });
}

describe("ChatRoomClient", () => {
    beforeEach(() => {
        resetNavigationMocks();
        setMockPathname("/");
        window.history.replaceState(null, "", "/");
        useChatRuntimeStore.getState().resetRuntime();
        vi.mocked(getPreferences).mockReturnValue({
            darkMode: ThemeMode.Light,
            notifications: true,
        });
        // 기본값은 사용자가 대화방을 보고 있는 상태
        vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
        vi.spyOn(document, "hasFocus").mockReturnValue(true);
    });

    describe("새 채팅 전송", () => {
        it("임시 ID 로 보여준 뒤 서버 ID 로 승격하고 URL 과 사이드바를 갱신하는가?", async () => {
            vi.mocked(createChatSession).mockResolvedValue({
                id: "new-uuid",
                title: "서버 제목",
                messages: [],
                isLoaded: true,
            });
            vi.mocked(askToLlm).mockResolvedValue(
                createBotMessage("답변입니다"),
            );
            const replaceSpy = vi.spyOn(window.history, "replaceState");
            const shell = createShell();
            renderRoom(shell);

            typeAndSend("질문 A");

            await waitFor(() =>
                expect(askToLlm).toHaveBeenCalledWith("new-uuid", "질문 A"),
            );
            expect(createChatSession).toHaveBeenCalledWith("질문 A");
            expect(replaceSpy).toHaveBeenCalledWith(null, "", "/chat/new-uuid");
            expect(shell.addSessionToSidebar).toHaveBeenCalledWith(
                expect.objectContaining({
                    id: "new-uuid",
                    title: "서버 제목",
                    isLoaded: false,
                }),
            );
            expect(await screen.findByText("답변입니다")).toBeDefined();
            expect(screen.getByText("질문 A")).toBeDefined();

            const { runtimeMessages, sendingChatId } =
                useChatRuntimeStore.getState();
            expect(Object.keys(runtimeMessages)).toEqual(["new-uuid"]);
            expect(runtimeMessages["new-uuid"].map((m) => m.text)).toEqual([
                "질문 A",
                "답변입니다",
            ]);
            expect(sendingChatId).toBeNull();
        });

        it("세션 생성에 실패하면 임시 메시지를 롤백하고 에러 처리를 위임하는가?", async () => {
            const error = createHttpError(500, { message: "서버 오류" });
            vi.mocked(createChatSession).mockRejectedValue(error);
            const shell = createShell();
            renderRoom(shell);

            typeAndSend("실패할 질문");

            await waitFor(() =>
                expect(useChatRuntimeStore.getState().sendingChatId).toBeNull(),
            );
            expect(shell.handleApiError).toHaveBeenCalledWith(
                error,
                "메시지 전송에 실패했습니다.",
                true,
            );
            expect(askToLlm).not.toHaveBeenCalled();
            expect(shell.addSessionToSidebar).not.toHaveBeenCalled();
            expect(useChatRuntimeStore.getState().runtimeMessages).toEqual({});
            expect(screen.queryByText("실패할 질문")).toBeNull();
        });

        it("제목 길이 제한(50자)과 같은 첫 질문은 잘리지 않고 그대로 전송하는가?", async () => {
            const question = "가".repeat(50);
            vi.mocked(createChatSession).mockResolvedValue({
                id: "new-uuid",
                title: "",
                messages: [],
                isLoaded: true,
            });
            vi.mocked(askToLlm).mockResolvedValue(createBotMessage("답변"));
            renderRoom(createShell());

            typeAndSend(question);

            await waitFor(() =>
                expect(askToLlm).toHaveBeenCalledWith("new-uuid", question),
            );
            expect(createChatSession).toHaveBeenCalledWith(question);
        });

        it("제목 길이 제한(50자)을 넘는 첫 질문은 제목만 잘라 보내고 질문 원문은 그대로 사용하는가?", async () => {
            const question = "나".repeat(60);
            vi.mocked(createChatSession).mockResolvedValue({
                id: "new-uuid",
                title: "",
                messages: [],
                isLoaded: true,
            });
            vi.mocked(askToLlm).mockResolvedValue(createBotMessage("답변"));
            const shell = createShell();
            renderRoom(shell);

            typeAndSend(question);

            await waitFor(() =>
                expect(askToLlm).toHaveBeenCalledWith("new-uuid", question),
            );
            expect(createChatSession).toHaveBeenCalledWith("나".repeat(50));
            expect(shell.addSessionToSidebar).toHaveBeenCalledWith(
                expect.objectContaining({ title: "나".repeat(50) }),
            );
            expect(screen.getByText(question)).toBeDefined();
        });

        it("제목을 자를 때 이모지(서로게이트 쌍)가 걸치면 통째로 제외하고 쪼개지 않는가?", async () => {
            // 49 코드 단위 + 이모지(2 코드 단위) = 51 이므로 이모지는 제목에서 제외
            const question = `${"a".repeat(49)}😀b`;
            vi.mocked(createChatSession).mockResolvedValue({
                id: "new-uuid",
                title: "",
                messages: [],
                isLoaded: true,
            });
            vi.mocked(askToLlm).mockResolvedValue(createBotMessage("답변"));
            renderRoom(createShell());

            typeAndSend(question);

            await waitFor(() =>
                expect(createChatSession).toHaveBeenCalledTimes(1),
            );
            const title = vi.mocked(createChatSession).mock.calls[0][0] ?? "";
            expect(title).toBe("a".repeat(49));
            expect(title.length).toBe(49);
            expect(/[\uD800-\uDBFF]$/.test(title)).toBe(false);
        });
    });

    describe("기존 채팅 전송", () => {
        it("기존 대화방에 질문을 보내고 답변을 화면에 추가하는가?", async () => {
            vi.mocked(askToLlm).mockResolvedValue(
                createBotMessage("후속 답변"),
            );
            window.history.replaceState(null, "", "/chat/chat-1");
            setMockPathname("/chat/chat-1");
            renderRoom(createShell(), {
                chatId: "chat-1",
                initialMessages: [],
            });

            typeAndSend("후속 질문");

            expect(await screen.findByText("후속 답변")).toBeDefined();
            expect(askToLlm).toHaveBeenCalledWith("chat-1", "후속 질문");
            expect(createChatSession).not.toHaveBeenCalled();
            expect(screen.getByText("후속 질문")).toBeDefined();
        });

        it("답변 요청이 실패하면 오류 안내 메시지를 추가하고 질문은 유지하는가?", async () => {
            const error = createHttpError(500);
            vi.mocked(askToLlm).mockRejectedValue(error);
            window.history.replaceState(null, "", "/chat/chat-1");
            setMockPathname("/chat/chat-1");
            const shell = createShell();
            renderRoom(shell, { chatId: "chat-1", initialMessages: [] });

            typeAndSend("실패 질문");

            expect(
                await screen.findByText(
                    "답변을 받지 못했습니다. 잠시 후 다시 시도해주세요.",
                ),
            ).toBeDefined();
            expect(shell.handleApiError).toHaveBeenCalledWith(
                error,
                "메시지 전송에 실패했습니다.",
                false,
            );
            expect(screen.getByText("실패 질문")).toBeDefined();
            expect(
                useChatRuntimeStore.getState().runtimeMessages["chat-1"],
            ).toHaveLength(2);
        });

        it("세션 만료로 판단되면 오류 안내 메시지를 추가하지 않는가?", async () => {
            vi.mocked(askToLlm).mockRejectedValue(createHttpError(401));
            window.history.replaceState(null, "", "/chat/chat-1");
            setMockPathname("/chat/chat-1");
            const shell = createShell({
                handleApiError: vi.fn(async () => true),
            });
            renderRoom(shell, { chatId: "chat-1", initialMessages: [] });

            typeAndSend("만료 질문");

            await waitFor(() =>
                expect(useChatRuntimeStore.getState().sendingChatId).toBeNull(),
            );
            expect(shell.handleApiError).toHaveBeenCalledWith(
                expect.anything(),
                "메시지 전송에 실패했습니다.",
                false,
            );
            expect(
                screen.queryByText(
                    "답변을 받지 못했습니다. 잠시 후 다시 시도해주세요.",
                ),
            ).toBeNull();
        });

        it("답변을 기다리는 동안 다시 Enter 를 눌러도 질문을 한 번만 보내는가?", async () => {
            vi.mocked(askToLlm).mockReturnValue(new Promise(() => {}));
            window.history.replaceState(null, "", "/chat/chat-1");
            setMockPathname("/chat/chat-1");
            renderRoom(createShell(), {
                chatId: "chat-1",
                initialMessages: [],
            });

            typeAndSend("첫 질문");
            await waitFor(() => expect(askToLlm).toHaveBeenCalledTimes(1));

            typeAndSend("두 번째 질문");

            expect(askToLlm).toHaveBeenCalledTimes(1);
            expect(screen.getByText("답변을 생성하는 중...")).toBeDefined();
        });
    });

    describe("다른 화면에 있을 때 답변 알림", () => {
        it("다른 탭이나 창에 있으면 알림을 보내고 답변 배너 상태를 저장하는가?", async () => {
            vi.mocked(askToLlm).mockResolvedValue(
                createBotMessage("A라인 가동률은 92%입니다."),
            );
            window.history.replaceState(null, "", "/chat/chat-1");
            setMockPathname("/chat/chat-1");
            vi.spyOn(document, "hasFocus").mockReturnValue(false);
            renderRoom(createShell(), {
                chatId: "chat-1",
                initialMessages: [],
            });

            typeAndSend("질문");

            await waitFor(() =>
                expect(notifyChatResponseReady).toHaveBeenCalledWith(
                    SHELL_TITLE,
                    "A라인 가동률은 92%입니다.",
                ),
            );
            expect(useChatRuntimeStore.getState().replyBanner).toEqual({
                sessionId: "chat-1",
                title: SHELL_TITLE,
                preview: "A라인 가동률은 92%입니다.",
            });
        });

        it("배너 미리보기는 줄바꿈을 공백으로 바꾸고 75자까지만 보여주는가?", async () => {
            const longAnswer = `첫 줄\n${"가".repeat(100)}`;
            vi.mocked(askToLlm).mockResolvedValue(createBotMessage(longAnswer));
            window.history.replaceState(null, "", "/chat/chat-1");
            setMockPathname("/chat/chat-1");
            vi.spyOn(document, "hasFocus").mockReturnValue(false);
            renderRoom(createShell(), {
                chatId: "chat-1",
                initialMessages: [],
            });

            typeAndSend("긴 질문");

            await waitFor(() =>
                expect(
                    useChatRuntimeStore.getState().replyBanner,
                ).not.toBeNull(),
            );
            const preview =
                useChatRuntimeStore.getState().replyBanner?.preview ?? "";
            expect(preview).toBe(`첫 줄 ${"가".repeat(100)}`.slice(0, 75));
        });

        it("알림 설정이 꺼져 있으면 배너와 알림을 만들지 않는가?", async () => {
            vi.mocked(getPreferences).mockReturnValue({
                darkMode: ThemeMode.Light,
                notifications: false,
            });
            vi.mocked(askToLlm).mockResolvedValue(createBotMessage("답변"));
            window.history.replaceState(null, "", "/chat/chat-1");
            setMockPathname("/chat/chat-1");
            vi.spyOn(document, "hasFocus").mockReturnValue(false);
            renderRoom(createShell(), {
                chatId: "chat-1",
                initialMessages: [],
            });

            typeAndSend("질문");

            expect(await screen.findByText("답변")).toBeDefined();
            expect(notifyChatResponseReady).not.toHaveBeenCalled();
            expect(useChatRuntimeStore.getState().replyBanner).toBeNull();
        });

        it("대화방을 보고 있으면 배너를 만들지 않는가?", async () => {
            vi.mocked(askToLlm).mockResolvedValue(createBotMessage("답변"));
            window.history.replaceState(null, "", "/chat/chat-1");
            setMockPathname("/chat/chat-1");
            renderRoom(createShell(), {
                chatId: "chat-1",
                initialMessages: [],
            });

            typeAndSend("질문");

            expect(await screen.findByText("답변")).toBeDefined();
            expect(notifyChatResponseReady).not.toHaveBeenCalled();
            expect(useChatRuntimeStore.getState().replyBanner).toBeNull();
        });

        it("다른 경로에 있으면 대화방을 보고 있어도 배너를 만드는가?", async () => {
            vi.mocked(askToLlm).mockResolvedValue(createBotMessage("답변"));
            // 현재 주소가 대화방 경로가 아니면 떠나 있는 것으로 판단
            renderRoom(createShell(), {
                chatId: "chat-1",
                initialMessages: [],
            });

            typeAndSend("질문");

            await waitFor(() =>
                expect(
                    useChatRuntimeStore.getState().replyBanner,
                ).not.toBeNull(),
            );
        });

        it("탭이 숨겨져 있으면 대화방을 보고 있어도 배너를 만드는가?", async () => {
            vi.mocked(askToLlm).mockResolvedValue(createBotMessage("답변"));
            window.history.replaceState(null, "", "/chat/chat-1");
            setMockPathname("/chat/chat-1");
            vi.spyOn(document, "visibilityState", "get").mockReturnValue(
                "hidden",
            );
            renderRoom(createShell(), {
                chatId: "chat-1",
                initialMessages: [],
            });

            typeAndSend("질문");

            await waitFor(() =>
                expect(
                    useChatRuntimeStore.getState().replyBanner,
                ).not.toBeNull(),
            );
        });

        it("설정창이 열려 있으면 대화방을 보고 있어도 배너를 만드는가?", async () => {
            vi.mocked(askToLlm).mockResolvedValue(createBotMessage("답변"));
            window.history.replaceState(null, "", "/chat/chat-1");
            setMockPathname("/chat/chat-1");
            renderRoom(createShell({ isSettingsOpenRef: { current: true } }), {
                chatId: "chat-1",
                initialMessages: [],
            });

            typeAndSend("질문");

            await waitFor(() =>
                expect(
                    useChatRuntimeStore.getState().replyBanner,
                ).not.toBeNull(),
            );
        });
    });

    describe("질문 중복 표시 (서버 내역과 런타임 메시지 병합)", () => {
        it("이전에 같은 질문이 있어도 새로 보낸 질문 말풍선은 표시하는가?", () => {
            seedRuntime("chat-1", [
                {
                    id: "user-1",
                    text: "같은 질문",
                    sender: "user",
                    timestamp: ISO_NEW,
                },
            ]);
            renderRoom(createShell(), {
                chatId: "chat-1",
                initialMessages: [
                    {
                        id: "srv-1",
                        text: "같은 질문",
                        sender: "user",
                        timestamp: ISO_OLD,
                    },
                    {
                        id: "srv-2",
                        text: "이전 답변",
                        sender: "bot",
                        timestamp: ISO_OLD,
                    },
                ],
            });

            expect(screen.getAllByText("같은 질문")).toHaveLength(2);
        });

        it("서버 내역이 오차 범위(60초)보다 2분 이상 이르면 같은 질문으로 보지 않는가?", () => {
            seedRuntime("chat-1", [
                {
                    id: "user-1",
                    text: "반복 질문",
                    sender: "user",
                    timestamp: ISO_NEW,
                },
            ]);
            renderRoom(createShell(), {
                chatId: "chat-1",
                initialMessages: [
                    {
                        id: "srv-1",
                        text: "반복 질문",
                        sender: "user",
                        timestamp: "2026-03-01T09:58:00+09:00",
                    },
                ],
            });

            expect(screen.getAllByText("반복 질문")).toHaveLength(2);
        });

        it("서버에 저장된 사본은 같은 질문의 런타임 메시지 중복을 제거하는가?", () => {
            seedRuntime("chat-1", [
                {
                    id: "user-2",
                    text: "방금 질문",
                    sender: "user",
                    timestamp: ISO_NEW,
                },
            ]);
            renderRoom(createShell(), {
                chatId: "chat-1",
                initialMessages: [
                    {
                        id: "srv-1",
                        text: "방금 질문",
                        sender: "user",
                        timestamp: "2026-03-01T10:00:02+09:00",
                    },
                ],
            });

            expect(screen.getAllByText("방금 질문")).toHaveLength(1);
        });

        it("서버 사본 1건은 같은 질문의 런타임 메시지 2건 중 1건만 상쇄하는가?", () => {
            seedRuntime("chat-1", [
                {
                    id: "user-3",
                    text: "중복 질문",
                    sender: "user",
                    timestamp: "2026-03-01T10:00:00+09:00",
                },
                {
                    id: "user-4",
                    text: "중복 질문",
                    sender: "user",
                    timestamp: "2026-03-01T10:00:05+09:00",
                },
            ]);
            renderRoom(createShell(), {
                chatId: "chat-1",
                initialMessages: [
                    {
                        id: "srv-3",
                        text: "중복 질문",
                        sender: "user",
                        timestamp: "2026-03-01T10:00:03+09:00",
                    },
                ],
            });

            // 서버 내역 1건 + 남은 런타임 1건
            expect(screen.getAllByText("중복 질문")).toHaveLength(2);
        });

        it("시각을 해석할 수 없으면 텍스트만 비교해 중복을 제거하는가?", () => {
            seedRuntime("chat-1", [
                {
                    id: "user-5",
                    text: "시각 없는 질문",
                    sender: "user",
                    timestamp: "잘못된 시각",
                },
            ]);
            renderRoom(createShell(), {
                chatId: "chat-1",
                initialMessages: [
                    {
                        id: "srv-5",
                        text: "시각 없는 질문",
                        sender: "user",
                        timestamp: ISO_OLD,
                    },
                ],
            });

            expect(screen.getAllByText("시각 없는 질문")).toHaveLength(1);
        });
    });
});
