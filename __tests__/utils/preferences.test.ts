import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    PREFERENCES_EVENT,
    applyThemeClass,
    formatCreatedDate,
    formatRoleLabel,
    getLastLoginTimestamp,
    getPreferences,
    notifyChatResponseReady,
    recordLoginTimestamp,
    setDarkModePreference,
    setNotificationsPreference,
} from "@/utils/preferences";
import { ThemeMode, usePreferenceStore } from "@/utils/store/preferenceStore";
import { resetStores } from "@/utils/store/resetStores";

/**
 * 테스트용 Notification 클래스를 스텁합니다. 생성 인자를 기록하는 spy 를 반환합니다.
 * @param permission 알림 권한 상태
 * @param requestResult requestPermission 이 reject 하도록 할지 여부
 * @returns 생성자 호출 기록 spy 와 requestPermission spy
 */
function stubNotification(
    permission: NotificationPermission,
    requestResult?: Error,
) {
    const ctor = vi.fn();
    const requestPermission = vi.fn(async () => {
        if (requestResult) throw requestResult;
        return permission;
    });
    class NotificationStub {
        static permission = permission;
        static requestPermission = requestPermission;
        onclick: (() => void) | null = null;
        close = vi.fn();

        constructor(title: string, options?: NotificationOptions) {
            ctor(title, options);
        }
    }
    vi.stubGlobal("Notification", NotificationStub);
    return { ctor, requestPermission };
}

/**
 * document.visibilityState 과 hasFocus 를 지정합니다.
 * @param visibility 탭 가시성 상태
 * @param focused 포커스 여부
 */
function setDocumentState(
    visibility: DocumentVisibilityState,
    focused: boolean,
) {
    vi.spyOn(document, "visibilityState", "get").mockReturnValue(visibility);
    vi.spyOn(document, "hasFocus").mockReturnValue(focused);
}

