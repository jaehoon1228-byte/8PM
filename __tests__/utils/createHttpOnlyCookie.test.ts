import { describe, expect, it, vi } from "vitest";

const cookieStoreMock = {
    set: vi.fn(),
    delete: vi.fn(),
};

vi.mock("next/headers", () => ({
    cookies: vi.fn(async () => cookieStoreMock),
}));

import * as cookieModule from "@/utils/createHttpOnlyCookie";

const THIRTY_DAYS_SECONDS = 30 * 24 * 60 * 60;

describe("setRefreshToken", () => {
    it("개발 환경에서는 HttpOnly refreshToken 쿠키를 30일 만료로 설정한다", async () => {
        vi.stubEnv("NODE_ENV", "development");

        await cookieModule.setRefreshToken("rt-1");

        expect(cookieStoreMock.set).toHaveBeenCalledWith(
            "refreshToken",
            "rt-1",
            {
                httpOnly: true,
                maxAge: THIRTY_DAYS_SECONDS,
                sameSite: "lax",
                secure: false,
                path: "/",
            },
        );
    });

    it("운영 환경에서는 secure 와 sameSite=none 을 사용하고 COOKIE_DOMAIN 을 지정한다", async () => {
        vi.stubEnv("NODE_ENV", "production");
        vi.stubEnv("COOKIE_DOMAIN", "example.com");

        await cookieModule.setRefreshToken("rt-2");

        expect(cookieStoreMock.set).toHaveBeenCalledWith(
            "refreshToken",
            "rt-2",
            expect.objectContaining({
                httpOnly: true,
                maxAge: THIRTY_DAYS_SECONDS,
                sameSite: "none",
                secure: true,
                path: "/",
                domain: "example.com",
            }),
        );
    });

    it("운영 환경이라도 COOKIE_DOMAIN 이 없으면 domain 속성을 넣지 않는다", async () => {
        vi.stubEnv("NODE_ENV", "production");
        vi.stubEnv("COOKIE_DOMAIN", "");

        await cookieModule.setRefreshToken("rt-3");

        const options = cookieStoreMock.set.mock.calls[0][2] as Record<
            string,
            unknown
        >;
        expect(options).not.toHaveProperty("domain");
    });
});

describe("clearRefreshToken", () => {
    it("refreshToken 쿠키를 삭제한다", async () => {
        await cookieModule.clearRefreshToken();

        expect(cookieStoreMock.delete).toHaveBeenCalledWith("refreshToken");
    });
});

describe("모듈 공개 범위", () => {
    it("refreshToken 을 읽어 반환하는 함수는 외부에 노출되지 않는다 (서버 액션으로 HttpOnly 토큰이 새지 않도록)", () => {
        expect(Object.keys(cookieModule)).not.toContain("getRefreshToken");
    });
});
