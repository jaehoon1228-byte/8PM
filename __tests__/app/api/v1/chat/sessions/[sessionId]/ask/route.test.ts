// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/v1/chat/sessions/[sessionId]/ask/route";
import { getMockDb } from "@/utils/mockStore";
import {
    createRequest,
    resetMockDb,
    routeParams,
    SEED_USERS,
} from "@/__tests__/helpers/routes";

const SESSION_ID = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";

/**
 * 질문 요청을 보내고 응답 본문을 반환합니다. 응답 지연(600ms)은 실제 타이머로 기다립니다.
 * @param message 질문 내용 (생략 시 본문 없이 요청)
 * @param auth 요청자 계정
 * @returns 응답 본문
 */
async function ask(
    message: string | undefined,
    auth: { companyId: number; employeeId: number },
) {
    const req = createRequest(`/api/v1/chat/sessions/${SESSION_ID}/ask`, {
        method: "POST",
        json: message === undefined ? {} : { message },
        auth,
    });
    const res = await POST(req, routeParams({ sessionId: SESSION_ID }));
    expect(res.status).toBe(200);
    return res.json();
}

describe("POST /api/v1/chat/sessions/[sessionId]/ask", () => {
    beforeEach(() => {
        resetMockDb();
        vi.spyOn(console, "log").mockImplementation(() => {});
    });

    it("질문에 대한 AI 답변을 assistant 메시지 형식으로 반환하는가?", async () => {
        const body = await ask("공정 불량률 알려줘", SEED_USERS.manager);

        expect(body.role).toBe("assistant");
        expect(body.sessionId).toBe(SESSION_ID);
        expect(body.companyId).toBe(10);
        expect(body.employeeId).toBe(SEED_USERS.manager.employeeId);
        expect(body.chatId).toMatch(/^mock-chat-\d+$/);
        expect(body.message).toContain('"공정 불량률 알려줘" 질문에 대해');
    });

    it("답변에는 같은 회사의 공용 파일 수와 본인 개인 파일 수를 표시하는가?", async () => {
        const db = getMockDb();
        const sharedCount = db.files.filter(
            (f) => f.companyId === 10 && f.shared,
        ).length;
        const personalCount = db.files.filter(
            (f) =>
                f.companyId === 10 &&
                !f.shared &&
                f.employeeId === SEED_USERS.user.employeeId,
        ).length;

        const body = await ask("질문", SEED_USERS.user);

        expect(body.message).toContain(`사내 공용 데이터(${sharedCount}건)`);
        expect(body.message).toContain(`개인 문서(${personalCount}건)`);
    });

    it("다른 사원의 개인 파일은 답변 근거에 포함하지 않는가?", async () => {
        const body = await ask("질문", SEED_USERS.user);
        const others = getMockDb().files.filter(
            (f) => !f.shared && f.employeeId !== SEED_USERS.user.employeeId,
        );

        for (const file of others) {
            expect(body.message).not.toContain(file.originName);
        }
    });

    it("다른 회사의 공용 파일은 답변 근거에 포함하지 않는가?", async () => {
        const body = await ask("질문", SEED_USERS.manager);
        const foreignShared = getMockDb().files.filter(
            (f) => f.shared && f.companyId !== 10,
        );

        for (const file of foreignShared) {
            expect(body.message).not.toContain(file.originName);
        }
    });

    it("질문 본문이 없으면 기본 질문 문구를 사용하는가?", async () => {
        const body = await ask(undefined, SEED_USERS.manager);

        expect(body.message).toContain('"질문 내용 없음" 질문에 대해');
    });

    it("인증하지 않으면 기본 관리자 기준으로 답변하는가?", async () => {
        const res = await POST(
            createRequest(`/api/v1/chat/sessions/${SESSION_ID}/ask`, {
                method: "POST",
                json: { message: "hi" },
            }),
            routeParams({ sessionId: SESSION_ID }),
        );
        const body = await res.json();

        expect(body.employeeId).toBe(SEED_USERS.manager.employeeId);
    });
});
