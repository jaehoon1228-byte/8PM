// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE } from "@/app/api/v1/files/delete/[fileId]/route";
import { createRequest, routeParams } from "@/__tests__/helpers/routes";

const FILE_ID = "mock-file-1700000000000";

describe("DELETE /api/v1/files/delete/[fileId]", () => {
    beforeEach(() => {
        vi.spyOn(console, "log").mockImplementation(() => {});
    });

    it("삭제 대상 fileId 와 삭제 완료 메시지를 반환하는가?", async () => {
        const res = await DELETE(
            createRequest(`/api/v1/files/delete/${FILE_ID}`, {
                method: "DELETE",
            }),
            routeParams({ fileId: FILE_ID }),
        );
        const body = await res.json();

        expect(res.status).toBe(200);
        expect(body.fileId).toBe(FILE_ID);
        expect(body.message).toBe(
            "파일 메타데이터가 성공적으로 삭제되었습니다. (Mock)",
        );
    });

    it("삭제 시각을 UTC(Z) ISO 문자열로 포함하는가?", async () => {
        const res = await DELETE(
            createRequest(`/api/v1/files/delete/${FILE_ID}`, {
                method: "DELETE",
            }),
            routeParams({ fileId: FILE_ID }),
        );
        const body = await res.json();

        expect(body.deletedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}.*Z$/);
    });

    it("삭제 요청을 로그에 남기는가?", async () => {
        await DELETE(
            createRequest(`/api/v1/files/delete/${FILE_ID}`, {
                method: "DELETE",
            }),
            routeParams({ fileId: FILE_ID }),
        );

        expect(console.log).toHaveBeenCalledWith(
            "[Mock API] 파일 삭제:",
            FILE_ID,
        );
    });
});
