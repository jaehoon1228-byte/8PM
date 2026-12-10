import { beforeEach, describe, expect, it } from "vitest";
import { useChatRuntimeStore } from "@/utils/store/chatRuntimeStore";
import type { ChatSession, Message } from "@/types/dashboard";

/**
 * 테스트용 메시지를 만듭니다.
 * @param id 메시지 ID
 * @param sender 발신자
 * @returns 메시지 객체
 */
function message(id: string, sender: Message["sender"] = "user"): Message {
    return {
        id,
        text: `${id} 내용`,
        sender,
        timestamp: "2026-01-01T00:00:00Z",
    };
}

/**
 * 테스트용 대화방 메타데이터를 만듭니다.
 * @param id 대화방 ID
 * @returns 대화방 객체
 */
function session(id: string): ChatSession {
    return { id, title: `${id} 제목`, messages: [], isLoaded: false };
}

describe("useChatRuntimeStore", () => {
    beforeEach(() => {
        useChatRuntimeStore.getState().resetRuntime();
    });

    const state = () => useChatRuntimeStore.getState();

    describe("startPendingSend", () => {
        it("전송 중인 방을 지정하고 사용자 메시지를 런타임 목록에 추가하는가?", () => {
            state().startPendingSend("room-1", message("m1"));
            state().startPendingSend("room-1", message("m2"));

            expect(state().sendingChatId).toBe("room-1");
            expect(state().runtimeMessages["room-1"].map((m) => m.id)).toEqual([
                "m1",
                "m2",
            ]);
        });
    });

    describe("promoteTempSession", () => {
        it("임시 방의 메시지를 실제 ID 방으로 옮기고 전송 중 방 ID 를 교체하는가?", () => {
            state().startPendingSend("temp-1", message("m1"));

            state().promoteTempSession("temp-1", session("real-1"));

            expect(state().runtimeMessages["temp-1"]).toBeUndefined();
            expect(state().runtimeMessages["real-1"].map((m) => m.id)).toEqual([
                "m1",
            ]);
            expect(state().sendingChatId).toBe("real-1");
        });

        it("생성된 세션을 대기 세션 목록 맨 앞에 추가하고 중복은 추가하지 않는가?", () => {
            state().promoteTempSession("temp-1", session("real-1"));
            state().promoteTempSession("temp-2", session("real-2"));
            state().promoteTempSession("temp-3", session("real-1"));

            expect(state().pendingSessions.map((s) => s.id)).toEqual([
                "real-2",
                "real-1",
            ]);
        });

        it("전송 중인 방이 임시 방이 아니면 전송 중 방 ID 를 바꾸지 않는가?", () => {
            state().startPendingSend("other", message("m1"));

            state().promoteTempSession("temp-1", session("real-1"));

            expect(state().sendingChatId).toBe("other");
        });
    });

    describe("appendRuntimeMessage", () => {
        it("새 메시지를 추가하는가?", () => {
            state().appendRuntimeMessage("room-1", message("bot-1", "bot"));

            expect(state().runtimeMessages["room-1"]).toHaveLength(1);
        });

        it("같은 ID 의 메시지는 중복으로 추가하지 않는가?", () => {
            state().appendRuntimeMessage("room-1", message("bot-1", "bot"));
            state().appendRuntimeMessage("room-1", message("bot-1", "bot"));

            expect(state().runtimeMessages["room-1"]).toHaveLength(1);
        });
    });

    describe("finishPendingSend / rollbackPendingSend", () => {
        it("finishPendingSend 는 전송 중 상태만 해제하는가?", () => {
            state().startPendingSend("room-1", message("m1"));

            state().finishPendingSend();

            expect(state().sendingChatId).toBeNull();
            expect(state().runtimeMessages["room-1"]).toHaveLength(1);
        });

        it("rollbackPendingSend 는 임시 방의 메시지를 지우고 전송 중이면 해제하는가?", () => {
            state().startPendingSend("temp-1", message("m1"));

            state().rollbackPendingSend("temp-1");

            expect(state().runtimeMessages["temp-1"]).toBeUndefined();
            expect(state().sendingChatId).toBeNull();
        });

        it("rollbackPendingSend 는 다른 방이 전송 중이면 전송 상태를 유지하는가?", () => {
            state().startPendingSend("room-1", message("m1"));

            state().rollbackPendingSend("temp-1");

            expect(state().sendingChatId).toBe("room-1");
        });
    });

    describe("pruneInactiveRooms", () => {
        it("현재 방과 전송 중인 방만 남기고 나머지 런타임 메시지를 정리하는가?", () => {
            state().appendRuntimeMessage("keep", message("a"));
            state().appendRuntimeMessage("sending", message("b"));
            state().appendRuntimeMessage("drop", message("c"));
            state().startPendingSend("sending", message("d"));

            state().pruneInactiveRooms("keep");

            expect(Object.keys(state().runtimeMessages).sort()).toEqual([
                "keep",
                "sending",
            ]);
        });
    });

    describe("clearRoomRuntime", () => {
        it("해당 방의 런타임 메시지와 대기 세션 항목을 제거하는가?", () => {
            state().promoteTempSession("temp-1", session("room-1"));
            state().promoteTempSession("temp-2", session("room-2"));
            state().appendRuntimeMessage("room-1", message("m1"));

            state().clearRoomRuntime("room-1");

            expect(state().runtimeMessages["room-1"]).toBeUndefined();
            expect(state().pendingSessions.map((s) => s.id)).toEqual([
                "room-2",
            ]);
        });
    });

    describe("restoreRoomRuntime", () => {
        it("지정한 방의 런타임 메시지를 주어진 목록으로 복원하는가?", () => {
            state().appendRuntimeMessage("room-1", message("old"));
            state().clearRoomRuntime("room-1");

            state().restoreRoomRuntime("room-1", [
                message("m1"),
                message("m2"),
            ]);

            expect(state().runtimeMessages["room-1"].map((m) => m.id)).toEqual([
                "m1",
                "m2",
            ]);
        });

        it("다른 방의 런타임 메시지는 건드리지 않는가?", () => {
            state().appendRuntimeMessage("other", message("x"));

            state().restoreRoomRuntime("room-1", [message("m1")]);

            expect(state().runtimeMessages["other"]).toHaveLength(1);
        });
    });

    describe("배너와 초기화", () => {
        it("setReplyBanner 로 배너를 설정하고 null 로 해제할 수 있는가?", () => {
            state().setReplyBanner({ title: "방", preview: "답변" } as never);
            expect(state().replyBanner).not.toBeNull();

            state().setReplyBanner(null);
            expect(state().replyBanner).toBeNull();
        });

        it("resetRuntime 은 모든 런타임 상태를 초기값으로 되돌리는가?", () => {
            state().startPendingSend("room-1", message("m1"));
            state().promoteTempSession("temp-1", session("real-1"));
            state().setReplyBanner({ title: "방", preview: "답변" } as never);

            state().resetRuntime();

            expect(state().sendingChatId).toBeNull();
            expect(state().runtimeMessages).toEqual({});
            expect(state().pendingSessions).toEqual([]);
            expect(state().replyBanner).toBeNull();
        });
    });
});
