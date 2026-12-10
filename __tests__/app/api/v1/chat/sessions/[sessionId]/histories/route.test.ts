// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/v1/chat/sessions/[sessionId]/histories/route";
import { createRequest, routeParams } from "@/__tests__/helpers/routes";

const SESSION_ID = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";

/**
 * 대화 내역 조회 요청을 보내고 응답 본문을 반환합니다.
 * @returns 응답 본문 (대화 내역 목록)
 */
async function fetchHistories() {
    const res = await GET(
        createRequest(`/api/v1/chat/sessions/${SESSION_ID}/histories`),
        routeParams({ sessionId: SESSION_ID }),
    );
    expect(res.status).toBe(200);
    return (await res.json()) as {
        chatId: string;
        message: string;
        recordedAt: string;
        role: string;
    }[];
}

describe("GET /api/v1/chat/sessions/[sessionId]/histories", () => {
    beforeEach(() => {
        vi.spyOn(console, "log").mockImplementation(() => {});
    });

    it("사용자 질문과 AI 답변 두 건을 순서대로 반환하는가?", async () => {
        const histories = await fetchHistories();

        expect(histories).toHaveLength(2);
        expect(histories.map((h) => h.role)).toEqual(["user", "assistant"]);
    });

    it("chatId 는 세션 ID 를 포함한 고정 형식인가?", async () => {
        const histories = await fetchHistories();

        expect(histories[0].chatId).toBe(`hist-1-${SESSION_ID}`);
        expect(histories[1].chatId).toBe(`hist-2-${SESSION_ID}`);
    });

    it("질문과 답변 본문을 포함하는가?", async () => {
        const histories = await fetchHistories();

        expect(histories[0].message).toContain("불량률");
        expect(histories[1].message).toContain("0.18%");
    });

    it("답변은 질문보다 10초 뒤의 시각으로 기록되는가?", async () => {
        const [question, answer] = await fetchHistories();

        const questionTime = Temporal.ZonedDateTime.from(
            question.recordedAt,
        ).epochMilliseconds;
        const answerTime = Temporal.ZonedDateTime.from(
            answer.recordedAt,
        ).epochMilliseconds;
        expect(answerTime - questionTime).toBe(10_000);
    });

    it("조회 대상 sessionId 를 로그에 남기는가?", async () => {
        await fetchHistories();

        expect(console.log).toHaveBeenCalledWith(
            `[Mock API] 과거 대화 내역 조회 (${SESSION_ID})`,
        );
    });
});
