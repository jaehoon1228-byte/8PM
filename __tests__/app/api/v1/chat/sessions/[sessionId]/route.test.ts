// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE } from "@/app/api/v1/chat/sessions/[sessionId]/route";
import { createRequest, routeParams } from "@/__tests__/helpers/routes";

const SESSION_ID = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";

describe("DELETE /api/v1/chat/sessions/[sessionId]", () => {
    beforeEach(() => {
        vi.spyOn(console, "log").mockImplementation(() => {});
    });

    it("대화방 삭제에 성공하면 200 과 삭제 문구를 반환하는가?", async () => {
        const res = await DELETE(
            createRequest(`/api/v1/chat/sessions/${SESSION_ID}`, {
                method: "DELETE",
            }),
            routeParams({ sessionId: SESSION_ID }),
        );

        expect(res.status).toBe(200);
        expect(await res.text()).toBe("삭제되었습니다.");
    });

    it("삭제 대상 sessionId 를 로그에 남기는가?", async () => {
        await DELETE(
            createRequest(`/api/v1/chat/sessions/${SESSION_ID}`, {
                method: "DELETE",
            }),
            routeParams({ sessionId: SESSION_ID }),
        );

        expect(console.log).toHaveBeenCalledWith(
            `[Mock API] 대화방 삭제 완료 (${SESSION_ID})`,
        );
    });
});
