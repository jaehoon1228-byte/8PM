/**
 * 시드 데이터의 대표 계정 식별자 모음입니다. 모든 계정의 비밀번호는 `Password1!` 입니다.
 */
export const SEED_USERS = {
    /** 최고관리자 (회사 10) */
    master: { companyId: 10, employeeId: 20260000 },
    /** 중간관리자 (회사 10) */
    manager: { companyId: 10, employeeId: 20260041 },
    /** 하위관리자 (회사 10) */
    user: { companyId: 10, employeeId: 20260101 },
    /** 중간관리자 (회사 20, 다른 회사 데이터 격리 검증용) */
    otherCompanyManager: { companyId: 20, employeeId: 20260201 },
    /** 하위관리자 (회사 20, 다른 회사 데이터 격리 검증용) */
    otherCompanyUser: { companyId: 20, employeeId: 20260202 },
} as const;

/**
 * 인메모리 Mock DB 를 초기화합니다. 다음 접근 시 시드 데이터로 다시 생성됩니다.
 */
export function resetMockDb(): void {
    globalThis.__mesMockDb = undefined;
}

/**
 * Mock 인증 헤더 값을 만듭니다. `resolveMockUserFromRequest` 가 이 형식에서 사용자를 식별합니다.
 * @param companyId 회사 일련번호
 * @param employeeId 사원번호
 * @returns `Bearer mock-access-{companyId}_{employeeId}-0` 형식의 Authorization 헤더 값
 */
export function mockAuthHeader(companyId: number, employeeId: number): string {
    return `Bearer mock-access-${companyId}_${employeeId}-0`;
}

/** `createRequest` 옵션 */
interface RequestOptions {
    /** HTTP 메서드 (기본값: GET) */
    method?: string;
    /** JSON 으로 직렬화할 본문 (지정 시 content-type 을 application/json 으로 설정) */
    json?: unknown;
    /** 직접 지정할 본문 (`json` 이 없을 때 사용) */
    body?: BodyInit;
    /** 추가 요청 헤더 */
    headers?: Record<string, string>;
    /** 지정 시 Mock 인증 헤더를 추가할 사용자 */
    auth?: { companyId: number; employeeId: number };
}

/**
 * 라우트 핸들러 테스트에 사용할 Request 객체를 만듭니다.
 * @param path 요청 경로 (예: `/api/v1/users/me`), 기준 주소는 `http://localhost`
 * @param options 메서드, 본문, 헤더 및 인증 사용자 옵션
 * @returns 생성된 Request 객체
 */
export function createRequest(
    path: string,
    options: RequestOptions = {},
): Request {
    const { method, json, body, headers, auth } = options;
    const requestHeaders = new Headers(headers);

    if (json !== undefined) {
        requestHeaders.set("content-type", "application/json");
    }
    if (auth) {
        requestHeaders.set(
            "authorization",
            mockAuthHeader(auth.companyId, auth.employeeId),
        );
    }

    return new Request(new URL(path, "http://localhost"), {
        method,
        headers: requestHeaders,
        body: json !== undefined ? JSON.stringify(json) : body,
    });
}

/**
 * Next 16 동적 라우트의 두 번째 인자(context)를 만듭니다. Next 16 에서는 `params` 가 Promise 입니다.
 * @param params 동적 세그먼트 값 (예: `{ sessionId: "abc" }`)
 * @returns `{ params: Promise<T> }` 형태의 route context
 */
export function routeParams<T extends Record<string, string>>(
    params: T,
): { params: Promise<T> } {
    return { params: Promise.resolve(params) };
}
