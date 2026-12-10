import { beforeEach, describe, expect, it } from "vitest";
import type { ChatSession } from "@/types/dashboard";
import {
    getStoredChatSessions,
    removeStoredChatSessions,
    setStoredChatSessions,
    useChatSessionStore,
} from "@/utils/store/chatSessionStore";

/**
 * 테스트용 대화방 메타데이터를 만듭니다.
 * @param id 대화방 ID
 * @returns 대화방 객체
 */
function session(id: string): ChatSession {
    return { id, title: `${id} 제목`, messages: [], isLoaded: false };
}

describe("chatSessionStore", () => {
    beforeEach(() => {
        // 액션을 유지하도록 초기 상태(액션 포함)로 되돌림
        useChatSessionStore.setState(
            useChatSessionStore.getInitialState(),
            true,
        );
        localStorage.clear();
    });

    describe("조회와 저장", () => {
        it("저장된 적이 없는 사원은 빈 배열을 반환하는가?", () => {
            expect(getStoredChatSessions(20260041)).toEqual([]);
        });

        it("사원별로 대화방 목록을 저장하고 조회하는가?", () => {
            setStoredChatSessions(1, [session("a")]);
            setStoredChatSessions(2, [session("b"), session("c")]);

            expect(getStoredChatSessions(1).map((s) => s.id)).toEqual(["a"]);
            expect(getStoredChatSessions(2).map((s) => s.id)).toEqual([
                "b",
                "c",
            ]);
        });

        it("같은 사원의 목록은 새 목록으로 교체되는가?", () => {
            setStoredChatSessions(1, [session("a")]);
            setStoredChatSessions(1, [session("z")]);

            expect(getStoredChatSessions(1).map((s) => s.id)).toEqual(["z"]);
        });
    });

    describe("removeStoredChatSessions", () => {
        it("해당 사원의 목록만 삭제하고 다른 사원은 유지하는가?", () => {
            setStoredChatSessions(1, [session("a")]);
            setStoredChatSessions(2, [session("b")]);

            removeStoredChatSessions(1);

            expect(getStoredChatSessions(1)).toEqual([]);
            expect(getStoredChatSessions(2)).toHaveLength(1);
        });
    });

    describe("localStorage persist", () => {
        it("mes-chat-sessions 키에 상태를 저장하는가?", () => {
            setStoredChatSessions(1, [session("a")]);

            const raw = localStorage.getItem("mes-chat-sessions");
            expect(raw).not.toBeNull();
            const parsed = JSON.parse(raw ?? "{}") as {
                state: { chatSessions: Record<number, ChatSession[]> };
            };
            expect(parsed.state.chatSessions[1][0].id).toBe("a");
        });

        it("저장소에 있는 값을 rehydrate 로 복원하는가?", async () => {
            localStorage.setItem(
                "mes-chat-sessions",
                JSON.stringify({
                    state: { chatSessions: { 7: [session("restored")] } },
                    version: 0,
                }),
            );

            await useChatSessionStore.persist.rehydrate();

            expect(getStoredChatSessions(7).map((s) => s.id)).toEqual([
                "restored",
            ]);
        });
    });
});
