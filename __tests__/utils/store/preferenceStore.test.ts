import { beforeEach, describe, expect, it } from "vitest";
import { ThemeMode, usePreferenceStore } from "@/utils/store/preferenceStore";

const INITIAL = usePreferenceStore.getInitialState();

describe("preferenceStore", () => {
    beforeEach(() => {
        usePreferenceStore.setState(INITIAL, true);
        localStorage.clear();
    });

    describe("기본값과 변경", () => {
        it("기본값이 '라이트 모드, 알림 꺼짐, 로그인 시각 없음'인가?", () => {
            expect(INITIAL.theme).toBe(ThemeMode.Light);
            expect(INITIAL.notifications).toBe(false);
            expect(INITIAL.lastLoginAt).toBeNull();
        });

        it("setTheme 으로 테마를 바꾸는가?", () => {
            usePreferenceStore.getState().setTheme(ThemeMode.Dark);

            expect(usePreferenceStore.getState().theme).toBe(ThemeMode.Dark);
        });

        it("setNotifications 로 알림 사용 여부를 바꾸는가?", () => {
            usePreferenceStore.getState().setNotifications(true);

            expect(usePreferenceStore.getState().notifications).toBe(true);
        });

        it("setLastLoginAt 으로 로그인 시각을 저장하는가?", () => {
            const at = Temporal.ZonedDateTime.from(
                "2026-01-01T09:00:00+09:00[Asia/Seoul]",
            );

            usePreferenceStore.getState().setLastLoginAt(at);

            expect(usePreferenceStore.getState().lastLoginAt?.equals(at)).toBe(
                true,
            );
        });
    });

    describe("localStorage 저장 포맷 (partialize)", () => {
        it("로그인 시각은 문자열로 저장되고 테마와 알림 설정도 함께 저장되는가?", () => {
            const at = Temporal.ZonedDateTime.from(
                "2026-01-01T09:00:00+09:00[Asia/Seoul]",
            );
            usePreferenceStore.getState().setTheme(ThemeMode.Dark);
            usePreferenceStore.getState().setNotifications(true);
            usePreferenceStore.getState().setLastLoginAt(at);

            const saved = JSON.parse(
                localStorage.getItem("mes-preferences") ?? "{}",
            ) as {
                state: {
                    theme: string;
                    notifications: boolean;
                    lastLoginAt: string;
                };
            };
            expect(saved.state.theme).toBe("dark");
            expect(saved.state.notifications).toBe(true);
            expect(saved.state.lastLoginAt).toBe(at.toString());
        });
    });

    describe("rehydrate (merge)", () => {
        it("저장된 값을 복원하고 로그인 시각은 ZonedDateTime 으로 되돌리는가?", async () => {
            const at = "2026-01-01T09:00:00+09:00[Asia/Seoul]";
            localStorage.setItem(
                "mes-preferences",
                JSON.stringify({
                    state: {
                        theme: "dark",
                        notifications: true,
                        lastLoginAt: at,
                    },
                    version: 0,
                }),
            );

            await usePreferenceStore.persist.rehydrate();

            const state = usePreferenceStore.getState();
            expect(state.theme).toBe(ThemeMode.Dark);
            expect(state.notifications).toBe(true);
            expect(state.lastLoginAt).toBeInstanceOf(Temporal.ZonedDateTime);
            expect(state.lastLoginAt?.toString()).toBe(at);
        });

        it("저장된 값이 없으면 기본값을 유지하는가?", async () => {
            await usePreferenceStore.persist.rehydrate();

            expect(usePreferenceStore.getState().theme).toBe(ThemeMode.Light);
            expect(usePreferenceStore.getState().notifications).toBe(false);
            expect(usePreferenceStore.getState().lastLoginAt).toBeNull();
        });

        it("로그인 시각 형식이 잘못되면 null 로 복원하는가?", async () => {
            localStorage.setItem(
                "mes-preferences",
                JSON.stringify({
                    state: {
                        theme: "light",
                        notifications: false,
                        lastLoginAt: "잘못된 값",
                    },
                    version: 0,
                }),
            );

            await usePreferenceStore.persist.rehydrate();

            expect(usePreferenceStore.getState().lastLoginAt).toBeNull();
        });
    });
});
