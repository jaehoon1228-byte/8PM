// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { DELETE, PATCH } from "@/app/api/v1/users/[target]/route";
import { getMockDb } from "@/utils/mockStore";
import {
    createRequest,
    resetMockDb,
    routeParams,
    SEED_USERS,
} from "@/__tests__/helpers/routes";

/**
 * 사용자 탈퇴 요청을 보냅니다.
 * @param target 대상 사원번호
 * @param auth 요청자 계정
 * @param companyId 쿼리로 지정할 회사일련번호 (선택)
 * @returns 라우트 핸들러 응답
 */
function deleteUser(
    target: number,
    auth: { companyId: number; employeeId: number },
    companyId?: number,
) {
    const query = companyId === undefined ? "" : `?companyId=${companyId}`;
    return DELETE(
        createRequest(`/api/v1/users/${target}${query}`, {
            method: "DELETE",
            auth,
        }),
        routeParams({ target: String(target) }),
    );
}

/**
 * 권한 변경 요청을 보냅니다.
 * @param target 대상 사원번호
 * @param role 새 권한 코드 문자열
 * @param auth 요청자 계정
 * @returns 라우트 핸들러 응답
 */
function patchRole(
    target: number,
    role: string,
    auth: { companyId: number; employeeId: number },
) {
    return PATCH(
        createRequest(`/api/v1/users/${target}`, {
            method: "PATCH",
            body: role,
            auth,
        }),
        routeParams({ target: String(target) }),
    );
}

describe("DELETE /api/v1/users/[target]", () => {
    beforeEach(() => {
        resetMockDb();
    });

    it("하위관리자는 403 을 반환한다", async () => {
        const res = await deleteUser(
            SEED_USERS.otherCompanyUser.employeeId,
            SEED_USERS.user,
        );

        expect(res.status).toBe(403);
        expect(await res.text()).toBe("하위관리자는 탈퇴 권한이 없습니다.");
    });

    it("중간관리자는 같은 회사 하위관리자를 탈퇴시키고 해당 사원의 개인 파일을 삭제한다", async () => {
        const db = getMockDb();
        const before = db.files.filter(
            (f) =>
                f.companyId === 10 &&
                f.employeeId === SEED_USERS.user.employeeId &&
                !f.shared,
        ).length;
        expect(before).toBeGreaterThan(0);

        const res = await deleteUser(
            SEED_USERS.user.employeeId,
            SEED_USERS.manager,
        );

        expect(res.status).toBe(200);
        expect(
            db.users.some(
                (u) =>
                    u.companyId === 10 &&
                    u.employeeId === SEED_USERS.user.employeeId,
            ),
        ).toBe(false);
        expect(
            db.files.some(
                (f) =>
                    f.companyId === 10 &&
                    f.employeeId === SEED_USERS.user.employeeId &&
                    !f.shared,
            ),
        ).toBe(false);
    });

    it("중간관리자는 같은 회사의 다른 중간관리자를 탈퇴시킬 수 없다", async () => {
        const db = getMockDb();
        const user = db.users.find(
            (u) =>
                u.companyId === 10 &&
                u.employeeId === SEED_USERS.user.employeeId,
        );
        if (!user) throw new Error("시드 사용자가 없습니다.");
        user.role = "ROLE_MANAGER";

        const res = await deleteUser(
            SEED_USERS.user.employeeId,
            SEED_USERS.manager,
        );

        expect(res.status).toBe(403);
        expect(await res.text()).toBe(
            "중간관리자는 본인 또는 하위관리자만 탈퇴 시킬 수 있습니다.",
        );
    });

    it("중간관리자는 다른 회사 사원을 지정할 수 없다 (회사 지정은 최고관리자만 가능)", async () => {
        const res = await deleteUser(
            SEED_USERS.otherCompanyUser.employeeId,
            SEED_USERS.manager,
            20,
        );

        expect(res.status).toBe(403);
        expect(await res.text()).toBe("회사 지정은 최고관리자만 가능합니다.");
    });

    it("중간관리자가 본인 회사를 companyId 로 지정해도 403 을 반환한다", async () => {
        const res = await deleteUser(
            SEED_USERS.user.employeeId,
            SEED_USERS.manager,
            10,
        );

        expect(res.status).toBe(403);
        expect(await res.text()).toBe("회사 지정은 최고관리자만 가능합니다.");
    });

    it("대상 사원이 해당 회사에 없으면 404 를 반환한다", async () => {
        const res = await deleteUser(
            SEED_USERS.otherCompanyUser.employeeId,
            SEED_USERS.manager,
        );

        expect(res.status).toBe(404);
        expect(await res.text()).toBe("유저가 존재하지 않습니다.");
    });

    it("최고관리자는 companyId 로 지정한 회사의 사원만 탈퇴시킨다 (같은 사원번호의 다른 회사 계정은 유지)", async () => {
        const db = getMockDb();
        const sameIdUser = db.users.find(
            (u) =>
                u.companyId === 10 &&
                u.employeeId === SEED_USERS.user.employeeId,
        );
        if (!sameIdUser) throw new Error("시드 사용자가 없습니다.");
        db.users.push({ ...sameIdUser, companyId: 20 });

        const res = await deleteUser(
            SEED_USERS.user.employeeId,
            SEED_USERS.master,
            20,
        );

        expect(res.status).toBe(200);
        expect(
            db.users.some(
                (u) =>
                    u.companyId === 10 &&
                    u.employeeId === SEED_USERS.user.employeeId,
            ),
        ).toBe(true);
        expect(
            db.users.some(
                (u) =>
                    u.companyId === 20 &&
                    u.employeeId === SEED_USERS.user.employeeId,
            ),
        ).toBe(false);
    });

    it("최고관리자가 companyId 를 생략하면 요청자 회사의 사원을 탈퇴시킨다", async () => {
        const res = await deleteUser(
            SEED_USERS.manager.employeeId,
            SEED_USERS.master,
        );

        expect(res.status).toBe(200);
        expect(await res.text()).toBe("회원이 탈퇴되었습니다.");
    });
});

