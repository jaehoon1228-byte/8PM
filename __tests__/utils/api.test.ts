import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isHTTPError } from "ky";
import { api, clearCachedAccessToken, setCachedAccessToken } from "@/utils/api";
import { ENDPOINTS } from "@/utils/endpoints";
import { emptyResponse, jsonResponse } from "@/__tests__/helpers/http";
import {
    requestAt,
    routeKeyOf,
    stubFetchRoutes,
} from "@/__tests__/utils/_helpers/fetchRoutes";

const REFRESH_KEY = `POST ${ENDPOINTS.refresh}`;
const ME_KEY = `GET ${ENDPOINTS.me}`;

/**
 * 재발급(refresh) 요청 호출 횟수를 셉니다.
 * @param fetchMock 검사할 fetch mock
 * @returns 재발급 요청 횟수
 */
function refreshCount(fetchMock: ReturnType<typeof stubFetchRoutes>): number {
    return fetchMock.mock.calls.filter(
        ([input]) => routeKeyOf(input) === REFRESH_KEY,
    ).length;
}

/**
 * 지정한 밀리초만큼 실제 시간을 기다립니다 (동시성 테스트에서 다른 훅이 먼저 실행되도록 함).
 * @param ms 대기 시간 (밀리초)
 * @returns 대기가 끝나면 완료되는 Promise
 */
