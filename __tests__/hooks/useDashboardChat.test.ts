import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ChatSession, Message } from "@/types/dashboard";
import {
    resetNavigationMocks,
    routerMock,
} from "@/__tests__/helpers/nextNavigation";
import { deleteChatSession, fetchChatSessions } from "@/utils/dashboardApi";
import { useDashboardChat } from "@/hooks/useDashboardChat";
import { useChatRuntimeStore } from "@/utils/store/chatRuntimeStore";
import {
    getStoredChatSessions,
    setStoredChatSessions,
} from "@/utils/store/chatSessionStore";
import { resetStores } from "@/utils/store/resetStores";

vi.mock(
    "next/navigation",
    async () =>
        (await import("@/__tests__/helpers/nextNavigation")).nextNavigationMock,
);

vi.mock("@/utils/dashboardApi", () => ({
    deleteChatSession: vi.fn(),
    fetchChatSessions: vi.fn(),
}));

/**
 * 테스트용 대화방 메타데이터를 만듭니다.
 * @param id 대화방 ID
 * @returns 대화방 객체
 */
function session(id: string): ChatSession {
    return { id, title: `${id} 제목`, messages: [], isLoaded: false };
}

/**
 * 테스트용 메시지를 만듭니다.
 * @param id 메시지 ID
 * @returns 메시지 객체
 */
function message(id: string): Message {
    return { id, text: id, sender: "user", timestamp: "2026-01-01T00:00:00Z" };
}

/**
 * 훅 결과의 대화방 ID 목록을 반환합니다.
 * @param ids 확인할 대화방 객체 목록
 * @returns ID 배열
 */
function idsOf(ids: { id: string }[]): string[] {
    return ids.map((s) => s.id);
}

