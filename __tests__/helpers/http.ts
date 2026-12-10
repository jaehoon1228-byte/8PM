import { HTTPError, type NormalizedOptions } from "ky";
import { vi } from "vitest";

/** 응답 생성 옵션 (상태 코드 및 추가 헤더) */
type ResponseOptions = ResponseInit & { headers?: Record<string, string> };

/**
 * JSON 본문을 가진 응답을 만듭니다.
 * @param body JSON 으로 직렬화할 응답 본문
 * @param init 상태 코드 및 추가 헤더 (content-type 은 application/json 이 기본)
 * @returns JSON 응답 객체
 */
export function jsonResponse(body: unknown, init?: ResponseOptions): Response {
    return new Response(JSON.stringify(body), {
        ...init,
        headers: { "content-type": "application/json", ...init?.headers },
    });
}

/**
 * 텍스트 본문을 가진 응답을 만듭니다.
 * @param text 응답 본문 문자열
 * @param init 상태 코드 및 추가 헤더 (content-type 은 text/plain;charset=UTF-8 이 기본)
 * @returns 텍스트 응답 객체
 */
export function textResponse(text: string, init?: ResponseOptions): Response {
    return new Response(text, {
        ...init,
        headers: {
            "content-type": "text/plain;charset=UTF-8",
            ...init?.headers,
        },
    });
}

/**
 * 본문이 없는 응답을 만듭니다.
 * @param status 상태 코드 (예: 204, 401)
 * @param init 추가 헤더
 * @returns 본문이 없는 응답 객체
 */
export function emptyResponse(
    status: number,
    init?: ResponseOptions,
): Response {
    return new Response(null, { ...init, status });
}

/**
 * 전역 `fetch` 를 mock 함수로 교체하고 반환합니다.
 * ky 는 요청마다 `globalThis.fetch` 를 읽으므로 테스트 안에서 호출하면 적용됩니다.
 * 교체는 `unstubGlobals` 설정으로 테스트 후 자동 원복됩니다.
 * @returns 교체된 fetch mock (`mockResolvedValue` 등으로 응답을 지정)
 */
export function stubFetch() {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
}

/**
 * ky 의 `HTTPError` 인스턴스를 만듭니다. 실제 ky 에러처럼 `isHTTPError()` 가 true 를 반환합니다.
 * ky 는 에러 응답의 본문을 `error.data` 로 미리 읽으므로, 응답 본문은 비워 두고 `data` 에 값을 넣습니다.
 * @param status HTTP 상태 코드
 * @param data 에러 응답 본문으로 간주할 데이터 (`error.data`)
 * @param headers 응답 헤더
 * @returns 상태 코드와 데이터를 가진 HTTPError
 */
export function createHttpError(
    status: number,
    data?: unknown,
    headers?: Record<string, string>,
): HTTPError {
    const request = new Request("http://localhost/test");
    const response = new Response(null, { status, headers });
    // 테스트에서 사용하지 않는 정규화된 옵션은 빈 객체로 대체
    const error = new HTTPError(response, request, {} as NormalizedOptions);
    error.data = data;
    return error;
}
