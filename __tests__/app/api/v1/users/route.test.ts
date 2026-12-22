// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { GET, POST } from "@/app/api/v1/users/route";
import { getMockDb } from "@/utils/mockStore";
import {
    createRequest,
    resetMockDb,
    SEED_USERS,
} from "@/__tests__/helpers/routes";

const PASSWORD_RULE_MESSAGE =
    "비밀번호는 8-256자리여야 하며, 영문, 숫자, 특수문자를 각각 1개 이상 포함해야 합니다.";

/**
 * 테스트용 사용자 생성 본문을 만듭니다.
 * @param overrides 기본값을 덮어쓸 필드
 * @returns JSON 본문 객체
 */
function joinBody(overrides: Record<string, unknown> = {}) {
    return {
        companyId: 10,
        employeeId: 20269999,
        password: "Abcdef1!",
        username: "신규사원",
        email: "new@example.com",
        role: "ROLE_USER",
        ...overrides,
    };
}

/**
 * 사용자 생성 요청을 보냅니다.
 * @param body JSON 본문
 * @param auth 요청자 계정
 * @returns 라우트 핸들러 응답
 */
function createUser(
    body: Record<string, unknown>,
    auth: { companyId: number; employeeId: number },
) {
    return POST(
        createRequest("/api/v1/users", { method: "POST", json: body, auth }),
    );
}

describe("POST /api/v1/users", () => {
    beforeEach(() => {
        resetMockDb();
    });

    it("최고관리자가 유효한 사용자를 생성하면 201 을 반환하는가?", async () => {
        const res = await createUser(joinBody(), SEED_USERS.master);

        expect(res.status).toBe(201);
        expect(await res.text()).toBe("계정이 성공적으로 생성 완료.");
        expect(
            getMockDb().users.some(
                (u) => u.companyId === 10 && u.employeeId === 20269999,
            ),
        ).toBe(true);
    });

    it("비밀번호 8자(최소 길이)는 허용하는가?", async () => {
        const res = await createUser(
            joinBody({ password: "Abcdef1!" }),
            SEED_USERS.master,
        );

        expect(res.status).toBe(201);
    });

    it("비밀번호 256자(최대 길이)는 허용하는가?", async () => {
        const password = `A1!${"a".repeat(253)}`;
        const res = await createUser(joinBody({ password }), SEED_USERS.master);

        expect(res.status).toBe(201);
    });

    it("비밀번호 257자는 400 을 반환하는가?", async () => {
        const password = `A1!${"a".repeat(254)}`;
        const res = await createUser(joinBody({ password }), SEED_USERS.master);

        expect(res.status).toBe(400);
        expect(await res.text()).toBe(PASSWORD_RULE_MESSAGE);
    });

    it("비밀번호 7자는 400 을 반환하는가?", async () => {
        const res = await createUser(
            joinBody({ password: "Abcde1!" }),
            SEED_USERS.master,
        );

        expect(res.status).toBe(400);
        expect(await res.text()).toBe(PASSWORD_RULE_MESSAGE);
    });

    it("특수문자가 없는 비밀번호는 400 을 반환하는가?", async () => {
        const res = await createUser(
            joinBody({ password: "Abcdefg1" }),
            SEED_USERS.master,
        );

        expect(res.status).toBe(400);
    });

    it("하위관리자는 403 을 반환하는가?", async () => {
        const res = await createUser(joinBody(), SEED_USERS.user);

        expect(res.status).toBe(403);
    });

    it("중간관리자는 중간관리자 계정을 만들 수 없는가?", async () => {
        const res = await createUser(
            joinBody({ role: "ROLE_MANAGER" }),
            SEED_USERS.manager,
        );

        expect(res.status).toBe(403);
        expect(await res.text()).toBe(
            "중간관리자는 하위관리자 계정만 생성할 수 있습니다.",
        );
    });

    it("중간관리자는 타 회사 사원을 등록할 수 없는가?", async () => {
        const res = await createUser(
            joinBody({ companyId: 20 }),
            SEED_USERS.manager,
        );

        expect(res.status).toBe(403);
        expect(await res.text()).toBe(
            "중간 관리자는 본인 소속 회사 직원만 등록이 가능합니다.",
        );
    });

    it("이미 존재하는 사원번호면 409 를 반환하는가?", async () => {
        const res = await createUser(
            joinBody({ employeeId: SEED_USERS.user.employeeId }),
            SEED_USERS.master,
        );

        expect(res.status).toBe(409);
    });

    it("필수값이 없으면 400 을 반환하는가?", async () => {
        const res = await createUser(
            joinBody({ email: undefined }),
            SEED_USERS.master,
        );

        expect(res.status).toBe(400);
    });
});

describe("GET /api/v1/users", () => {
    beforeEach(() => {
        resetMockDb();
    });

    it("하위관리자는 403 을 반환하는가?", async () => {
        const res = await GET(
            createRequest("/api/v1/users", { auth: SEED_USERS.user }),
        );

        expect(res.status).toBe(403);
    });

    it("중간관리자는 본인 회사의 최고관리자를 제외한 사용자 목록을 받는가?", async () => {
        const res = await GET(
            createRequest("/api/v1/users", { auth: SEED_USERS.manager }),
        );
        const users: { companyId: number; role: string }[] = await res.json();

        expect(users.length).toBeGreaterThan(0);
        expect(
            users.every((u) => u.companyId === 10 && u.role !== "ROLE_MASTER"),
        ).toBe(true);
    });

    it("최고관리자는 전체 사용자 목록을 받으며 비밀번호는 포함되지 않는가?", async () => {
        const res = await GET(
            createRequest("/api/v1/users", { auth: SEED_USERS.master }),
        );
        const users: Record<string, unknown>[] = await res.json();

        expect(users.length).toBe(getMockDb().users.length);
        expect(users.every((u) => !("password" in u))).toBe(true);
    });

    it("생성일자를 UTC(Z) ISO 문자열로 반환하는가?", async () => {
        const res = await GET(
            createRequest("/api/v1/users", { auth: SEED_USERS.master }),
        );
        const users: { createdAt?: string }[] = await res.json();

        expect(users.length).toBeGreaterThan(0);
        for (const u of users) {
            expect(u.createdAt).toMatch(
                /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/,
            );
        }
    });
});
