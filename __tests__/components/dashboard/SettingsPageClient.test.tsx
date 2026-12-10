import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import SettingsPageClient from "@/components/dashboard/SettingsPageClient";
import {
    routerMock,
    resetNavigationMocks,
} from "@/__tests__/helpers/nextNavigation";

vi.mock(
    "next/navigation",
    async () =>
        (await import("@/__tests__/helpers/nextNavigation")).nextNavigationMock,
);

vi.mock("@/components/dashboard/SettingsModal", async () => {
    const React = await import("react");
    return {
        default: (props: {
            isOpen: boolean;
            onClose: () => void;
            userInfo?: { username: string };
        }) =>
            React.createElement(
                "button",
                { type: "button", onClick: props.onClose },
                `settings:${props.isOpen}:${props.userInfo?.username}`,
            ),
    };
});

/** 테스트용 사용자 정보 */
const userInfo = {
    companyId: 10,
    employeeId: 20260041,
    username: "홍길동",
    email: "hong@example.com",
    role: "ROLE_MANAGER",
};

describe("SettingsPageClient", () => {
    beforeEach(() => {
        resetNavigationMocks();
    });

    it("설정 모달을 열린 상태로 사용자 정보와 함께 렌더링하는가?", () => {
        render(<SettingsPageClient userInfo={userInfo} />);

        expect(screen.getByText("settings:true:홍길동")).toBeTruthy();
    });

    it("모달을 닫으면 채팅 페이지로 이동하는가?", () => {
        render(<SettingsPageClient userInfo={userInfo} />);

        fireEvent.click(screen.getByText("settings:true:홍길동"));

        expect(routerMock.push).toHaveBeenCalledWith("/chat");
    });
});