describe("PATCH /api/v1/users/[target]", () => {
    beforeEach(() => {
        resetMockDb();
    });

    it("최고관리자가 아니면 403 을 반환한다", async () => {
        const res = await patchRole(
            SEED_USERS.user.employeeId,
            "ROLE_MANAGER",
            SEED_USERS.manager,
        );

        expect(res.status).toBe(403);
    });

    it("최고관리자는 권한 코드를 변경한다", async () => {
        const res = await patchRole(
            SEED_USERS.user.employeeId,
            "ROLE_MANAGER",
            SEED_USERS.master,
        );

        expect(res.status).toBe(200);
        expect(await res.text()).toBe("권한이 수정되었습니다.");
        const target = getMockDb().users.find(
            (u) =>
                u.companyId === 10 &&
                u.employeeId === SEED_USERS.user.employeeId,
        );
        expect(target?.role).toBe("ROLE_MANAGER");
    });

    it("유효하지 않은 권한 코드면 400 을 반환하고 권한을 바꾸지 않는다", async () => {
        const res = await patchRole(
            SEED_USERS.user.employeeId,
            "ROLE_ADMIN",
            SEED_USERS.master,
        );

        expect(res.status).toBe(400);
        const target = getMockDb().users.find(
            (u) =>
                u.companyId === 10 &&
                u.employeeId === SEED_USERS.user.employeeId,
        );
        expect(target?.role).toBe("ROLE_USER");
    });

    it("companyId 쿼리로 지정한 회사의 사원 권한을 변경한다", async () => {
        const res = await PATCH(
            createRequest(
                `/api/v1/users/${SEED_USERS.otherCompanyUser.employeeId}?companyId=20`,
                {
                    method: "PATCH",
                    body: "ROLE_MANAGER",
                    auth: SEED_USERS.master,
                },
            ),
            routeParams({
                target: String(SEED_USERS.otherCompanyUser.employeeId),
            }),
        );

        expect(res.status).toBe(200);
        const target = getMockDb().users.find(
            (u) =>
                u.companyId === 20 &&
                u.employeeId === SEED_USERS.otherCompanyUser.employeeId,
        );
        expect(target?.role).toBe("ROLE_MANAGER");
    });

    it("대상 사원이 없으면 404 를 반환한다", async () => {
        const res = await patchRole(
            19990000,
            "ROLE_MANAGER",
            SEED_USERS.master,
        );

        expect(res.status).toBe(404);
        expect(await res.text()).toBe("존재하지 않는 회원입니다.");
    });
});
