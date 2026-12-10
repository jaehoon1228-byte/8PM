// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { POST } from "@/app/api/v1/login/route";
import {
    createRequest,
    resetMockDb,
    SEED_USERS,
} from "@/__tests__/helpers/routes";

/**
 * 로그인 요청을 보내고 응답을 반환합니다.
 * @param body 요청 본문 (회사일련번호, 사원번호, 비밀번호)
 * @returns 라우트 핸들러 응답
 */
function login(body: Record<string, unknown>) {
    return POST(createRequest("/api/v1/login", { method: "POST", json: body }));
}

describe("POST /api/v1/login", () => {
    beforeEach(() => {
        resetMockDb();
    });

    it("올바른 회사일련번호, 사원번호, 비밀번호면 200 과 Authorization 헤더를 반환한다", async () => {
        const res = await login({
            companyId: SEED_USERS.user.companyId,
            employeeId: SEED_USERS.user.employeeId,
            password: "Password1!",
        });

        expect(res.status).toBe(200);
        expect(res.headers.get("Authorization")).toMatch(
            /^Bearer mock-access-10_20260101-/,
        );
        const body = await res.json();
        expect(body.refreshToken).toMatch(/^mock-refresh-10_20260101-/);
    });

    it("비밀번호가 틀리면 401 을 반환한다", async () => {
        const res = await login({
            companyId: SEED_USERS.user.companyId,
            employeeId: SEED_USERS.user.employeeId,
            password: "WrongPassword1!",
        });

        expect(res.status).toBe(401);
        expect(res.headers.get("Authorization")).toBeNull();
        expect(await res.json()).toHaveProperty("message");
    });

    it("존재하지 않는 계정이면 401 을 반환하며 임의 계정으로 대체하지 않는다", async () => {
        const res = await login({
            companyId: 99,
            employeeId: 19990000,
            password: "Password1!",
        });

        expect(res.status).toBe(401);
        expect(res.headers.get("Authorization")).toBeNull();
    });

    it("다른 회사의 사원번호로 요청하면 401 을 반환한다 (사원번호 단독 fallback 없음)", async () => {
        const res = await login({
            companyId: 99,
            employeeId: SEED_USERS.user.employeeId,
            password: "Password1!",
        });

        expect(res.status).toBe(401);
    });
});
