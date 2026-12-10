import { describe, expect, it } from "vitest";
import { getChatIdFromPathname } from "@/utils/chatPath";

describe("getChatIdFromPathname", () => {
    it("/chat/<id> 형태이면 채팅방 ID 를 반환하는가?", () => {
        expect(getChatIdFromPathname("/chat/abc")).toBe("abc");
    });

    it("퍼센트 인코딩된 ID 는 디코딩하여 반환하는가?", () => {
        expect(getChatIdFromPathname("/chat/%EC%95%88")).toBe("안");
    });

    it("잘못된 퍼센트 인코딩이면 원문 세그먼트를 반환하는가?", () => {
        expect(getChatIdFromPathname("/chat/%E0%A4%A")).toBe("%E0%A4%A");
    });

    it("채팅방 경로가 아니면 null 을 반환하는가?", () => {
        expect(getChatIdFromPathname("/")).toBeNull();
        expect(getChatIdFromPathname("/chat")).toBeNull();
        expect(getChatIdFromPathname("/chat/")).toBeNull();
        expect(getChatIdFromPathname("/chat/a/b")).toBeNull();
        expect(getChatIdFromPathname("/admin")).toBeNull();
    });
});
