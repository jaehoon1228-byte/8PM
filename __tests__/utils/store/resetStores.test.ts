import { beforeEach, describe, expect, it } from "vitest";
import { useChatRuntimeStore } from "@/utils/store/chatRuntimeStore";
import { useChatSessionStore } from "@/utils/store/chatSessionStore";
import { useFileStore } from "@/utils/store/fileStore";
import { ThemeMode, usePreferenceStore } from "@/utils/store/preferenceStore";
import { resetStores } from "@/utils/store/resetStores";

describe("resetStores", () => {
    beforeEach(() => {
        document.documentElement.classList.remove("dark");
    });

    it("모든 스토어를 초기 상태로 되돌리는가?", () => {
        usePreferenceStore.getState().setTheme(ThemeMode.Dark);
        usePreferenceStore.getState().setNotifications(true);
        useFileStore
            .getState()
            .setPersonalFiles(1, [{ id: "p1", name: "p1.pdf", size: "1MB" }]);
        useFileStore
            .getState()
            .setSharedFiles(10, [{ id: "s1", name: "s1.pdf", size: "1MB" }]);
        useChatSessionStore
            .getState()
            .setChatSessions(1, [{ id: "room", title: "방", messages: [] }]);
        useChatRuntimeStore.getState().appendRuntimeMessage("room", {
            id: "m1",
            text: "질문",
            sender: "user",
            timestamp: "2026-01-01T00:00:00Z",
        });

        resetStores();

        expect(usePreferenceStore.getState().theme).toBe(ThemeMode.Light);
        expect(usePreferenceStore.getState().notifications).toBe(false);
        expect(useFileStore.getState().personalFiles).toEqual({});
        expect(useFileStore.getState().sharedFiles).toEqual({});
        expect(useChatSessionStore.getState().chatSessions).toEqual({});
        expect(useChatRuntimeStore.getState().runtimeMessages).toEqual({});
    });

    it("persist 저장소(localStorage)의 항목을 비우는가?", () => {
        usePreferenceStore.getState().setNotifications(true);
        useFileStore.getState().setPersonalFiles(1, []);
        useChatSessionStore.getState().setChatSessions(1, []);

        resetStores();

        expect(localStorage.getItem("mes-preferences")).toBeNull();
        expect(localStorage.getItem("mes-files")).toBeNull();
        expect(localStorage.getItem("mes-chat-sessions")).toBeNull();
    });

    it("초기화 후 html 의 dark 클래스를 초기 테마(라이트)에 맞춰 제거하는가?", () => {
        usePreferenceStore.getState().setTheme(ThemeMode.Dark);
        document.documentElement.classList.add("dark");

        resetStores();

        expect(document.documentElement.classList.contains("dark")).toBe(false);
    });
});
