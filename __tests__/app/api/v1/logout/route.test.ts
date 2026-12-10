// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/v1/logout/route";

describe("POST /api/v1/logout", () => {
    beforeEach(() => {
        vi.spyOn(console, "log").mockImplementation(() => {});
    });

    it("로그아웃 요청에 200 과 성공 문구를 반환하는가?", async () => {
        const res = await POST();

        expect(res.status).toBe(200);
        expect(await res.text()).toBe("로그아웃 성공 (Mock)");
    });

    it("로그아웃 처리 로그를 남기는가?", async () => {
        await POST();

        expect(console.log).toHaveBeenCalledWith("[Mock API] 로그아웃 완료");
    });
});
