// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { DELETE } from "@/app/api/v1/files/[fileId]/route";
import { getMockDb, type MockFileRecord } from "@/utils/mockStore";
import {
    createRequest,
    resetMockDb,
    routeParams,
    SEED_USERS,
} from "@/__tests__/helpers/routes";

/**
 * 테스트용 개인 파일 레코드를 Mock DB 에 추가합니다.
 * @param fileId 파일 ID
 * @param companyId 회사일련번호
 * @param employeeId 업로더 사원번호
 * @returns 추가된 파일 레코드
 */
function addFile(
    fileId: string,
    companyId: number,
    employeeId: number,
): MockFileRecord {
    const record: MockFileRecord = {
        fileId,
        companyId,
        employeeId,
        originName: `${fileId}.csv`,
        fileType: "csv",
        shared: false,
        uploadedAt: Temporal.Now.zonedDateTimeISO(),
        size: "1 KB",
        parsedContent: "",
    };
    getMockDb().files.unshift(record);
    return record;
}

/**
 * 파일 삭제 요청을 보냅니다.
 * @param fileId 삭제할 파일 ID
 * @param auth 요청자 계정
 * @returns 라우트 핸들러 응답
 */
function deleteFile(
    fileId: string,
    auth: { companyId: number; employeeId: number },
) {
    return DELETE(
        createRequest(`/api/v1/files/${fileId}`, { method: "DELETE", auth }),
        routeParams({ fileId }),
    );
}

describe("DELETE /api/v1/files/[fileId]", () => {
    beforeEach(() => {
        resetMockDb();
    });

    it("존재하지 않는 파일 ID 면 404 를 반환하는가?", async () => {
        const res = await deleteFile("no-such-file", SEED_USERS.master);

        expect(res.status).toBe(404);
        expect(await res.json()).toEqual({
            fileId: null,
            message: "존재하지 않는 파일 ID입니다.",
            deletedAt: null,
        });
    });

    it("일반 사원은 본인이 업로드한 파일을 삭제할 수 있는가?", async () => {
        addFile("user-own-1", 10, SEED_USERS.user.employeeId);

        const res = await deleteFile("user-own-1", SEED_USERS.user);

        expect(res.status).toBe(200);
        const body = await res.json();
        expect(body.fileId).toBe("user-own-1");
        expect(body.message).toBe(
            "파일 메타데이터가 성공적으로 삭제되었습니다.",
        );
        expect(typeof body.deletedAt).toBe("string");
        expect(getMockDb().files.some((f) => f.fileId === "user-own-1")).toBe(
            false,
        );
    });

    it("일반 사원은 다른 사원의 파일을 삭제할 수 없는가?", async () => {
        addFile("user-other-1", 10, SEED_USERS.manager.employeeId);

        const res = await deleteFile("user-other-1", SEED_USERS.user);

        expect(res.status).toBe(403);
        expect(await res.json()).toEqual({
            fileId: null,
            message: "일반 사원은 본인이 업로드한 파일만 삭제할 수 있습니다.",
            deletedAt: null,
        });
        expect(getMockDb().files.some((f) => f.fileId === "user-other-1")).toBe(
            true,
        );
    });

    it("일반 사원은 사원번호가 같아도 다른 회사의 파일은 삭제할 수 없는가?", async () => {
        addFile("user-cross-company", 20, SEED_USERS.user.employeeId);

        const res = await deleteFile("user-cross-company", SEED_USERS.user);

        expect(res.status).toBe(403);
        expect(await res.json()).toHaveProperty(
            "message",
            "일반 사원은 본인이 업로드한 파일만 삭제할 수 있습니다.",
        );
    });

    it("중간관리자는 타 회사 파일을 삭제할 수 없는가?", async () => {
        addFile(
            "other-company-file",
            20,
            SEED_USERS.otherCompanyUser.employeeId,
        );

        const res = await deleteFile("other-company-file", SEED_USERS.manager);

        expect(res.status).toBe(403);
        expect(await res.json()).toHaveProperty(
            "message",
            "타 회사의 파일은 삭제할 수 없습니다.",
        );
    });

    it("중간관리자는 같은 회사 하위관리자의 파일을 삭제할 수 있는가?", async () => {
        addFile("user-file-by-user", 10, SEED_USERS.user.employeeId);

        const res = await deleteFile("user-file-by-user", SEED_USERS.manager);

        expect(res.status).toBe(200);
        expect(
            getMockDb().files.some((f) => f.fileId === "user-file-by-user"),
        ).toBe(false);
    });

    it("중간관리자는 최고관리자가 업로드한 파일을 삭제할 수 없는가?", async () => {
        addFile("master-file", 10, SEED_USERS.master.employeeId);

        const res = await deleteFile("master-file", SEED_USERS.manager);

        expect(res.status).toBe(403);
        expect(await res.json()).toHaveProperty(
            "message",
            "중간 관리자는 최고 관리자의 파일을 삭제할 수 없습니다.",
        );
        expect(getMockDb().files.some((f) => f.fileId === "master-file")).toBe(
            true,
        );
    });

    it("최고관리자는 모든 회사의 파일을 삭제할 수 있는가?", async () => {
        addFile(
            "other-company-file-master",
            20,
            SEED_USERS.otherCompanyUser.employeeId,
        );

        const res = await deleteFile(
            "other-company-file-master",
            SEED_USERS.master,
        );

        expect(res.status).toBe(200);
    });
});
