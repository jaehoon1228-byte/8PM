import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import UserProfile from "@/components/UserProfile";
import { api } from "@/utils/api";
import { logout } from "@/utils/dashboardApi";
import { jsonResponse } from "@/__tests__/helpers/http";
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
}));

/** 테스트용 사용자 정보 */
const managerInfo = {
    companyId: 10,
    employeeId: 20260041,
    username: "홍길동",
    email: "hong@example.com",
    role: "ROLE_MANAGER",
};

/** 하위관리자 사용자 정보 */
const userInfo = { ...managerInfo, employeeId: 20260101, role: "ROLE_USER" };

/**
 * 사용자 정보 조회 응답을 설정합니다.
 * @param info 응답으로 돌려줄 사용자 정보
 */
function mockMyInfo(info: object) {
    vi.mocked(api.get).mockReturnValue(
        Promise.resolve(jsonResponse(info)) as never,
    );
}

/**
 * 아바타 버튼(드롭다운 토글)을 누릅니다.
 * @param name 버튼의 표시 문자 ("?" 또는 사용자 이름 첫 글자)
 */
function openDropdown(name: string) {
    fireEvent.click(screen.getByRole("button", { name }));
}

describe("UserProfile", () => {
    beforeEach(() => {
        resetNavigationMocks();
    });

    it("마운트 시 내 정보를 조회하고 이름 첫 글자를 아바타로 표시하는가?", async () => {
        mockMyInfo(managerInfo);

        render(<UserProfile />);

        expect(await screen.findByRole("button", { name: "홍" })).toBeTruthy();
        expect(api.get).toHaveBeenCalledWith("/api/v1/users/me");
    });

    it("정보 조회 전에는 아바타에 물음표를 표시하는가?", () => {
        vi.mocked(api.get).mockReturnValue(new Promise(() => {}) as never);

        render(<UserProfile />);

        expect(screen.getByRole("button", { name: "?" })).toBeTruthy();
    });

    it("정보 조회에 실패하면 에러를 기록하고 아바타는 물음표로 유지하는가?", async () => {
        const consoleError = vi
            .spyOn(console, "error")
            .mockImplementation(() => {});
        vi.mocked(api.get).mockReturnValue(
            Promise.reject(new Error("network")) as never,
        );

        render(<UserProfile />);

        await waitFor(() => {
            expect(consoleError).toHaveBeenCalledWith(
                "Unknown error: ",
                expect.any(Error),
            );
        });
        expect(screen.getByRole("button", { name: "?" })).toBeTruthy();
    });

    it("드롭다운을 열기 전에는 메뉴를 표시하지 않는가?", async () => {
        mockMyInfo(managerInfo);
        render(<UserProfile />);
        await screen.findByRole("button", { name: "홍" });

        expect(screen.queryByText("로그아웃")).toBeNull();
    });

    it("정보 조회 전 드롭다운에는 로딩 문구를 표시하는가?", () => {
        vi.mocked(api.get).mockReturnValue(new Promise(() => {}) as never);
        render(<UserProfile />);

        openDropdown("?");

        expect(screen.getByText("로딩 중...")).toBeTruthy();
    });

    it("관리자 이상(ROLE_MANAGER)이면 관리자 페이지 메뉴를 표시하고 이동하는가?", async () => {
        mockMyInfo(managerInfo);
        render(<UserProfile />);
        await screen.findByRole("button", { name: "홍" });

        openDropdown("홍");
        fireEvent.click(
            screen
                .getByText("🛡️ 관리자 페이지")
                .closest("button") as HTMLButtonElement,
        );

        expect(routerMock.push).toHaveBeenCalledWith("/admin");
    });

    it("하위관리자(ROLE_USER)에게는 관리자 페이지 메뉴를 표시하지 않는가?", async () => {
        mockMyInfo(userInfo);
        render(<UserProfile />);
        await screen.findByRole("button", { name: "홍" });

        openDropdown("홍");

        expect(screen.queryByText("🛡️ 관리자 페이지")).toBeNull();
    });

    it("내 정보 조회를 누르면 프로필 모달에 사용자 정보를 표시하고 닫을 수 있는가?", async () => {
        mockMyInfo(managerInfo);
        render(<UserProfile />);
        await screen.findByRole("button", { name: "홍" });

        openDropdown("홍");
        fireEvent.click(screen.getByText("👤 내 정보 조회"));

        expect(screen.getByText("내 프로필")).toBeTruthy();
        expect(screen.getByText("회사코드: 10 | 사번: 20260041")).toBeTruthy();
        expect(screen.getByText("ROLE_MANAGER")).toBeTruthy();
        expect(screen.getByText("hong@example.com")).toBeTruthy();

        fireEvent.click(screen.getByRole("button", { name: "닫기" }));

        expect(screen.queryByText("내 프로필")).toBeNull();
    });

    it("로그아웃에 성공하면 알림을 띄우고 로그인 페이지로 이동하는가?", async () => {
        mockMyInfo(managerInfo);
        vi.mocked(logout).mockResolvedValue(undefined);
        render(<UserProfile />);
        await screen.findByRole("button", { name: "홍" });

        openDropdown("홍");
        fireEvent.click(screen.getByText("🚪 로그아웃"));

        await waitFor(() => {
            expect(routerMock.push).toHaveBeenCalledWith("/login");
        });
        expect(logout).toHaveBeenCalledTimes(1);
        expect(alert).toHaveBeenCalledWith("로그아웃 되었습니다.");
    });

    it("백엔드 로그아웃이 실패해도 로그인 페이지로 이동하는가?", async () => {
        const consoleError = vi
            .spyOn(console, "error")
            .mockImplementation(() => {});
        mockMyInfo(managerInfo);
        vi.mocked(logout).mockRejectedValue(new Error("server down"));
        render(<UserProfile />);
        await screen.findByRole("button", { name: "홍" });

        openDropdown("홍");
        fireEvent.click(screen.getByText("🚪 로그아웃"));

        await waitFor(() => {
            expect(routerMock.push).toHaveBeenCalledWith("/login");
        });
        expect(consoleError).toHaveBeenCalledWith(
            "백엔드 로그아웃 처리 실패:",
            expect.any(Error),
        );
        expect(alert).toHaveBeenCalledWith("로그아웃 되었습니다.");
    });
});
