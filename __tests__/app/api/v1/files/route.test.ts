// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { GET } from "@/app/api/v1/files/route";
import { getMockDb } from "@/utils/mockStore";
import {
    createRequest,
    resetMockDb,
    SEED_USERS,
} from "@/__tests__/helpers/routes";

type FileItem = {
    fileId: string;
    companyId: number;
    employeeId: number;
    shared: boolean;
    uploadedAt: string;
};

/**
 * 파일 목록 조회 요청을 보내고 응답 목록을 반환합니다.
 * @param query 쿼리 문자열 (예: `shared=true`), 없으면 빈 문자열
 * @param auth 요청자 계정
 * @returns 응답 파일 목록
 */
async function getFiles(
    query: string,
    auth: { companyId: number; employeeId: number },
): Promise<FileItem[]> {
    const path = query ? `/api/v1/files?${query}` : "/api/v1/files";
    const res = await GET(createRequest(path, { auth }));
    expect(res.status).toBe(200);
    return res.json();
}

describe("GET /api/v1/files", () => {
    beforeEach(() => {
        resetMockDb();
    });

    it("쿼리가 없으면 요청자의 개인 파일만 반환하는가?", async () => {
        const files = await getFiles("", SEED_USERS.user);

        expect(files.length).toBeGreaterThan(0);
        for (const f of files) {
            expect(f.shared).toBe(false);
            expect(f.companyId).toBe(10);
            expect(f.employeeId).toBe(SEED_USERS.user.employeeId);
        }
    });

    it("업로드 시각을 UTC(Z) ISO 문자열로 반환하는가?", async () => {
        const files = await getFiles("", SEED_USERS.user);

        expect(files.length).toBeGreaterThan(0);
        for (const f of files) {
            expect(f.uploadedAt).toMatch(
                /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/,
            );
        }
    });

    it("shared=true 이면 어느 권한이든 본사 회사의 공용 파일을 반환하는가?", async () => {
        const files = await getFiles("shared=true", SEED_USERS.user);

        expect(files.length).toBeGreaterThan(0);
        expect(files.every((f) => f.shared && f.companyId === 10)).toBe(true);
    });

    it("allCompany=true 인 중간관리자는 회사의 공용 파일과 모든 사원의 개인 파일을 받는가?", async () => {
        const files = await getFiles("allCompany=true", SEED_USERS.manager);

        expect(files.every((f) => f.companyId === 10)).toBe(true);
        expect(files.some((f) => f.shared)).toBe(true);
        expect(
            files.some(
                (f) => !f.shared && f.employeeId === SEED_USERS.user.employeeId,
            ),
        ).toBe(true);
    });

    it("allCompany=true 라도 일반 사원은 개인 파일만 받는가?", async () => {
        const files = await getFiles("allCompany=true", SEED_USERS.user);

        expect(
            files.every(
                (f) => !f.shared && f.employeeId === SEED_USERS.user.employeeId,
            ),
        ).toBe(true);
    });

    it("employeeId 지정 시 중간관리자는 해당 사원의 개인 파일만 받는가?", async () => {
        const files = await getFiles(
            `employeeId=${SEED_USERS.user.employeeId}`,
            SEED_USERS.manager,
        );

        expect(files.length).toBeGreaterThan(0);
        expect(
            files.every(
                (f) => !f.shared && f.employeeId === SEED_USERS.user.employeeId,
            ),
        ).toBe(true);
    });

    it("employeeId 지정이라도 일반 사원은 본인 개인 파일만 받는가?", async () => {
        const files = await getFiles(
            `employeeId=${SEED_USERS.manager.employeeId}`,
            SEED_USERS.user,
        );

        expect(
            files.every(
                (f) => !f.shared && f.employeeId === SEED_USERS.user.employeeId,
            ),
        ).toBe(true);
    });

    it("중간관리자의 companyId 쿼리는 무시되어 본인 회사 기준으로 조회하는가?", async () => {
        const files = await getFiles(
            "allCompany=true&companyId=20",
            SEED_USERS.manager,
        );

        expect(files.every((f) => f.companyId === 10)).toBe(true);
    });

    it("최고관리자가 allCompany=true 와 companyId 를 지정하면 해당 회사의 전체 파일을 받는가?", async () => {
        const files = await getFiles(
            "allCompany=true&companyId=20",
            SEED_USERS.master,
        );

        expect(files.length).toBeGreaterThan(0);
        expect(files.every((f) => f.companyId === 20)).toBe(true);
    });

    it("최고관리자가 존재하지 않는 companyId 를 지정하면 본인 회사 기준으로 조회하는가?", async () => {
        const files = await getFiles(
            "allCompany=true&companyId=999",
            SEED_USERS.master,
        );

        expect(files.length).toBeGreaterThan(0);
        expect(files.every((f) => f.companyId === 10)).toBe(true);
    });

    it("최고관리자가 allCompany 없이 companyId 만 지정하면 본인 개인 파일 기준으로 조회하는가?", async () => {
        const files = await getFiles("companyId=20", SEED_USERS.master);

        expect(
            files.every(
                (f) =>
                    !f.shared && f.employeeId === SEED_USERS.master.employeeId,
            ),
        ).toBe(true);
        expect(files.every((f) => f.companyId === 20)).toBe(true);
    });

    it("응답은 DB 의 파일 수와 일치하는 필터링 결과만 포함하는가?", async () => {
        const total = getMockDb().files.filter(
            (f) => f.companyId === 10,
        ).length;
        const files = await getFiles("allCompany=true", SEED_USERS.manager);

        expect(files.length).toBe(total);
    });
});
