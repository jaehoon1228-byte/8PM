import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, renderHook, screen } from "@testing-library/react";
import {
    DashboardShellProvider,
    type DashboardShellContextValue,
    useDashboardShell,
} from "@/components/dashboard/DashboardShellContext";

/**
 * 테스트용 셸 컨텍스트 값을 만듭니다.
 * @param overrides 기본값을 덮어쓸 필드
 * @returns 셸 컨텍스트 값
 */
function createShellValue(
    overrides: Partial<DashboardShellContextValue> = {},
): DashboardShellContextValue {
    return {
        companyName: "테스트 회사",
        newChatResetKey: 3,
        openFilePicker: vi.fn(),
        addSessionToSidebar: vi.fn(),
        getSessionTitle: vi.fn(() => "저장된 제목"),
        isSettingsOpenRef: { current: false },
        handleApiError: vi.fn(async () => false),
        ...overrides,
    };
}

/** 셸 컨텍스트 값을 읽어 화면에 보여주는 테스트용 하위 컴포넌트입니다. */
function ShellConsumer() {
    const shell = useDashboardShell();
    return (
        <div>
            <p>{shell.companyName}</p>
            <p>{shell.newChatResetKey}</p>
            <p>{shell.getSessionTitle("chat-1")}</p>
            <button type="button" onClick={shell.openFilePicker}>
                파일 선택
            </button>
        </div>
    );
}

describe("DashboardShellContext", () => {
    it("Provider 가 전달한 값을 하위 컴포넌트에서 읽을 수 있는가?", () => {
        const shell = createShellValue();
        render(
            <DashboardShellProvider value={shell}>
                <ShellConsumer />
            </DashboardShellProvider>,
        );

        expect(screen.getByText("테스트 회사")).toBeDefined();
        expect(screen.getByText("3")).toBeDefined();
        expect(screen.getByText("저장된 제목")).toBeDefined();
        expect(shell.getSessionTitle).toHaveBeenCalledWith("chat-1");
    });

    it("하위 컴포넌트에서 액션을 호출하면 Provider 의 원본 함수가 실행되는가?", () => {
        const shell = createShellValue();
        render(
            <DashboardShellProvider value={shell}>
                <ShellConsumer />
            </DashboardShellProvider>,
        );

        fireEvent.click(screen.getByRole("button", { name: "파일 선택" }));

        expect(shell.openFilePicker).toHaveBeenCalledTimes(1);
    });

    it("Provider 가 전달한 객체 참조를 그대로 반환하는가?", () => {
        const shell = createShellValue();
        const wrapper = ({ children }: { children: ReactNode }) => (
            <DashboardShellProvider value={shell}>
                {children}
            </DashboardShellProvider>
        );

        const { result } = renderHook(() => useDashboardShell(), { wrapper });

        expect(result.current).toBe(shell);
    });

    it("Provider 밖에서 사용하면 에러를 던지는가?", () => {
        vi.spyOn(console, "error").mockImplementation(() => {});

        expect(() => renderHook(() => useDashboardShell())).toThrow(
            "useDashboardShell은 DashboardShellProvider 내부에서만 사용할 수 있습니다.",
        );
    });
});
