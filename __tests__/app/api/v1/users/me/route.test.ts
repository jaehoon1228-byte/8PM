// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { GET } from "@/app/api/v1/users/me/route";
import { getMockDb } from "@/utils/mockStore";
import {
    createRequest,
    resetMockDb,
    SEED_USERS,
} from "@/__tests__/helpers/routes";

describe("GET /api/v1/users/me", () => {
    beforeEach(() => {
        resetMockDb();
    });

    it("인증 헤더의 사용자 정보를 UserInfoResponseDTO 형식으로 반환하는가?", async () => {
        const res = await GET(
            createRequest("/api/v1/users/me", { auth: SEED_USERS.master }),
        );
        const body = await res.json();
        const expected = getMockDb().users.find(
            (u) =>
                u.companyId === SEED_USERS.master.companyId &&
                u.employeeId === SEED_USERS.master.employeeId,
        );

        expect(res.status).toBe(200);
        expect(body).toEqual({
            companyId: expected?.companyId,
            companyName: expected?.companyName,
            employeeId: expected?.employeeId,
            username: expected?.username,
            email: expected?.email,
            role: "ROLE_MASTER",
            createdAt: expected?.createdAt?.toInstant().toString(),
        });
    });

    it("응답에는 비밀번호가 포함되지 않는가?", async () => {
        const res = await GET(
            createRequest("/api/v1/users/me", { auth: SEED_USERS.user }),
        );
        const body = await res.json();

        expect(body).not.toHaveProperty("password");
    });

    it("하위관리자 인증 시 하위관리자 정보를 반환하는가?", async () => {
        const res = await GET(
            createRequest("/api/v1/users/me", { auth: SEED_USERS.user }),
        );
        const body = await res.json();

        expect(body.employeeId).toBe(SEED_USERS.user.employeeId);
        expect(body.role).toBe("ROLE_USER");
    });

    it("인증 정보가 없으면 기본 관리자(ROLE_MANAGER) 정보를 반환하는가?", async () => {
        const res = await GET(createRequest("/api/v1/users/me"));
        const body = await res.json();

        expect(body.role).toBe("ROLE_MANAGER");
        expect(body.employeeId).toBe(SEED_USERS.manager.employeeId);
    });
});
