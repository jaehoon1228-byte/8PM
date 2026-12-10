import { vi } from "vitest";

/**
 * Next.js `redirect()` 를 흉내 내는 에러입니다. 실제 redirect() 처럼 호출 지점에서 실행을 중단합니다.
 */
export class RedirectError extends Error {
    /** 이동할 URL */
    readonly url: string;

    /**
     * @param url 이동할 URL
     */
    constructor(url: string) {
        super(`NEXT_REDIRECT:${url}`);
        this.url = url;
    }
}

/**
 * Next.js `notFound()` 를 흉내 내는 에러입니다. 실제 notFound() 처럼 호출 지점에서 실행을 중단합니다.
 */
export class NotFoundError extends Error {
    constructor() {
        super("NEXT_NOT_FOUND");
    }
}

/**
 * `useRouter()` 가 반환하는 라우터의 mock 함수 모음입니다.
 */
export const routerMock = {
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    refresh: vi.fn(),
    prefetch: vi.fn(),
};

/** 현재 경로 (`usePathname()` 이 반환하는 값) */
let currentPathname = "/";

/** 현재 쿼리 문자열 (`useSearchParams()` 가 반환하는 값의 원본) */
let currentSearch = "";

/**
 * `usePathname()` 이 반환할 경로를 설정합니다.
 * @param pathname 설정할 경로 (예: `/chat/abc`)
 */
export function setMockPathname(pathname: string): void {
    currentPathname = pathname;
}

/**
 * `useSearchParams()` 가 반환할 쿼리 파라미터를 설정합니다.
 * @param params 쿼리 파라미터 객체
 */
export function setMockSearchParams(params: Record<string, string>): void {
    currentSearch = new URLSearchParams(params).toString();
}

/**
 * 경로와 쿼리 파라미터를 초기 상태(`/`, 빈 쿼리)로 되돌립니다.
 * 테스트의 `beforeEach` 에서 호출합니다.
 */
export function resetNavigationMocks(): void {
    currentPathname = "/";
    currentSearch = "";
}

/**
 * `next/navigation` 모듈을 대체하는 mock 모듈 객체입니다.
 * 사용 예: `vi.mock("next/navigation", async () => (await import("@/__tests__/helpers/nextNavigation")).nextNavigationMock);`
 */
export const nextNavigationMock = {
    useRouter: () => routerMock,
    usePathname: () => currentPathname,
    useSearchParams: () => new URLSearchParams(currentSearch),
    /**
     * `redirect()` mock. 호출 시 RedirectError 를 던집니다.
     * @param url 이동할 URL
     * @returns 반환하지 않고 항상 throw 합니다.
     * @throws {RedirectError} 항상 발생합니다.
     */
    redirect: vi.fn((url: string): never => {
        throw new RedirectError(url);
    }),
    /**
     * `permanentRedirect()` mock. 호출 시 RedirectError 를 던집니다.
     * @param url 이동할 URL
     * @returns 반환하지 않고 항상 throw 합니다.
     * @throws {RedirectError} 항상 발생합니다.
     */
    permanentRedirect: vi.fn((url: string): never => {
        throw new RedirectError(url);
    }),
    /**
     * `notFound()` mock. 호출 시 NotFoundError 를 던집니다.
     * @returns 반환하지 않고 항상 throw 합니다.
     * @throws {NotFoundError} 항상 발생합니다.
     */
    notFound: vi.fn((): never => {
        throw new NotFoundError();
    }),
};
