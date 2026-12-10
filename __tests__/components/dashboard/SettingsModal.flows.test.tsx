import { beforeEach, describe, expect, it, vi } from "vitest";
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react";
import SettingsModal from "@/components/dashboard/SettingsModal";
import type { UserInfo } from "@/types/dashboard";
import { logout } from "@/utils/dashboardApi";
import { PREFERENCES_EVENT } from "@/utils/preferences";
import { ThemeMode, usePreferenceStore } from "@/utils/store/preferenceStore";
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

/** 일반 관리자(ROLE_MANAGER) 사용자 정보 */
const managerInfo: UserInfo = {
    companyId: 10,
    companyName: "테스트 회사",
    employeeId: 20260041,
    username: "홍길동",
    email: "hong@example.com",
    role: "ROLE_MANAGER",
    createdAt: Temporal.ZonedDateTime.from(
        "2026-01-01T00:00:00+09:00[Asia/Seoul]",
    ),
};

/** 하위관리자(ROLE_USER) 사용자 정보 */
const employeeInfo: UserInfo = { ...managerInfo, role: "ROLE_USER" };

/**
 * 설정 모달을 열린 상태로 렌더링합니다.
 * @param userInfo 사용자 정보
 * @param onClose 닫기 콜백 mock
 * @returns 렌더링 결과
 */
function renderModal(
    userInfo: UserInfo | undefined = managerInfo,
    onClose = vi.fn(),
) {
    return render(
        <SettingsModal isOpen onClose={onClose} userInfo={userInfo} />,
    );
}

/**
 * 설정 행(라벨 기준)의 토글 버튼을 찾습니다.
 * @param label 행의 제목 문구 (예: "다크 모드")
 * @returns 토글 버튼 요소
 */
function getToggle(label: string): HTMLButtonElement {
    const row = screen.getByText(label).closest(".justify-between");
    const button = row?.querySelector("button");
    if (!(button instanceof HTMLButtonElement)) {
        throw new Error(`${label} 토글을 찾을 수 없습니다.`);
    }
    return button;
}

