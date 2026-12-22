// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/v1/chat/sessionrooms/route";
import { createRequest } from "@/__tests__/helpers/routes";

const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe("POST /api/v1/chat/sessionrooms", () => {
    beforeEach(() => {
        vi.spyOn(console, "log").mockImplementation(() => {});
    });

    it("제목을 지정하면 해당 제목으로 새 세션을 생성하는가?", async () => {
        const res = await POST(
            createRequest("/api/v1/chat/sessionrooms", {
                method: "POST",
                json: { title: "회의록 정리" },
            }),
        );
        const body = await res.json();

        expect(res.status).toBe(200);
        expect(body.sessionTitle).toBe("회의록 정리");
    });

    it("응답 sessionId 는 UUID 형식인가?", async () => {
        const res = await POST(
            createRequest("/api/v1/chat/sessionrooms", {
                method: "POST",
                json: {},
            }),
        );
        const body = await res.json();

        expect(body.sessionId).toMatch(UUID_REGEX);
    });

    it("제목이 없으면 기본 제목을 사용하는가?", async () => {
        const res = await POST(
            createRequest("/api/v1/chat/sessionrooms", {
                method: "POST",
                json: {},
            }),
        );
        const body = await res.json();

        expect(body.sessionTitle).toBe("새 대화 세션");
    });

    it("본문이 JSON 이 아니어도 기본 제목으로 생성하는가?", async () => {
        const res = await POST(
            createRequest("/api/v1/chat/sessionrooms", {
                method: "POST",
                body: "not-json",
            }),
        );
        const body = await res.json();

        expect(res.status).toBe(200);
        expect(body.sessionTitle).toBe("새 대화 세션");
    });

    it("응답에 고정 사원 정보와 생성 시각 문자열을 포함하는가?", async () => {
        const res = await POST(
            createRequest("/api/v1/chat/sessionrooms", {
                method: "POST",
                json: {},
            }),
        );
        const body = await res.json();

        expect(body.companyId).toBe(10);
        expect(body.employeeId).toBe(20260041);
        expect(body.createdAt).toMatch(
            /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/,
        );
    });

    it("호출마다 서로 다른 sessionId 를 발급하는가?", async () => {
        const first = await (
            await POST(
                createRequest("/api/v1/chat/sessionrooms", {
                    method: "POST",
                    json: {},
                }),
            )
        ).json();
        const second = await (
            await POST(
                createRequest("/api/v1/chat/sessionrooms", {
                    method: "POST",
                    json: {},
                }),
            )
        ).json();

        expect(first.sessionId).not.toBe(second.sessionId);
    });
});
