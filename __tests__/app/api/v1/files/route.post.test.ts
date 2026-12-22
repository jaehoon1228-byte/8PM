// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { POST } from "@/app/api/v1/files/route";
import { getMockDb } from "@/utils/mockStore";
import {
    createRequest,
    resetMockDb,
    SEED_USERS,
} from "@/__tests__/helpers/routes";

const MB = 1024 * 1024;

/**
 * 파일 업로드 요청을 보냅니다.
 * @param file 업로드할 파일
 * @param query 쿼리 문자열 (예: `shared=true`)
 * @param auth 요청자 계정
 * @returns 라우트 핸들러 응답
 */
function upload(
    file: File | undefined,
    query: string,
    auth: { companyId: number; employeeId: number },
) {
    const formData = new FormData();
    if (file) formData.append("file", file);
    const path = query ? `/api/v1/files?${query}` : "/api/v1/files";
    return POST(createRequest(path, { method: "POST", body: formData, auth }));
}

describe("POST /api/v1/files (업로드)", () => {
    beforeEach(() => {
        resetMockDb();
    });

    it("하위관리자가 개인 파일을 업로드하면 200 과 파일 메타데이터를 반환하는가?", async () => {
        const res = await upload(
            new File(["x"], "memo.pdf"),
            "",
            SEED_USERS.user,
        );
        const body = await res.json();

        expect(res.status).toBe(200);
        expect(body.fileData.originName).toBe("memo.pdf");
        expect(body.fileData.fileType).toBe("pdf");
        expect(body.fileData.shared).toBe(false);
        expect(body.fileData.companyId).toBe(10);
        expect(body.fileData.employeeId).toBe(SEED_USERS.user.employeeId);
    });

    it("응답 업로드 시각을 UTC(Z) ISO 문자열로 반환하는가?", async () => {
        const res = await upload(
            new File(["x"], "utc.pdf"),
            "",
            SEED_USERS.user,
        );
        const body = await res.json();

        expect(body.fileData.uploadedAt).toMatch(
            /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/,
        );
    });

    it("업로드한 파일은 DB 의 맨 앞에 저장되는가?", async () => {
        await upload(new File(["x"], "new-doc.docx"), "", SEED_USERS.user);

        expect(getMockDb().files[0].originName).toBe("new-doc.docx");
    });

    it("확장자는 대소문자와 무관하게 허용하는가?", async () => {
        const res = await upload(
            new File(["x"], "REPORT.PDF"),
            "",
            SEED_USERS.user,
        );
        const body = await res.json();

        expect(res.status).toBe(200);
        expect(body.fileData.fileType).toBe("pdf");
    });

    it.each(["pdf", "docx", "xlsx", "pptx", "csv"])(
        "허용 확장자 %s 는 업로드할 수 있는가?",
        async (ext) => {
            const res = await upload(
                new File(["x"], `file-${ext}-${Math.random()}.${ext}`),
                "",
                SEED_USERS.user,
            );

            expect(res.status).toBe(200);
        },
    );

    it("허용되지 않은 확장자는 400 을 반환하는가?", async () => {
        const res = await upload(
            new File(["x"], "run.exe"),
            "",
            SEED_USERS.user,
        );
        const body = await res.json();

        expect(res.status).toBe(400);
        expect(body.message).toContain(
            "지원하지 않는 파일 형식입니다: run.exe",
        );
        expect(body.fileData).toBeNull();
    });

    it("파일이 없으면 400 을 반환하는가?", async () => {
        const res = await upload(undefined, "", SEED_USERS.user);
        const body = await res.json();

        expect(res.status).toBe(400);
        expect(body.message).toBe("파일이 올바르지 않습니다.");
    });

    it("10MB 를 초과하는 파일은 413 을 반환하는가?", async () => {
        const big = new File([new Uint8Array(10 * MB + 1)], "big.pdf");
        const res = await upload(big, "", SEED_USERS.user);
        const body = await res.json();

        expect(res.status).toBe(413);
        expect(body.message).toBe("파일 크기는 10MB를 초과할 수 없습니다.");
    });

    it("정확히 10MB 인 파일은 허용하는가?", async () => {
        const exact = new File([new Uint8Array(10 * MB)], "exact.pdf");
        const res = await upload(exact, "", SEED_USERS.user);

        expect(res.status).toBe(200);
    });

    it("같은 사원이 같은 이름의 개인 파일을 다시 올리면 409 를 반환하는가?", async () => {
        const existing = getMockDb().files.find(
            (f) =>
                !f.shared &&
                f.companyId === 10 &&
                f.employeeId === SEED_USERS.user.employeeId,
        );
        expect(existing).toBeDefined();

        const res = await upload(
            new File(["x"], existing!.originName.toUpperCase()),
            "",
            SEED_USERS.user,
        );
        const body = await res.json();

        expect(res.status).toBe(409);
        expect(body.message).toBe("이미 업로드한 파일이 존재합니다.");
    });

    it("하위관리자는 공용 파일을 업로드할 수 없는가?", async () => {
        const res = await upload(
            new File(["x"], "shared.pdf"),
            "shared=true",
            SEED_USERS.user,
        );
        const body = await res.json();

        expect(res.status).toBe(403);
        expect(body.message).toBe(
            "일반 사원은 공용 데이터 파일을 업로드할 권한이 없습니다.",
        );
    });

    it("중간관리자가 공용 파일을 올리면 shared 로 저장되는가?", async () => {
        const res = await upload(
            new File(["x"], "company-rule.pdf"),
            "shared=true",
            SEED_USERS.manager,
        );
        const body = await res.json();

        expect(res.status).toBe(200);
        expect(body.fileData.shared).toBe(true);
        expect(body.fileData.fileId).toMatch(/^shared-file-/);
    });

    it("이미 존재하는 공용 파일 이름이면 409 를 반환하는가?", async () => {
        const existing = getMockDb().files.find(
            (f) => f.shared && f.companyId === 10,
        );
        expect(existing).toBeDefined();

        const res = await upload(
            new File(["x"], existing!.originName),
            "shared=true",
            SEED_USERS.manager,
        );
        const body = await res.json();

        expect(res.status).toBe(409);
        expect(body.message).toBe("이미 존재하는 파일입니다.");
    });

    it("CSV 파일은 본문을 공백 정리 후 300자까지 파싱 데이터로 보관하는가?", async () => {
        const csv = `공정,값\n${"가".repeat(400)}`;
        const res = await upload(
            new File([csv], "data.csv", { type: "text/csv" }),
            "",
            SEED_USERS.user,
        );
        const body = await res.json();

        expect(body.parsedData).toHaveLength(1);
        expect(body.parsedData[0].rowNumber).toBe(1);
        expect(body.parsedData[0].rowData).toBe(
            `공정,값 ${"가".repeat(400)}`.slice(0, 300),
        );
    });

    it("바이너리 파일은 안내 문구를 파싱 데이터로 사용하는가?", async () => {
        const res = await upload(
            new File(["%PDF"], "manual.pdf"),
            "",
            SEED_USERS.user,
        );
        const body = await res.json();

        expect(body.parsedData[0].rowData).toContain(
            "[개인 업로드 문서] manual.pdf (PDF) 파싱 완료 데이터",
        );
    });

    it("최고관리자는 targetCompanyId 와 targetEmployeeId 로 대상 사원의 파일을 올릴 수 있는가?", async () => {
        const res = await upload(
            new File(["x"], "for-other.pdf"),
            `targetCompanyId=20&targetEmployeeId=${SEED_USERS.otherCompanyUser.employeeId}`,
            SEED_USERS.master,
        );
        const body = await res.json();

        expect(res.status).toBe(200);
        expect(body.fileData.companyId).toBe(20);
        expect(body.fileData.employeeId).toBe(
            SEED_USERS.otherCompanyUser.employeeId,
        );
    });

    it("중간관리자가 targetEmployeeId 를 지정하면 해당 사원 명의로 저장되는가?", async () => {
        const res = await upload(
            new File(["x"], "for-user.pdf"),
            `targetEmployeeId=${SEED_USERS.user.employeeId}`,
            SEED_USERS.manager,
        );
        const body = await res.json();

        expect(body.fileData.employeeId).toBe(SEED_USERS.user.employeeId);
        expect(body.fileData.companyId).toBe(10);
    });
});
