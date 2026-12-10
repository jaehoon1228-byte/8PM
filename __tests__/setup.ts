import { afterEach, beforeEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";

/**
 * Notification 생성자를 흉내 내는 테스트용 클래스를 만듭니다.
 * static 상태가 테스트 간에 공유되지 않도록 호출할 때마다 새 클래스를 반환합니다.
 * @returns 테스트용 Notification 클래스
 */
function createNotificationMock() {
    class NotificationMock {
        static permission: NotificationPermission = "default";
        static requestPermission = vi.fn(
            async (): Promise<NotificationPermission> => "granted",
        );

        readonly title: string;
        readonly options?: NotificationOptions;
        close = vi.fn();

        constructor(title: string, options?: NotificationOptions) {
            this.title = title;
            this.options = options;
        }
    }
    return NotificationMock;
}

// 각 테스트 후 렌더링 결과를 정리
afterEach(() => {
    cleanup();
});

// jsdom 에 없는 브라우저 API 를 스텁하며, unstubGlobals 설정으로 테스트마다 원복되므로 매번 다시 스텁
beforeEach(() => {
    if (typeof window === "undefined") return;

    localStorage.clear();
    sessionStorage.clear();

    if (typeof Element.prototype.scrollIntoView !== "function") {
        Element.prototype.scrollIntoView = vi.fn();
    }
    vi.stubGlobal("alert", vi.fn());
    vi.stubGlobal(
        "confirm",
        vi.fn(() => true),
    );
    vi.stubGlobal("Notification", createNotificationMock());
});