describe("SettingsModal 세부 흐름", () => {
    beforeEach(() => {
        resetNavigationMocks();
        usePreferenceStore.setState({
            theme: ThemeMode.Light,
            notifications: false,
        });
        document.documentElement.classList.remove("dark");
    });

    describe("화면 이동", () => {
        it("내 정보 관리 메뉴를 누르면 계정 상세 화면으로 이동하는가?", () => {
            renderModal();

            fireEvent.click(screen.getByText("내 정보 관리"));

            expect(
                screen.getByText("내 정보 관리", { selector: "h2" }),
            ).toBeTruthy();
            expect(screen.getByText("hong@example.com")).toBeTruthy();
            expect(screen.getByText("테스트 회사")).toBeTruthy();
        });

        it("계정 상세 화면에서 값이 없으면 기본 문구를 표시하는가?", () => {
            render(
                <SettingsModal isOpen onClose={vi.fn()} userInfo={undefined} />,
            );

            fireEvent.click(screen.getByText("내 정보 관리"));

            expect(screen.getByText("사원", { selector: "h4" })).toBeTruthy();
            expect(screen.getByText("MES 스마트팩토리")).toBeTruthy();
        });

        it("계정 상세 화면에서 권한 라벨과 생성일자를 한국어로 표시하는가?", () => {
            renderModal();

            fireEvent.click(screen.getByText("내 정보 관리"));

            expect(screen.getByText("(ROLE_MANAGER)")).toBeTruthy();
            expect(screen.getByText("2026년 1월 1일")).toBeTruthy();
            expect(screen.getByText("10")).toBeTruthy();
            expect(screen.getByText("20260041")).toBeTruthy();
        });

        it("뒤로 버튼을 누르면 환경 설정 메인 화면으로 돌아가는가?", () => {
            renderModal();
            fireEvent.click(screen.getByText("내 정보 관리"));

            fireEvent.click(screen.getByTitle("뒤로"));

            expect(
                screen.getByText("환경 설정", { selector: "h2" }),
            ).toBeTruthy();
        });

        it("메인 화면에는 뒤로 버튼이 없는가?", () => {
            renderModal();

            expect(screen.queryByTitle("뒤로")).toBeNull();
        });

        it("앱 버전 정보를 표시하는가?", () => {
            renderModal();

            expect(screen.getByText("v1.0.0")).toBeTruthy();
        });
    });

    describe("관리자 페이지 이동", () => {
        it("관리자 이상이면 관리자 페이지 버튼을 표시하고 모달을 닫은 뒤 이동하는가?", () => {
            const onClose = vi.fn();
            renderModal(managerInfo, onClose);

            fireEvent.click(screen.getByText("관리자 페이지"));

            expect(onClose).toHaveBeenCalledTimes(1);
            expect(routerMock.push).toHaveBeenCalledWith("/admin");
        });

        it("하위관리자에게는 관리자 페이지 버튼을 표시하지 않는가?", () => {
            renderModal(employeeInfo);

            expect(screen.queryByText("관리자 페이지")).toBeNull();
        });
    });

    describe("다크 모드", () => {
        it("기본값(라이트)에서 다크 모드를 켜면 저장소와 html 클래스가 갱신되는가?", () => {
            renderModal();

            fireEvent.click(getToggle("다크 모드"));

            expect(usePreferenceStore.getState().theme).toBe(ThemeMode.Dark);
            expect(document.documentElement.classList.contains("dark")).toBe(
                true,
            );
            expect(getToggle("다크 모드").className).toContain("bg-indigo-600");
        });

        it("다크 모드에서 다시 누르면 라이트 테마로 돌아가는가?", () => {
            usePreferenceStore.setState({ theme: ThemeMode.Dark });
            renderModal();

            fireEvent.click(getToggle("다크 모드"));

            expect(usePreferenceStore.getState().theme).toBe(ThemeMode.Light);
            expect(document.documentElement.classList.contains("dark")).toBe(
                false,
            );
            expect(getToggle("다크 모드").className).not.toContain(
                "bg-indigo-600",
            );
        });

        it("저장된 다크 모드 설정으로 토글 초기 상태를 표시하는가?", () => {
            usePreferenceStore.setState({ theme: ThemeMode.Dark });
            renderModal();

            expect(getToggle("다크 모드").className).toContain("bg-indigo-600");
        });

        it("다른 곳에서 설정이 바뀌어 PREFERENCES_EVENT 가 발생하면 토글 상태를 동기화하는가?", () => {
            renderModal();

            act(() => {
                usePreferenceStore.setState({ theme: ThemeMode.Dark });
                window.dispatchEvent(new Event(PREFERENCES_EVENT));
            });

            expect(getToggle("다크 모드").className).toContain("bg-indigo-600");
        });

        it("모달을 닫으면 이벤트 리스너를 해제하여 더 이상 상태를 갱신하지 않는가?", () => {
            const { unmount } = renderModal();
            const removeSpy = vi.spyOn(window, "removeEventListener");

            unmount();

            expect(removeSpy).toHaveBeenCalledWith(
                PREFERENCES_EVENT,
                expect.any(Function),
            );
        });
    });

    describe("푸시 알림", () => {
        it("알림을 켤 때 권한이 아직 기본 상태면 브라우저 권한을 요청하는가?", async () => {
            renderModal();

            fireEvent.click(getToggle("푸시 알림"));

            await waitFor(() => {
                expect(usePreferenceStore.getState().notifications).toBe(true);
            });
            expect(Notification.requestPermission).toHaveBeenCalledTimes(1);
            expect(getToggle("푸시 알림").className).toContain("bg-indigo-600");
        });

        it("이미 권한이 허용된 상태면 권한을 다시 요청하지 않는가?", async () => {
            Object.defineProperty(Notification, "permission", {
                value: "granted",
                configurable: true,
            });
            renderModal();

            fireEvent.click(getToggle("푸시 알림"));

            await waitFor(() => {
                expect(usePreferenceStore.getState().notifications).toBe(true);
            });
            expect(Notification.requestPermission).not.toHaveBeenCalled();
        });

        it("알림을 끄면 저장된 설정이 꺼지고 권한은 요청하지 않는가?", async () => {
            usePreferenceStore.setState({ notifications: true });
            renderModal();

            fireEvent.click(getToggle("푸시 알림"));

            await waitFor(() => {
                expect(usePreferenceStore.getState().notifications).toBe(false);
            });
            expect(Notification.requestPermission).not.toHaveBeenCalled();
        });
    });

    describe("로그아웃", () => {
        it("백엔드 로그아웃이 실패해도 로그인 페이지로 이동하는가?", async () => {
            vi.mocked(logout).mockRejectedValue(new Error("server down"));
            renderModal();

            fireEvent.click(screen.getByText("로그아웃"));

            await waitFor(() => {
                expect(routerMock.push).toHaveBeenCalledWith("/login");
            });
            expect(logout).toHaveBeenCalledTimes(1);
        });
    });

    describe("닫기", () => {
        it("헤더의 닫기 버튼을 누르면 onClose 를 호출하는가?", () => {
            const onClose = vi.fn();
            renderModal(managerInfo, onClose);

            fireEvent.click(screen.getByTitle("닫기"));

            expect(onClose).toHaveBeenCalledTimes(1);
        });

        it("배경을 누르면 onClose 를 호출하고, 카드 내부 클릭은 닫지 않는가?", () => {
            const onClose = vi.fn();
            renderModal(managerInfo, onClose);

            fireEvent.click(screen.getByText("환경 설정", { selector: "h2" }));
            expect(onClose).not.toHaveBeenCalled();

            fireEvent.click(
                screen
                    .getByText("환경 설정", { selector: "h2" })
                    .closest(".fixed") as HTMLElement,
            );
            expect(onClose).toHaveBeenCalledTimes(1);
        });

        it("계정 상세 화면에서 닫으면 다시 열었을 때 메인 화면으로 초기화되는가?", () => {
            const onClose = vi.fn();
            const { rerender } = renderModal(managerInfo, onClose);
            fireEvent.click(screen.getByText("내 정보 관리"));

            fireEvent.click(screen.getByTitle("닫기"));
            rerender(
                <SettingsModal
                    isOpen={false}
                    onClose={onClose}
                    userInfo={managerInfo}
                />,
            );
            rerender(
                <SettingsModal
                    isOpen
                    onClose={onClose}
                    userInfo={managerInfo}
                />,
            );

            expect(
                screen.getByText("환경 설정", { selector: "h2" }),
            ).toBeTruthy();
        });
    });
});