describe("preferences (브라우저 환경)", () => {
    beforeEach(() => {
        resetStores();
    });

    afterEach(() => {
        document.documentElement.classList.remove("dark");
        vi.restoreAllMocks();
    });

    describe("getPreferences", () => {
        it("기본값은 라이트 모드이고 알림은 꺼져 있는가?", () => {
            expect(getPreferences()).toEqual({
                darkMode: ThemeMode.Light,
                notifications: false,
            });
        });

        it("저장소의 현재 설정을 반환하는가?", () => {
            usePreferenceStore.getState().setTheme(ThemeMode.Dark);
            usePreferenceStore.getState().setNotifications(true);

            expect(getPreferences()).toEqual({
                darkMode: ThemeMode.Dark,
                notifications: true,
            });
        });
    });

    describe("applyThemeClass", () => {
        it("다크 모드이면 html 에 dark 클래스를 추가하는가?", () => {
            applyThemeClass(ThemeMode.Dark);
            expect(document.documentElement.classList.contains("dark")).toBe(
                true,
            );
        });

        it("라이트 모드이면 dark 클래스를 제거하는가?", () => {
            document.documentElement.classList.add("dark");
            applyThemeClass(ThemeMode.Light);
            expect(document.documentElement.classList.contains("dark")).toBe(
                false,
            );
        });
    });

    describe("setDarkModePreference", () => {
        it("테마를 저장하고 html 클래스를 갱신한 뒤 변경 이벤트를 발생시키는가?", () => {
            const dispatchSpy = vi.spyOn(window, "dispatchEvent");

            setDarkModePreference(ThemeMode.Dark);

            expect(usePreferenceStore.getState().theme).toBe(ThemeMode.Dark);
            expect(document.documentElement.classList.contains("dark")).toBe(
                true,
            );
            expect(dispatchSpy).toHaveBeenCalledWith(
                expect.objectContaining({ type: PREFERENCES_EVENT }),
            );
        });
    });

    describe("setNotificationsPreference", () => {
        it("알림을 켤 때 권한이 default 이면 권한을 요청하고 설정을 저장하는가?", async () => {
            const { requestPermission } = stubNotification("default");

            const result = await setNotificationsPreference(true);

            expect(requestPermission).toHaveBeenCalledTimes(1);
            expect(result).toBe(true);
            expect(usePreferenceStore.getState().notifications).toBe(true);
        });

        it("권한이 이미 정해져 있으면 다시 요청하지 않는가?", async () => {
            const { requestPermission } = stubNotification("granted");

            await setNotificationsPreference(true);

            expect(requestPermission).not.toHaveBeenCalled();
        });

        it("알림을 끌 때는 권한을 요청하지 않는가?", async () => {
            const { requestPermission } = stubNotification("default");

            const result = await setNotificationsPreference(false);

            expect(requestPermission).not.toHaveBeenCalled();
            expect(result).toBe(false);
            expect(usePreferenceStore.getState().notifications).toBe(false);
        });

        it("권한 요청이 실패해도 설정은 저장되고 이벤트가 발생하는가?", async () => {
            stubNotification("default", new Error("denied"));
            const dispatchSpy = vi.spyOn(window, "dispatchEvent");

            const result = await setNotificationsPreference(true);

            expect(result).toBe(true);
            expect(usePreferenceStore.getState().notifications).toBe(true);
            expect(dispatchSpy).toHaveBeenCalledWith(
                expect.objectContaining({ type: PREFERENCES_EVENT }),
            );
        });
    });

    describe("notifyChatResponseReady", () => {
        it("알림이 꺼져 있으면 OS 알림도 인앱 이벤트도 발생시키지 않는가?", () => {
            const { ctor } = stubNotification("granted");
            const dispatchSpy = vi.spyOn(window, "dispatchEvent");
            setDocumentState("hidden", false);

            notifyChatResponseReady("제목", "답변");

            expect(ctor).not.toHaveBeenCalled();
            expect(dispatchSpy).not.toHaveBeenCalled();
        });

        it("창이 숨겨졌고 권한이 허용되면 OS 알림을 보내고 인앱 이벤트를 발생시키는가?", () => {
            const { ctor } = stubNotification("granted");
            usePreferenceStore.getState().setNotifications(true);
            setDocumentState("hidden", false);
            const listener = vi.fn();
            window.addEventListener("mes-chat-reply-notification", listener);

            notifyChatResponseReady("대화방A", "답변 내용");

            expect(ctor).toHaveBeenCalledWith(
                "MES AI 답변 완료 · 대화방A",
                expect.objectContaining({
                    body: "답변 내용",
                    tag: "mes-ai-reply",
                }),
            );
            expect(listener).toHaveBeenCalledTimes(1);
            const event = listener.mock.calls[0][0] as CustomEvent;
            expect(event.detail).toEqual({
                title: "대화방A",
                preview: "답변 내용",
                wasBackground: true,
            });
            window.removeEventListener("mes-chat-reply-notification", listener);
        });

        it("창이 보이고 포커스가 있으면 OS 알림 없이 인앱 이벤트만 발생시키는가?", () => {
            const { ctor } = stubNotification("granted");
            usePreferenceStore.getState().setNotifications(true);
            setDocumentState("visible", true);
            const listener = vi.fn();
            window.addEventListener("mes-chat-reply-notification", listener);

            notifyChatResponseReady("제목", "답변");

            expect(ctor).not.toHaveBeenCalled();
            expect(listener).toHaveBeenCalledTimes(1);
            expect(
                (listener.mock.calls[0][0] as CustomEvent).detail.wasBackground,
            ).toBe(false);
            window.removeEventListener("mes-chat-reply-notification", listener);
        });

        it("권한이 허용되지 않았으면 백그라운드여도 OS 알림은 보내지 않는가?", () => {
            const { ctor } = stubNotification("default");
            usePreferenceStore.getState().setNotifications(true);
            setDocumentState("hidden", false);

            notifyChatResponseReady("제목", "답변");

            expect(ctor).not.toHaveBeenCalled();
        });

        it("답변 미리보기는 공백을 정리하고 90자를 넘으면 잘라서 말줄임표를 붙이는가?", () => {
            const { ctor } = stubNotification("granted");
            usePreferenceStore.getState().setNotifications(true);
            setDocumentState("hidden", false);
            const longAnswer = `첫줄\n\n   둘째줄 ${"가".repeat(100)}`;

            notifyChatResponseReady("제목", longAnswer);

            const options = ctor.mock.calls[0][1] as NotificationOptions;
            expect(options.body).toBe(
                `${longAnswer.replace(/\s+/g, " ").slice(0, 90)}...`,
            );
        });

        it("OS 알림 생성이 실패해도 인앱 이벤트는 발생하는가?", () => {
            class ThrowingNotification {
                static permission = "granted";
                constructor() {
                    throw new Error("not supported");
                }
            }
            vi.stubGlobal("Notification", ThrowingNotification);
            usePreferenceStore.getState().setNotifications(true);
            setDocumentState("hidden", false);
            const listener = vi.fn();
            window.addEventListener("mes-chat-reply-notification", listener);

            expect(() => notifyChatResponseReady("제목", "답변")).not.toThrow();
            expect(listener).toHaveBeenCalledTimes(1);
            window.removeEventListener("mes-chat-reply-notification", listener);
        });
    });

    describe("formatRoleLabel", () => {
        it("권한 코드를 한국어 명칭으로 바꾸는가?", () => {
            expect(formatRoleLabel("ROLE_MASTER")).toBe("최고 관리자");
            expect(formatRoleLabel("ROLE_MANAGER")).toBe("관리자");
            expect(formatRoleLabel("ROLE_MANEGER")).toBe("관리자");
            expect(formatRoleLabel("ROLE_USER")).toBe("사용자");
        });

        it("권한이 없으면 사용자, 알 수 없는 코드는 원문을 반환하는가?", () => {
            expect(formatRoleLabel(undefined)).toBe("사용자");
            expect(formatRoleLabel("ROLE_GUEST")).toBe("ROLE_GUEST");
        });
    });

    describe("formatCreatedDate", () => {
        it("날짜가 없으면 - 을 반환하는가?", () => {
            expect(formatCreatedDate(undefined)).toBe("-");
        });

        it("날짜를 ko-KR 년/월/일 형식으로 변환하는가?", () => {
            const date = Temporal.ZonedDateTime.from(
                "2026-06-09T09:00:00+09:00[Asia/Seoul]",
            );

            expect(formatCreatedDate(date)).toBe(
                date.toLocaleString("ko-KR", {
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                }),
            );
            expect(formatCreatedDate(date)).toContain("2026");
        });
    });

    describe("마지막 로그인 시각", () => {
        it("저장된 값이 없으면 - 을 반환하는가?", () => {
            expect(getLastLoginTimestamp()).toBe("-");
        });

        it("로그인 시각을 기록하면 ko-KR 날짜/시각 문자열로 조회되는가?", () => {
            recordLoginTimestamp();

            const stored = usePreferenceStore.getState().lastLoginAt;
            expect(stored).toBeInstanceOf(Temporal.ZonedDateTime);
            expect(getLastLoginTimestamp()).toBe(
                stored?.toLocaleString("ko-KR", {
                    year: "numeric",
                    month: "2-digit",
                    day: "2-digit",
                    hour: "2-digit",
                    minute: "2-digit",
                }),
            );
        });
    });
});
