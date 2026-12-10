import { beforeEach, describe, expect, it } from "vitest";
import { getMockDb, resolveMockUserFromRequest } from "@/utils/mockStore";
import {
    SEED_USERS,
    createRequest,
    mockAuthHeader,
    resetMockDb,
} from "@/__tests__/helpers/routes";

describe("mockStore", () => {
    beforeEach(() => {
        resetMockDb();
    });

    describe("getMockDb", () => {
        it("처음 호출하면 시드 사용자와 파일을 포함한 DB 를 만드는가?", () => {
            const db = getMockDb();

            expect(db.users).toHaveLength(9);
            expect(db.files).toHaveLength(10);
            expect(db.users.map((u) => u.employeeId)).toContain(
                SEED_USERS.master.employeeId,
            );
        });

        it("이미 만들어진 DB 는 같은 인스턴스를 반환하는가?", () => {
            expect(getMockDb()).toBe(getMockDb());
        });

        it("resetMockDb 이후에는 시드 데이터로 새로 만드는가?", () => {
            const db = getMockDb();
            db.users.length = 0;

            resetMockDb();

            expect(getMockDb().users).toHaveLength(9);
        });

        it("기존 DB 가 있으면 시드를 병합하지 않고 그대로 반환하는가?", () => {
            globalThis.__mesMockDb = { users: [], files: [] };

            const db = getMockDb();

            expect(db.users).toHaveLength(0);
            expect(db.files).toHaveLength(0);
        });

        it("시드 파일의 업로드 시각은 ZonedDateTime 인가?", () => {
            const [first] = getMockDb().files;

            expect(first.uploadedAt).toBeInstanceOf(Temporal.ZonedDateTime);
        });
    });

    describe("resolveMockUserFromRequest", () => {
        it("요청이 없으면 관리자(ROLE_MANAGER) 기본 사용자를 반환하는가?", () => {
            expect(resolveMockUserFromRequest().employeeId).toBe(
                SEED_USERS.manager.employeeId,
            );
        });

        it("Authorization 헤더의 식별자로 사용자를 찾는가?", () => {
            const request = createRequest("/api/v1/users/me", {
                headers: {
                    authorization: mockAuthHeader(
                        SEED_USERS.otherCompanyUser.companyId,
                        SEED_USERS.otherCompanyUser.employeeId,
                    ),
                },
            });

            const user = resolveMockUserFromRequest(request);

            expect(user.companyId).toBe(20);
            expect(user.employeeId).toBe(
                SEED_USERS.otherCompanyUser.employeeId,
            );
        });

        it("Cookie 헤더의 refresh 토큰 식별자로도 사용자를 찾는가?", () => {
            const request = createRequest("/api/v1/jwt/refresh", {
                headers: {
                    cookie: `refreshToken=mock-refresh-${SEED_USERS.user.companyId}_${SEED_USERS.user.employeeId}-0`,
                },
            });

            const user = resolveMockUserFromRequest(request);

            expect(user.employeeId).toBe(SEED_USERS.user.employeeId);
        });

        it("존재하지 않는 사원번호면 기본 사용자를 반환하는가?", () => {
            const request = createRequest("/api/v1/users/me", {
                headers: { authorization: mockAuthHeader(10, 999999) },
            });

            const user = resolveMockUserFromRequest(request);

            expect(user.employeeId).toBe(SEED_USERS.manager.employeeId);
        });

        it("식별 가능한 헤더가 없으면 기본 사용자를 반환하는가?", () => {
            const request = createRequest("/api/v1/users/me");

            expect(resolveMockUserFromRequest(request).employeeId).toBe(
                SEED_USERS.manager.employeeId,
            );
        });
    });
});
