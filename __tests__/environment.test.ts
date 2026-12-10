import { describe, expect, it, vi } from "vitest";
import { getHomePath } from "@/utils/role";

describe("테스트 환경 설정", () => {
    it("시간대가 Asia/Seoul 로 고정됩니다", () => {
        expect(Temporal.Now.timeZoneId()).toBe("Asia/Seoul");
        expect(process.env.TZ).toBe("Asia/Seoul");
    });

    it("localStorage 에 값을 저장합니다", () => {
        localStorage.setItem("leak-check", "1");
        expect(localStorage.getItem("leak-check")).toBe("1");
    });

    it("이전 테스트의 localStorage 값은 남아 있지 않습니다", () => {
        expect(localStorage.length).toBe(0);
    });

    it("브라우저 API 스텁이 준비됩니다", () => {
        expect(vi.isMockFunction(alert)).toBe(true);
        expect(vi.isMockFunction(confirm)).toBe(true);
        expect(confirm("확인")).toBe(true);
        expect(vi.isMockFunction(Element.prototype.scrollIntoView)).toBe(true);
        expect(Notification.permission).toBe("default");
        expect(vi.isMockFunction(Notification.requestPermission)).toBe(true);
    });

    it("@/ 경로 별칭을 해석합니다", () => {
        expect(getHomePath()).toBe("/chat");
    });
});
