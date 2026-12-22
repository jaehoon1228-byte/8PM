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

const { settingsModalSpy } = vi.hoisted(() => ({
    settingsModalSpy: vi.fn(),
}));

vi.mock("@/components/dashboard/SettingsModal", async () => {
    const React = await import("react");
    return {
        default: (props: {
            isOpen: boolean;
            onClose: () => void;
            userInfo?: { username: string };
        }) => {
            settingsModalSpy(props);
            return React.createElement(
                "button",
                { type: "button", onClick: props.onClose },
                `settings:${props.isOpen}:${props.userInfo?.username}`,
            );
        },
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
        settingsModalSpy.mockClear();
    });

    it("설정 모달을 열린 상태로 사용자 정보와 함께 렌더링하는가?", () => {
        render(<SettingsPageClient userInfo={userInfo} />);

        expect(screen.getByText("settings:true:홍길동")).toBeTruthy();
    });

    it("ISO 문자열 생성일자를 ZonedDateTime 으로 변환해 설정 모달에 전달하는가?", () => {
        render(
            <SettingsPageClient
                userInfo={{ ...userInfo, createdAt: "2026-01-01T00:00:00Z" }}
            />,
        );

        const props: {
            userInfo?: { createdAt?: Temporal.ZonedDateTime };
        } = settingsModalSpy.mock.lastCall?.[0];
        expect(props.userInfo?.createdAt).toBeInstanceOf(
            Temporal.ZonedDateTime,
        );
        expect(props.userInfo?.createdAt?.epochMilliseconds).toBe(
            Date.parse("2026-01-01T00:00:00Z"),
        );
    });

    it("모달을 닫으면 채팅 페이지로 이동하는가?", () => {
        render(<SettingsPageClient userInfo={userInfo} />);

        fireEvent.click(screen.getByText("settings:true:홍길동"));

        expect(routerMock.push).toHaveBeenCalledWith("/chat");
    });
});
