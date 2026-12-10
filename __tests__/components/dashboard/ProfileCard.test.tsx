import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import ProfileCard from "@/components/dashboard/ProfileCard";
import type { UserInfo } from "@/types/dashboard";

const MANAGER: UserInfo = {
    companyId: 10,
    employeeId: 20260041,
    username: "김관리",
    email: "manager@test.com",
    role: "ROLE_MANAGER",
};

describe("ProfileCard", () => {
    it("사용자 정보가 없으면 기본 문구와 기본 아바타를 보여주는가?", () => {
        render(<ProfileCard userInfo={undefined} onOpenSettings={vi.fn()} />);

        expect(screen.getByText("사원님 환영합니다.")).toBeDefined();
        expect(screen.getByText("사번: -")).toBeDefined();
        expect(screen.getByText("사용자")).toBeDefined();
        expect(
            screen.getByTitle("계정 정보 · 앱 설정 · 기타").textContent,
        ).toBe("사");
    });

    it("사용자 이름, 권한 라벨, 사번을 보여주는가?", () => {
        render(<ProfileCard userInfo={MANAGER} onOpenSettings={vi.fn()} />);

        expect(screen.getByText("김관리님 환영합니다.")).toBeDefined();
        expect(screen.getByText("관리자")).toBeDefined();
        expect(screen.getByText("사번: 20260041")).toBeDefined();
    });

    it("아바타에는 사용자 이름의 첫 글자를 보여주는가?", () => {
        render(<ProfileCard userInfo={MANAGER} onOpenSettings={vi.fn()} />);

        expect(
            screen.getByTitle("계정 정보 · 앱 설정 · 기타").textContent,
        ).toBe("김");
    });

    it("최고관리자는 최고 관리자 라벨로 표시하는가?", () => {
        render(
            <ProfileCard
                userInfo={{ ...MANAGER, role: "ROLE_MASTER" }}
                onOpenSettings={vi.fn()}
            />,
        );

        expect(screen.getByText("최고 관리자")).toBeDefined();
    });

    it("카드 영역을 클릭하면 onOpenSettings 를 호출하는가?", () => {
        const onOpenSettings = vi.fn();
        render(
            <ProfileCard userInfo={MANAGER} onOpenSettings={onOpenSettings} />,
        );

        fireEvent.click(screen.getByTitle("계정 정보 및 환경 설정 열기"));

        expect(onOpenSettings).toHaveBeenCalledTimes(1);
    });

    it("아바타 버튼을 클릭하면 onOpenSettings 를 한 번만 호출하는가?", () => {
        const onOpenSettings = vi.fn();
        render(
            <ProfileCard userInfo={MANAGER} onOpenSettings={onOpenSettings} />,
        );

        fireEvent.click(screen.getByTitle("계정 정보 · 앱 설정 · 기타"));

        expect(onOpenSettings).toHaveBeenCalledTimes(1);
    });
});
