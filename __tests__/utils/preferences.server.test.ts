// @vitest-environment node
import { describe, expect, it } from "vitest";
import { getLastLoginTimestamp, getPreferences } from "@/utils/preferences";
import { ThemeMode } from "@/utils/store/preferenceStore";

describe("preferences (서버 환경)", () => {
    it("getPreferences 는 서버에서 라이트 모드와 알림 꺼짐 기본값을 반환하는가?", () => {
        expect(getPreferences()).toEqual({
            darkMode: ThemeMode.Light,
            notifications: false,
        });
    });

    it("getLastLoginTimestamp 는 서버에서 - 를 반환하는가?", () => {
        expect(getLastLoginTimestamp()).toBe("-");
    });
});
