import { vi } from "vitest";

/**
 * 요청별 응답 생성 함수 모음입니다. 키는 `METHOD 경로?쿼리` 형식입니다 (예: `GET /api/v1/files?shared=true`).
 */
export type RouteMap = Record<string, () => Response | Promise<Response>>;

/** fetch mock 별로 전송된 요청(복제본) 목록을 보관합니다. */
const sentRequests = new WeakMap<object, Request[]>();

/**
 * fetch 인자에서 요청 메서드와 URL 을 읽습니다. Request 본문을 소비하지 않도록 새 Request 를 만들지 않습니다.
 * @param input fetch 의 첫 번째 인자 (Request, URL 또는 문자열)
 * @returns 메서드와 URL 객체
 */
function describeInput(input: RequestInfo | URL): { method: string; url: URL } {
    if (input instanceof Request) {
        return { method: input.method, url: new URL(input.url) };
    }
    return { method: "GET", url: new URL(String(input)) };
}

/**
 * 요청 메서드와 경로(+쿼리)를 키 형식으로 만듭니다.
 * @param input fetch 의 첫 번째 인자 (Request, URL 또는 문자열)
 * @returns `METHOD 경로?쿼리` 형식의 문자열
 */
export function routeKeyOf(input: RequestInfo | URL): string {
    const { method, url } = describeInput(input);
    return `${method} ${url.pathname}${url.search}`;
}

/**
 * 전역 `fetch` 를 경로별 응답 맵으로 교체하고 반환합니다.
 * 등록되지 않은 요청은 에러를 던져 테스트에서 예기치 않은 호출을 드러냅니다.
 * 호출 시점에 요청을 복제해 보관하므로 본문을 나중에 읽어도 안전합니다.
 * @param routes 요청 키별 응답 생성 함수
 * @returns 교체된 fetch mock (호출 기록 검증에 사용)
 */
export function stubFetchRoutes(routes: RouteMap) {
    const sent: Request[] = [];
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
        // 복제는 동기적으로 해 두어 호출 순서와 보관 순서가 일치하도록 함
        sent.push(
            input instanceof Request ? input.clone() : new Request(input),
        );
        const key = routeKeyOf(input);
        const handler = routes[key];
        if (!handler) {
            throw new Error(`등록되지 않은 요청: ${key}`);
        }
        return handler();
    });
    sentRequests.set(fetchMock, sent);
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
}

/**
 * fetch mock 이 보낸 모든 요청(복제본)을 호출 순서대로 반환합니다.
 * @param fetchMock 검사할 fetch mock
 * @returns 전송된 Request 목록
 */
export function sentRequestsOf(
    fetchMock: ReturnType<typeof stubFetchRoutes>,
): Request[] {
    return sentRequests.get(fetchMock) ?? [];
}

/**
 * fetch mock 의 n 번째 호출을 Request 객체로 읽습니다.
 * @param fetchMock 검사할 fetch mock
 * @param index 호출 순서 (0 부터)
 * @returns 해당 호출의 Request 객체 (복제본)
 */
export function requestAt(
    fetchMock: ReturnType<typeof stubFetchRoutes>,
    index: number,
): Request {
    const request = sentRequestsOf(fetchMock)[index];
    if (request === undefined) {
        throw new Error(`${index} 번째 fetch 호출이 없습니다.`);
    }
    return request;
}
