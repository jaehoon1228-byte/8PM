import { beforeEach, describe, expect, it, vi } from "vitest";
import SettingsPage from "@/app/settings/page";
import SettingsPageClient from "@/components/dashboard/SettingsPageClient";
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

vi.mock("@/components/dashboard/SettingsPageClient", () => ({
    default: () => null,
}));

/** SSR 사용자 정보 */
const serverUser = {
    companyId: 10,
    employeeId: 20260041,
    username: "홍길동",
    email: "hong@example.com",
    role: "ROLE_MANAGER",
    createdAt: "2026-01-01T00:00:00",
};

describe("app/settings/page.tsx", () => {
    beforeEach(() => {
        vi.mocked(getDashboardInitialData).mockReset();
    });

    it("세션이 만료되었으면 로그인 페이지로 리다이렉트하는가?", async () => {
        vi.mocked(getDashboardInitialData).mockResolvedValue({
            status: "expired",
        });

        await expect(SettingsPage()).rejects.toBeInstanceOf(RedirectError);
        await expect(SettingsPage()).rejects.toMatchObject({ url: "/login" });
    });

    it("사용자 정보가 없으면 로그인 페이지로 리다이렉트하는가?", async () => {
        vi.mocked(getDashboardInitialData).mockResolvedValue({
            status: "ok",
            data: { userInfo: null, chatSessions: [], files: [] },
        });

        await expect(SettingsPage()).rejects.toMatchObject({ url: "/login" });
    });

    it("인증된 사용자는 직렬화 가능한 형태 그대로 설정 클라이언트에 전달하는가?", async () => {
        vi.mocked(getDashboardInitialData).mockResolvedValue({
            status: "ok",
            data: { userInfo: serverUser, chatSessions: [], files: [] },
        });

        const element = await SettingsPage();

        expect(element.type).toBe(SettingsPageClient);
        const props = element.props as {
            userInfo: {
                username: string;
                companyId: number;
                createdAt?: string;
            };
        };
        expect(props.userInfo.username).toBe("홍길동");
        expect(props.userInfo.companyId).toBe(10);
        expect(props.userInfo.createdAt).toBe(serverUser.createdAt);
    });
});
