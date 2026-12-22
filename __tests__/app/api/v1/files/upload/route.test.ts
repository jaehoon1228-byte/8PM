// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/v1/files/upload/route";
import { createRequest } from "@/__tests__/helpers/routes";

/**
 * 파일 업로드 요청을 multipart 본문으로 보냅니다.
 * @param file 업로드할 파일 (생략 시 file 필드 없이 전송)
 * @returns 라우트 핸들러 응답
 */
function upload(file?: File) {
    const formData = new FormData();
    if (file) formData.append("file", file);
    return POST(
        createRequest("/api/v1/files/upload", {
            method: "POST",
            body: formData,
        }),
    );
}

describe("POST /api/v1/files/upload", () => {
    beforeEach(() => {
        vi.spyOn(console, "log").mockImplementation(() => {});
    });

    it("업로드된 파일의 이름과 확장자를 파일 메타데이터로 반환하는가?", async () => {
        const res = await upload(
            new File(["a,b\n1,2"], "a.csv", { type: "text/csv" }),
        );
        const body = await res.json();

        expect(res.status).toBe(200);
        expect(body.message).toBe("파일이 성공적으로 업로드되었습니다. (Mock)");
        expect(body.fileData.originName).toBe("a.csv");
        expect(body.fileData.fileType).toBe("csv");
        expect(body.fileData.fileId).toMatch(/^mock-file-\d+$/);
        expect(body.fileData.uploadedAt).toMatch(
            /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/,
        );
    });

    it("파일 이름에 점이 여러 개면 마지막 확장자를 파일 형식으로 사용하는가?", async () => {
        const res = await upload(new File(["data"], "report.final.xlsx"));
        const body = await res.json();

        expect(body.fileData.fileType).toBe("xlsx");
    });

    it("파싱 결과 목록은 빈 배열로 반환하는가?", async () => {
        const res = await upload(new File(["x"], "memo.pdf"));
        const body = await res.json();

        expect(body.parsedData).toEqual([]);
    });

    it("file 필드가 없으면 기본 파일명 업로드문서.pdf 로 처리하는가?", async () => {
        const res = await upload();
        const body = await res.json();

        expect(res.status).toBe(200);
        expect(body.fileData.originName).toBe("업로드문서.pdf");
        expect(body.fileData.fileType).toBe("pdf");
    });

    it("multipart 형식이 아닌 본문이면 400 과 실패 문구를 반환하는가?", async () => {
        const res = await POST(
            createRequest("/api/v1/files/upload", {
                method: "POST",
                json: { file: "not-a-file" },
            }),
        );
        const body = await res.json();

        expect(res.status).toBe(400);
        expect(body.message).toBe("파일 업로드 실패 (Mock)");
    });

    it("file 필드가 파일이 아닌 문자열이면 400 을 반환하는가?", async () => {
        const formData = new FormData();
        formData.append("file", "plain-text");
        const res = await POST(
            createRequest("/api/v1/files/upload", {
                method: "POST",
                body: formData,
            }),
        );

        expect(res.status).toBe(400);
    });
});
