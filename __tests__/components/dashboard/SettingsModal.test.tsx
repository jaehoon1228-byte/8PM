import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import SettingsModal from "@/components/dashboard/SettingsModal";
import { logout } from "@/utils/dashboardApi";
import { setNotificationsPreference } from "@/utils/preferences";
import {
    routerMock,
    resetNavigationMocks,
} from "@/__tests__/helpers/nextNavigation";

vi.mock(
    "next/navigation",
    async () =>
        (await import("@/__tests__/helpers/nextNavigation")).nextNavigationMock,
);

vi.mock("@/utils/api", () => ({
    api: { get: vi.fn() },
}));

vi.mock("@/utils/dashboardApi", () => ({
    logout: vi.fn(),
    removeStoredPersonalFiles: vi.fn(),
}));

vi.mock("@/utils/store/chatSessionStore", () => ({
    removeStoredChatSessions: vi.fn(),
}));

vi.mock("@/utils/preferences", () => ({
    PREFERENCES_EVENT: "mes-preferences-change",
    getPreferences: vi.fn(() => ({ darkMode: "light", notifications: false })),
    getLastLoginTimestamp: vi.fn(() => undefined),
    formatCreatedDate: vi.fn(() => "-"),
    formatRoleLabel: vi.fn(() => "하위관리자"),
    setDarkModePreference: vi.fn(),
    setNotificationsPreference: vi.fn(),
}));

/**
 * 설정 모달을 열린 상태로 렌더링합니다.
 * @param onClose 닫기 콜백 mock
 * @returns 렌더링 결과
 */
function renderModal(onClose = vi.fn()) {
    return render(
        <SettingsModal isOpen onClose={onClose} userInfo={undefined} />,
    );
}

/**
 * 알림 설정 토글 버튼을 찾습니다. 토글은 설명 문구의 행 안에 있습니다.
 * @returns 토글 버튼 요소
 */
function getNotificationToggle(): HTMLButtonElement {
    // 설명 문구에서 위로 올라가며 버튼을 포함하는 첫 행(row)을 찾음
    let row: HTMLElement | null = screen.getByText(/답변이 완료되면 알림을/);
    while (row && !row.querySelector("button")) {
        row = row.parentElement;
    }
    const button = row?.querySelector("button");
    if (!(button instanceof HTMLButtonElement)) {
        throw new Error("알림 토글 버튼을 찾을 수 없습니다.");
    }
    return button;
}

describe("SettingsModal", () => {
    beforeEach(() => {
        resetNavigationMocks();
    });

    it("isOpen 이 false 면 아무것도 렌더링하지 않는다", () => {
        const { container } = render(
            <SettingsModal
                isOpen={false}
                onClose={vi.fn()}
                userInfo={undefined}
            />,
        );

        expect(container.innerHTML).toBe("");
    });

    it("알림 설정이 꺼져 있으면 토글이 활성 스타일이 아니다 (기본 OFF)", () => {
        renderModal();

        expect(getNotificationToggle().className).not.toContain(
            "bg-indigo-600",
        );
    });

    it("알림 토글을 누르면 설정을 저장하고 권한 상태를 갱신한다", async () => {
        renderModal();

        fireEvent.click(getNotificationToggle());

        await waitFor(() => {
            expect(setNotificationsPreference).toHaveBeenCalledWith(true);
        });
        expect(getNotificationToggle().className).toContain("bg-indigo-600");
    });

    it("로그아웃에 성공하면 로그아웃 후 로그인 페이지로 이동한다", async () => {
        vi.mocked(logout).mockResolvedValue(undefined);
        renderModal();

        fireEvent.click(
            screen.getByText("로그아웃").closest("button") as HTMLButtonElement,
        );

        await waitFor(() => {
            expect(routerMock.push).toHaveBeenCalledWith("/login");
        });
        expect(logout).toHaveBeenCalledTimes(1);
    });

    it("로그아웃이 실패하면 오류를 기록하고 로그인 페이지로 이동한다", async () => {
        const error = new Error("network");
        const consoleError = vi
            .spyOn(console, "error")
            .mockImplementation(() => {});
        vi.mocked(logout).mockRejectedValue(error);
        renderModal();

        fireEvent.click(
            screen.getByText("로그아웃").closest("button") as HTMLButtonElement,
        );

        await waitFor(() => {
            expect(routerMock.push).toHaveBeenCalledWith("/login");
        });
        expect(consoleError).toHaveBeenCalledWith("로그아웃 요청 실패:", error);
    });
});