function wait(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

describe("api (ky 인스턴스 + Access Token 캐시)", () => {
    beforeEach(() => {
        clearCachedAccessToken();
    });

    afterEach(() => {
        clearCachedAccessToken();
    });

    describe("Authorization 헤더 첨부", () => {
        it("재발급받은 토큰을 Bearer 형식으로 Authorization 헤더에 첨부하는가?", async () => {
            const fetchMock = stubFetchRoutes({
                [REFRESH_KEY]: () =>
                    emptyResponse(200, { headers: { Authorization: "abc" } }),
                [ME_KEY]: () => jsonResponse({ ok: true }),
            });

            await api.get(ENDPOINTS.me).json();

            expect(requestAt(fetchMock, 1).headers.get("authorization")).toBe(
                "Bearer abc",
            );
        });

        it("이미 Bearer 접두사가 있는 토큰은 중복으로 붙이지 않는가?", async () => {
            const fetchMock = stubFetchRoutes({
                [REFRESH_KEY]: () =>
                    emptyResponse(200, {
                        headers: { Authorization: "Bearer xyz" },
                    }),
                [ME_KEY]: () => jsonResponse({ ok: true }),
            });

            await api.get(ENDPOINTS.me).json();

            expect(requestAt(fetchMock, 1).headers.get("authorization")).toBe(
                "Bearer xyz",
            );
        });

        it("재발급 응답에 토큰이 없으면 Authorization 헤더 없이 요청하는가?", async () => {
            const fetchMock = stubFetchRoutes({
                [REFRESH_KEY]: () => emptyResponse(401),
                [ME_KEY]: () => jsonResponse({ ok: true }),
            });

            await api.get(ENDPOINTS.me).json();

            expect(
                requestAt(fetchMock, 1).headers.get("authorization"),
            ).toBeNull();
        });

        it("setCachedAccessToken 으로 저장한 토큰은 재발급 없이 바로 사용하는가?", async () => {
            setCachedAccessToken("cached");
            const fetchMock = stubFetchRoutes({
                [ME_KEY]: () => jsonResponse({ ok: true }),
            });

            await api.get(ENDPOINTS.me).json();

            expect(refreshCount(fetchMock)).toBe(0);
            expect(requestAt(fetchMock, 0).headers.get("authorization")).toBe(
                "Bearer cached",
            );
        });

        it("setCachedAccessToken(null) 이면 캐시를 비워 다음 요청에서 다시 재발급하는가?", async () => {
            setCachedAccessToken("cached");
            setCachedAccessToken(null);
            const fetchMock = stubFetchRoutes({
                [REFRESH_KEY]: () =>
                    emptyResponse(200, { headers: { Authorization: "new" } }),
                [ME_KEY]: () => jsonResponse({ ok: true }),
            });

            await api.get(ENDPOINTS.me).json();

            expect(refreshCount(fetchMock)).toBe(1);
        });
    });

    describe("토큰 캐시 (TTL)", () => {
        it("유효한 캐시 토큰이 있으면 여러 요청에서 재발급을 다시 하지 않는가?", async () => {
            const fetchMock = stubFetchRoutes({
                [REFRESH_KEY]: () =>
                    emptyResponse(200, { headers: { Authorization: "abc" } }),
                [ME_KEY]: () => jsonResponse({ ok: true }),
            });

            await api.get(ENDPOINTS.me).json();
            await api.get(ENDPOINTS.me).json();

            expect(refreshCount(fetchMock)).toBe(1);
        });

        it("5분 TTL 이 지나면 캐시를 무시하고 다시 재발급하는가?", async () => {
            const start = Temporal.Instant.fromEpochMilliseconds(1_000_000);
            const instantSpy = vi
                .spyOn(Temporal.Now, "instant")
                .mockReturnValue(start);
            const fetchMock = stubFetchRoutes({
                [REFRESH_KEY]: () =>
                    emptyResponse(200, { headers: { Authorization: "abc" } }),
                [ME_KEY]: () => jsonResponse({ ok: true }),
            });

            await api.get(ENDPOINTS.me).json();

            instantSpy.mockReturnValue(
                Temporal.Instant.fromEpochMilliseconds(
                    1_000_000 + 4 * 60 * 1000,
                ),
            );
            await api.get(ENDPOINTS.me).json();
            expect(refreshCount(fetchMock)).toBe(1);

            instantSpy.mockReturnValue(
                Temporal.Instant.fromEpochMilliseconds(
                    1_000_000 + 5 * 60 * 1000,
                ),
            );
            await api.get(ENDPOINTS.me).json();
            expect(refreshCount(fetchMock)).toBe(2);
        });
    });

    describe("재발급 요청 병합", () => {
        it("동시에 여러 요청이 들어와도 재발급 요청은 한 번만 보내는가?", async () => {
            let release!: () => void;
            const gate = new Promise<void>((resolve) => {
                release = resolve;
            });
            const fetchMock = stubFetchRoutes({
                [REFRESH_KEY]: async () => {
                    await gate;
                    return emptyResponse(200, {
                        headers: { Authorization: "abc" },
                    });
                },
                [ME_KEY]: () => jsonResponse({ ok: true }),
            });

            const requests = Promise.all([
                api.get(ENDPOINTS.me).json(),
                api.get(ENDPOINTS.me).json(),
                api.get(ENDPOINTS.me).json(),
            ]);
            await wait(10);
            release();
            await requests;

            expect(refreshCount(fetchMock)).toBe(1);
        });

        it("재발급 도중 clearCachedAccessToken 이 호출되면 이전 세션의 토큰은 캐시에 저장하지 않는가?", async () => {
            let release!: () => void;
            const gate = new Promise<void>((resolve) => {
                release = resolve;
            });
            const fetchMock = stubFetchRoutes({
                [REFRESH_KEY]: async () => {
                    await gate;
                    return emptyResponse(200, {
                        headers: { Authorization: "stale" },
                    });
                },
                [ME_KEY]: () => jsonResponse({ ok: true }),
            });

            const pending = api.get(ENDPOINTS.me).json();
            await wait(10);
            clearCachedAccessToken();
            release();
            await pending;

            // 이전 재발급 결과(stale)는 헤더에 쓰이지 않아야 함
            expect(
                requestAt(fetchMock, 1).headers.get("authorization"),
            ).toBeNull();

            // 캐시가 비어 있으므로 다음 요청은 새로 재발급
            await api.get(ENDPOINTS.me).json();
            expect(refreshCount(fetchMock)).toBe(2);
        });
    });

    describe("401 응답 처리", () => {
        it("401 을 받으면 토큰을 강제 재발급한 뒤 1회 재시도하여 성공하는가?", async () => {
            let refreshCalls = 0;
            let meCalls = 0;
            const fetchMock = stubFetchRoutes({
                [REFRESH_KEY]: () => {
                    refreshCalls++;
                    return emptyResponse(200, {
                        headers: { Authorization: `t${refreshCalls}` },
                    });
                },
                [ME_KEY]: () => {
                    meCalls++;
                    return meCalls === 1
                        ? emptyResponse(401)
                        : jsonResponse({ ok: true });
                },
            });

            const result = await api.get(ENDPOINTS.me).json();

            expect(result).toEqual({ ok: true });
            expect(refreshCalls).toBe(2);
            // 호출 순서: 재발급(t1), 401 응답, 강제 재발급(t2), 재시도
            expect(requestAt(fetchMock, 3).headers.get("authorization")).toBe(
                "Bearer t2",
            );
        });

        it("재시도 후에도 401 이면 HTTPError 를 던지고 재시도는 한 번만 하는가?", async () => {
            const fetchMock = stubFetchRoutes({
                [REFRESH_KEY]: () =>
                    emptyResponse(200, { headers: { Authorization: "abc" } }),
                [ME_KEY]: () => emptyResponse(401),
            });

            const error = await api
                .get(ENDPOINTS.me)
                .json()
                .catch((e: unknown) => e);

            expect(isHTTPError(error)).toBe(true);
            expect(refreshCount(fetchMock)).toBe(2);
            const meCalls = fetchMock.mock.calls.filter(
                ([input]) => routeKeyOf(input) === ME_KEY,
            );
            expect(meCalls).toHaveLength(2);
        });

        it("동시에 여러 요청이 401 을 받아도 강제 재발급은 한 번만 보내는가?", async () => {
            let meCalls = 0;
            let release!: () => void;
            const gate = new Promise<void>((resolve) => {
                release = resolve;
            });
            const fetchMock = stubFetchRoutes({
                [REFRESH_KEY]: async () => {
                    await gate;
                    return emptyResponse(200, {
                        headers: { Authorization: "t1" },
                    });
                },
                [ME_KEY]: () => {
                    meCalls++;
                    return meCalls <= 2
                        ? emptyResponse(401)
                        : jsonResponse({ ok: true });
                },
            });
            // 만료되지 않은 토큰으로 두 요청을 동시에 보내 둘 다 401 을 받도록 함
            setCachedAccessToken("old");

            const requests = Promise.all([
                api.get(ENDPOINTS.me).json(),
                api.get(ENDPOINTS.me).json(),
            ]);
            // 두 요청의 401 처리가 모두 끝난 뒤 재발급 응답을 돌려줌
            await wait(20);
            release();
            const results = await requests;

            expect(results).toEqual([{ ok: true }, { ok: true }]);
            expect(refreshCount(fetchMock)).toBe(1);
        });
    });
});
