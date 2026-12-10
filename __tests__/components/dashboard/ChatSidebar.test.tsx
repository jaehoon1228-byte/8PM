import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import ChatSidebar from "@/components/dashboard/ChatSidebar";
import type { ChatSession } from "@/types/dashboard";
import {
    resetNavigationMocks,
    setMockPathname,
} from "@/__tests__/helpers/nextNavigation";

vi.mock(
    "next/navigation",
    async () =>
        (await import("@/__tests__/helpers/nextNavigation")).nextNavigationMock,
);

const SESSIONS: ChatSession[] = [
    { id: "s1", title: "설비 점검 현황", messages: [], isLoaded: false },
    { id: "s2", title: "품질 불량 분석", messages: [], isLoaded: false },
];

/**
 * 사이드바 테스트용 콜백 묶음을 만듭니다.
 * @returns 콜백 mock 객체
 */
function createCallbacks() {
    return {
        onNewChat: vi.fn(),
        onSelectChat: vi.fn(),
        onDeleteChat: vi.fn(),
    };
}

describe("ChatSidebar", () => {
    beforeEach(() => {
        resetNavigationMocks();
    });

    it("채팅 세션 목록과 개수를 보여주는가?", () => {
        render(<ChatSidebar chatSessions={SESSIONS} {...createCallbacks()} />);

        expect(screen.getByText("설비 점검 현황")).toBeDefined();
        expect(screen.getByText("품질 불량 분석")).toBeDefined();
        expect(screen.getByText("2")).toBeDefined();
    });

    it("세션이 없으면 빈 상태 문구와 0을 보여주는가?", () => {
        render(<ChatSidebar chatSessions={[]} {...createCallbacks()} />);

        expect(screen.getByText("이전 대화가 없습니다.")).toBeDefined();
        expect(screen.getByText("0")).toBeDefined();
    });

    it("새 채팅 시작 버튼을 누르면 onNewChat 을 호출하는가?", () => {
        const callbacks = createCallbacks();
        render(<ChatSidebar chatSessions={SESSIONS} {...callbacks} />);

        fireEvent.click(screen.getByRole("button", { name: "새 채팅 시작" }));

        expect(callbacks.onNewChat).toHaveBeenCalledTimes(1);
    });

    it("현재 경로의 채팅방만 활성 스타일을 적용하는가?", () => {
        setMockPathname("/chat/s2");
        render(<ChatSidebar chatSessions={SESSIONS} {...createCallbacks()} />);

        const activeRow = screen.getByTitle("품질 불량 분석");
        const inactiveRow = screen.getByTitle("설비 점검 현황");

        expect(activeRow.className).toContain("border-indigo-200/70");
        expect(inactiveRow.className).not.toContain("border-indigo-200/70");
    });

    it("루트 경로에서는 활성 채팅방이 없는가?", () => {
        setMockPathname("/");
        render(<ChatSidebar chatSessions={SESSIONS} {...createCallbacks()} />);

        expect(screen.getByTitle("설비 점검 현황").className).not.toContain(
            "border-indigo-200/70",
        );
        expect(screen.getByTitle("품질 불량 분석").className).not.toContain(
            "border-indigo-200/70",
        );
    });

    it("채팅방 항목을 클릭하면 해당 ID 로 onSelectChat 을 호출하는가?", () => {
        const callbacks = createCallbacks();
        render(<ChatSidebar chatSessions={SESSIONS} {...callbacks} />);

        fireEvent.click(screen.getByTitle("설비 점검 현황"));

        expect(callbacks.onSelectChat).toHaveBeenCalledWith("s1");
    });

    it("삭제 버튼을 누르면 onDeleteChat 만 호출하고 선택은 실행하지 않는가?", () => {
        const callbacks = createCallbacks();
        render(<ChatSidebar chatSessions={SESSIONS} {...callbacks} />);

        fireEvent.click(screen.getAllByTitle("채팅방 삭제")[1]);

        expect(callbacks.onDeleteChat).toHaveBeenCalledWith("s2");
        expect(callbacks.onDeleteChat).toHaveBeenCalledTimes(1);
        expect(callbacks.onSelectChat).not.toHaveBeenCalled();
    });
});
