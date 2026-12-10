import { beforeEach, describe, expect, it, vi } from "vitest";
import AdminPage from "@/app/admin/page";
import AdminDashboard from "@/components/admin/AdminDashboard";
import { getAdminInitialData } from "@/utils/serverApi";
import {
    NotFoundError,
    RedirectError,
} from "@/__tests__/helpers/nextNavigation";

vi.mock(
    "next/navigation",
    async () =>
        (await import("@/__tests__/helpers/nextNavigation")).nextNavigationMock,
);

vi.mock("@/utils/serverApi", () => ({
    getAdminInitialData: vi.fn(),
}));

vi.mock("@/components/admin/AdminDashboard", () => ({
    default: () => null,
}));

/**
 * 서버 초기 데이터 mock 값을 만듭니다.
 * @param role 요청자 권한 코드
 * @returns getAdminInitialData 반환값
 */
function initialData(role: string) {
    const userInfo = {
        companyId: 10,
        employeeId: 20260041,
        role,
        username: "관리자",
    };
    return { status: "ok", data: { userInfo, users: [], files: [] } };
}

describe("app/admin/page.tsx", () => {
    beforeEach(() => {
        vi.mocked(getAdminInitialData).mockReset();
    });

    it("세션이 만료되면 /login 으로 리다이렉트하는가?", async () => {
        vi.mocked(getAdminInitialData).mockResolvedValue({
            status: "expired",
            data: {},
        } as never);

        await expect(AdminPage()).rejects.toMatchObject({ url: "/login" });
        await expect(AdminPage()).rejects.toBeInstanceOf(RedirectError);
    });

    it("일반 사원(ROLE_USER)이면 404 처리하는가?", async () => {
        vi.mocked(getAdminInitialData).mockResolvedValue(
            initialData("ROLE_USER") as never,
        );

        await expect(AdminPage()).rejects.toBeInstanceOf(NotFoundError);
    });

    it("중간관리자 이상이면 관리자 대시보드를 초기 데이터와 함께 반환하는가?", async () => {
        const data = initialData("ROLE_MANAGER");
        vi.mocked(getAdminInitialData).mockResolvedValue(data as never);

        const element = await AdminPage();

        expect(element.type).toBe(AdminDashboard);
        expect(element.props).toEqual({
            userInfo: data.data.userInfo,
            initialData: data.data,
        });
    });
});
