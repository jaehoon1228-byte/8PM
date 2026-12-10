import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import ChatLayout from "@/app/chat/layout";
import DashboardForm from "@/components/DashboardForm";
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

vi.mock("@/components/DashboardForm", async () => {
    const React = await import("react");
    return {
        default: ({ children }: { children: React.ReactNode }) =>
            React.createElement(
                "section",
                { "data-testid": "dashboard-form" },
                children,
            ),
    };
});

/** 인증된 사용자의 SSR 결과 */
const okResult = {
    status: "ok" as const,
    data: {
        userInfo: {
            companyId: 10,
            employeeId: 20260041,
            username: "홍길동",
            email: "hong@example.com",
            role: "ROLE_USER",
        },
        chatSessions: [],
        files: [],
    },
};

describe("app/chat/layout.tsx", () => {
    beforeEach(() => {
        vi.mocked(getDashboardInitialData).mockReset();
    });

    it("세션이 만료되었으면 로그인 페이지로 리다이렉트하는가?", async () => {
        vi.mocked(getDashboardInitialData).mockResolvedValue({
            status: "expired",
        });

        await expect(ChatLayout({ children: null })).rejects.toBeInstanceOf(
            RedirectError,
        );
        await expect(ChatLayout({ children: null })).rejects.toMatchObject({
            url: "/login",
        });
    });

    it("사용자 정보가 없으면 로그인 페이지로 리다이렉트하는가?", async () => {
        vi.mocked(getDashboardInitialData).mockResolvedValue({
            status: "ok",
            data: { userInfo: null, chatSessions: null, files: null },
        });

        await expect(ChatLayout({ children: null })).rejects.toMatchObject({
            url: "/login",
        });
    });

    it("인증된 사용자에게 SSR 초기 데이터와 children 을 대시보드 폼으로 전달하는가?", async () => {
        vi.mocked(getDashboardInitialData).mockResolvedValue(okResult);

        const element = await ChatLayout({ children: <div>채팅방 본문</div> });
        render(element);

        expect(screen.getByText("채팅방 본문")).toBeTruthy();
        expect(screen.getByTestId("dashboard-form")).toBeTruthy();

        const main = element;
        expect(main.type).toBe("main");
        const form = main.props.children as {
            type: unknown;
            props: { initialData: unknown };
        };
        expect(form.type).toBe(DashboardForm);
        expect(form.props.initialData).toBe(okResult.data);
    });
});