describe("useDashboardChat", () => {
    const handleApiError = vi.fn(async () => false);

    beforeEach(() => {
        resetNavigationMocks();
        resetStores();
        vi.mocked(fetchChatSessions).mockResolvedValue([]);
        vi.mocked(deleteChatSession).mockResolvedValue(undefined);
        handleApiError.mockClear();
    });

    afterEach(() => {
        window.history.pushState({}, "", "/");
    });

    /**
     * 기본 옵션으로 훅을 렌더링합니다.
     * @param overrides 옵션 일부 재정의
     * @returns renderHook 결과
     */
    function renderChat(
        overrides: Partial<Parameters<typeof useDashboardChat>[0]> = {},
    ) {
        return renderHook(() =>
            useDashboardChat({
                initialSessions: [],
                shouldFetchSessions: false,
                handleApiError,
                ...overrides,
            }),
        );
    }

    describe("초기 목록", () => {
        it("초기 대화방 목록을 그대로 반환하는가?", () => {
            const { result } = renderChat({
                initialSessions: [session("a"), session("b")],
            });

            expect(idsOf(result.current.chatSessions)).toEqual(["a", "b"]);
        });

        it("서버 목록 조회를 요청하면 기존 목록과 합치는가?", async () => {
            vi.mocked(fetchChatSessions).mockResolvedValue([session("server")]);

            const { result } = renderChat({
                initialSessions: [session("local")],
                shouldFetchSessions: true,
            });

            await waitFor(() => {
                expect(idsOf(result.current.chatSessions)).toEqual([
                    "local",
                    "server",
                ]);
            });
        });

        it("서버 목록 조회가 실패하면 알림 처리 함수에 전달하는가?", async () => {
            const error = new Error("조회 실패");
            vi.mocked(fetchChatSessions).mockRejectedValue(error);

            renderChat({ shouldFetchSessions: true });

            await waitFor(() => {
                expect(handleApiError).toHaveBeenCalledWith(
                    error,
                    "채팅 목록 조회에 실패했습니다.",
                );
            });
        });

        it("로그인 사용자의 로컬 저장 목록을 복원하고 임시(temp-) 대화방은 제외하는가?", async () => {
            setStoredChatSessions(10, [session("saved"), session("temp-x")]);

            const { result } = renderChat({ employeeId: 10 });

            await waitFor(() => {
                expect(idsOf(result.current.chatSessions)).toEqual(["saved"]);
            });
        });

        it("서버에서 전송 중인 새 대화방은 목록 맨 앞에 보이는가?", () => {
            const { result } = renderChat({ initialSessions: [session("a")] });

            act(() => {
                useChatRuntimeStore
                    .getState()
                    .promoteTempSession("temp-1", session("new"));
            });

            expect(idsOf(result.current.chatSessions)).toEqual(["new", "a"]);
        });
    });

    describe("사이드바 동작", () => {
        it("handleNewChat 은 /chat 으로 이동하고 새 채팅 리셋 키를 올리는가?", () => {
            const { result } = renderChat();

            act(() => {
                result.current.handleNewChat();
            });

            expect(routerMock.push).toHaveBeenCalledWith("/chat");
            expect(result.current.newChatResetKey).toBe(1);
        });

        it("handleSelectChat 은 대화방 경로로 이동하고 임시 대화방은 무시하는가?", () => {
            const { result } = renderChat();

            act(() => {
                result.current.handleSelectChat("a b");
            });
            act(() => {
                result.current.handleSelectChat("temp-1");
            });

            expect(routerMock.push).toHaveBeenCalledTimes(1);
            expect(routerMock.push).toHaveBeenCalledWith("/chat/a%20b");
        });

        it("addSessionToSidebar 는 없는 대화방만 맨 앞에 추가하는가?", () => {
            const { result } = renderChat({ initialSessions: [session("a")] });

            act(() => {
                result.current.addSessionToSidebar(session("b"));
                result.current.addSessionToSidebar(session("a"));
            });

            expect(idsOf(result.current.chatSessions)).toEqual(["b", "a"]);
        });

        it("getSessionTitle 은 대화방 제목을 반환하고 없으면 undefined 를 반환하는가?", () => {
            const { result } = renderChat({ initialSessions: [session("a")] });

            expect(result.current.getSessionTitle("a")).toBe("a 제목");
            expect(result.current.getSessionTitle("zzz")).toBeUndefined();
        });

        it("replyBanner 는 스토어 값을 따르고 setReplyBanner 로 바꿀 수 있는가?", () => {
            const { result } = renderChat();
            const banner = { title: "방", preview: "답변" } as never;

            act(() => {
                result.current.setReplyBanner(banner);
            });

            expect(result.current.replyBanner).toBe(banner);
        });

        it("clearChatState 는 목록과 런타임을 비우고 대화 경로이면 /chat 으로 이동하는가?", () => {
            window.history.pushState({}, "", "/chat/a");
            const { result } = renderChat({ initialSessions: [session("a")] });
            useChatRuntimeStore
                .getState()
                .appendRuntimeMessage("a", message("m1"));

            act(() => {
                result.current.clearChatState();
            });

            expect(result.current.chatSessions).toEqual([]);
            expect(useChatRuntimeStore.getState().runtimeMessages).toEqual({});
            expect(routerMock.replace).toHaveBeenCalledWith("/chat");
        });
    });

    describe("대화방 삭제", () => {
        it("확인을 취소하면 서버 삭제를 요청하지 않는가?", async () => {
            vi.mocked(confirm).mockReturnValue(false);
            const { result } = renderChat({ initialSessions: [session("a")] });

            await act(async () => {
                await result.current.handleDeleteChat("a");
            });

            expect(deleteChatSession).not.toHaveBeenCalled();
            expect(idsOf(result.current.chatSessions)).toEqual(["a"]);
        });

        it("삭제에 성공하면 목록에서 제거하고 서버에 삭제를 요청하는가?", async () => {
            const { result } = renderChat({
                initialSessions: [session("a"), session("b")],
            });

            await act(async () => {
                await result.current.handleDeleteChat("a");
            });

            expect(deleteChatSession).toHaveBeenCalledWith("a");
            expect(idsOf(result.current.chatSessions)).toEqual(["b"]);
            expect(handleApiError).not.toHaveBeenCalled();
        });

        it("보고 있던 대화방을 삭제하면 /chat 으로 교체 이동하는가?", async () => {
            window.history.pushState({}, "", "/chat/a");
            const { result } = renderChat({ initialSessions: [session("a")] });

            await act(async () => {
                await result.current.handleDeleteChat("a");
            });

            expect(routerMock.replace).toHaveBeenCalledWith("/chat");
        });

        it("삭제에 실패하면 원래 위치에 되돌리고 알림 처리 함수를 호출하는가?", async () => {
            const error = new Error("삭제 실패");
            vi.mocked(deleteChatSession).mockRejectedValue(error);
            const { result } = renderChat({
                initialSessions: [session("a"), session("b"), session("c")],
            });

            await act(async () => {
                await result.current.handleDeleteChat("b");
            });

            expect(idsOf(result.current.chatSessions)).toEqual(["a", "b", "c"]);
            expect(handleApiError).toHaveBeenCalledWith(
                error,
                "채팅방 삭제에 실패했습니다.",
                true,
            );
        });

        it("삭제 실패 시 대기 세션이 앞에 있어도 목록 안의 원래 위치로 복원하는가?", async () => {
            vi.mocked(deleteChatSession).mockRejectedValue(new Error("실패"));
            useChatRuntimeStore
                .getState()
                .promoteTempSession("temp-1", session("p"));
            const { result } = renderChat({
                initialSessions: [session("a"), session("b"), session("c")],
            });
            expect(idsOf(result.current.chatSessions)).toEqual([
                "p",
                "a",
                "b",
                "c",
            ]);

            await act(async () => {
                await result.current.handleDeleteChat("b");
            });

            expect(idsOf(result.current.chatSessions)).toEqual([
                "p",
                "a",
                "b",
                "c",
            ]);
        });

        it("삭제 실패 시 삭제 전에 있던 대화방의 런타임 메시지를 복원하는가?", async () => {
            vi.mocked(deleteChatSession).mockRejectedValue(new Error("실패"));
            const { result } = renderChat({
                initialSessions: [session("a"), session("b")],
            });
            useChatRuntimeStore
                .getState()
                .appendRuntimeMessage("b", message("unsent"));

            await act(async () => {
                await result.current.handleDeleteChat("b");
            });

            expect(
                useChatRuntimeStore
                    .getState()
                    .runtimeMessages["b"]?.map((m) => m.id),
            ).toEqual(["unsent"]);
        });

        it("삭제 성공 시 런타임 메시지는 정리된 상태로 남는가?", async () => {
            const { result } = renderChat({ initialSessions: [session("a")] });
            useChatRuntimeStore
                .getState()
                .appendRuntimeMessage("a", message("m1"));

            await act(async () => {
                await result.current.handleDeleteChat("a");
            });

            expect(
                useChatRuntimeStore.getState().runtimeMessages["a"],
            ).toBeUndefined();
        });

        it("로그인 사용자의 삭제 결과는 로컬 저장 목록에도 반영되는가?", async () => {
            setStoredChatSessions(10, [session("a"), session("b")]);
            const { result } = renderChat({ employeeId: 10 });
            await waitFor(() => {
                expect(idsOf(result.current.chatSessions)).toEqual(["a", "b"]);
            });

            await act(async () => {
                await result.current.handleDeleteChat("a");
            });

            expect(idsOf(getStoredChatSessions(10))).toEqual(["b"]);
        });
    });
});
