import { describe, expect, it } from "vitest";
import { getHomePath, isManagerOrAbove } from "@/utils/role";

describe("isManagerOrAbove", () => {
    it("권한이 없으면 false 를 반환하는가?", () => {
        expect(isManagerOrAbove(undefined)).toBe(false);
        expect(isManagerOrAbove("")).toBe(false);
    });

    it("MASTER 와 MANAGER 권한은 true 를 반환하는가?", () => {
        expect(isManagerOrAbove("ROLE_MASTER")).toBe(true);
        expect(isManagerOrAbove("ROLE_MANAGER")).toBe(true);
    });

    it("오타로 저장된 MANEGER 권한도 중간관리자로 인정하는가?", () => {
        expect(isManagerOrAbove("ROLE_MANEGER")).toBe(true);
    });

    it("대소문자를 구분하지 않는가?", () => {
        expect(isManagerOrAbove("role_manager")).toBe(true);
    });

    it("일반 사원(ROLE_USER) 권한은 false 를 반환하는가?", () => {
        expect(isManagerOrAbove("ROLE_USER")).toBe(false);
    });
});

describe("getHomePath", () => {
    it("모든 권한에서 채팅 화면 경로를 반환하는가?", () => {
        expect(getHomePath("ROLE_MASTER")).toBe("/chat");
        expect(getHomePath("ROLE_USER")).toBe("/chat");
        expect(getHomePath(undefined)).toBe("/chat");
    });
});
