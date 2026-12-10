import { beforeEach, describe, expect, it, vi } from "vitest";
import HomePage from "@/app/page";
import { getDashboardInitialData } from "@/utils/serverApi";
import { RedirectError } from "@/__tests__/helpers/nextNavigation";

vi.mock(
    "next/navigation",
    async () =>
        (await import("@/__tests__/helpers/nextNavigation")).nextNavigationMock,
);

vi.mock("@/utils/serverApi", () => ({
    getDashboardInitialData: vi.fn(),
}));

/** 인증된 사용자의 SSR 결과를 만듭니다. */
function okResult(role: string) {
    return {
        status: "ok" as const,
        data: {
            userInfo: {
                companyId: 10,
                employeeId: 20260041,
                username: "홍길동",
                email: "hong@example.com",
                role,
            },
            chatSessions: [],
            files: [],
        },
    };
}

describe("app/page.tsx (루트 진입 리다이렉트)", () => {
    beforeEach(() => {
        vi.mocked(getDashboardInitialData).mockReset();
    });

    it("세션이 만료되었으면 로그인 페이지로 리다이렉트하는가?", async () => {
        vi.mocked(getDashboardInitialData).mockResolvedValue({
            status: "expired",
        });

        await expect(HomePage()).rejects.toMatchObject({ url: "/login" });
    });

    it("로그인 상태지만 사용자 정보가 없으면 로그인 페이지로 리다이렉트하는가?", async () => {
        vi.mocked(getDashboardInitialData).mockResolvedValue({
            status: "ok",
            data: { userInfo: null, chatSessions: null, files: null },
        });

        const error = await HomePage().catch((e: unknown) => e);

        expect(error).toBeInstanceOf(RedirectError);
        expect((error as RedirectError).url).toBe("/login");
    });

    it("인증된 사용자는 역할별 홈 경로(/chat)로 리다이렉트하는가?", async () => {
        vi.mocked(getDashboardInitialData).mockResolvedValue(
            okResult("ROLE_USER"),
        );

        const error = await HomePage().catch((e: unknown) => e);

        expect(error).toBeInstanceOf(RedirectError);
        expect((error as RedirectError).url).toBe("/chat");
    });

    it("관리자 권한 사용자도 /chat 으로 리다이렉트하는가?", async () => {
        vi.mocked(getDashboardInitialData).mockResolvedValue(
            okResult("ROLE_MASTER"),
        );

        await expect(HomePage()).rejects.toMatchObject({ url: "/chat" });
    });
});
