// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { POST } from "@/app/api/v1/jwt/refresh/route";
import {
    createRequest,
    resetMockDb,
    SEED_USERS,
} from "@/__tests__/helpers/routes";

describe("POST /api/v1/jwt/refresh", () => {
    beforeEach(() => {
        resetMockDb();
    });

    it("인증 사용자의 새 Access Token 을 Authorization 헤더로 반환하는가?", async () => {
        const res = await POST(
            createRequest("/api/v1/jwt/refresh", {
                method: "POST",
                auth: SEED_USERS.user,
            }),
        );

        expect(res.status).toBe(200);
        expect(await res.text()).toBe("토큰 재발급 성공 (Mock)");
        const token = res.headers.get("Authorization") ?? "";
        expect(token).toMatch(/^Bearer mock-access-10_20260101-\d+$/);
    });

    it("재발급된 토큰은 요청자 식별 형식(mock-access-{companyId}_{employeeId}-)을 따르는가?", async () => {
        const res = await POST(
            createRequest("/api/v1/jwt/refresh", {
                method: "POST",
                auth: SEED_USERS.otherCompanyManager,
            }),
        );

        expect(res.headers.get("Authorization")).toMatch(
            /mock-access-20_20260201-/,
        );
    });

    it("쿠키의 refreshToken 으로도 사용자를 식별하는가?", async () => {
        const res = await POST(
            createRequest("/api/v1/jwt/refresh", {
                method: "POST",
                headers: { cookie: "refreshToken=mock-refresh-10_20260000-0" },
            }),
        );

        expect(res.headers.get("Authorization")).toMatch(
            /mock-access-10_20260000-/,
        );
    });

    it("인증 정보가 없으면 기본 관리자 식별자로 토큰을 발급하는가?", async () => {
        const res = await POST(
            createRequest("/api/v1/jwt/refresh", { method: "POST" }),
        );

        expect(res.headers.get("Authorization")).toMatch(
            /mock-access-10_20260041-/,
        );
    });
});
