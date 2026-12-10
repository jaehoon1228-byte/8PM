import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import ReplyToastBanner, {
    type ReplyBanner,
} from "@/components/dashboard/ReplyToastBanner";

const BANNER: ReplyBanner = {
    sessionId: "chat-1",
    title: "생산 계획 문의",
    preview: "A라인 가동률은 92%입니다.",
};

describe("ReplyToastBanner", () => {
    it("배너가 null 이면 아무것도 렌더링하지 않는가?", () => {
        const { container } = render(
            <ReplyToastBanner
                banner={null}
                onSelectSession={vi.fn()}
                onDismiss={vi.fn()}
            />,
        );

        expect(container.innerHTML).toBe("");
    });

    it("대화방 제목과 답변 미리보기를 보여주는가?", () => {
        render(
            <ReplyToastBanner
                banner={BANNER}
                onSelectSession={vi.fn()}
                onDismiss={vi.fn()}
            />,
        );

        expect(screen.getByText("AI 답변 도착 · 생산 계획 문의")).toBeDefined();
        expect(screen.getByText("A라인 가동률은 92%입니다.")).toBeDefined();
    });

    it("배너 본문을 클릭하면 해당 대화방 ID 로 onSelectSession 을 호출하는가?", () => {
        const onSelectSession = vi.fn();
        const onDismiss = vi.fn();
        render(
            <ReplyToastBanner
                banner={BANNER}
                onSelectSession={onSelectSession}
                onDismiss={onDismiss}
            />,
        );

        fireEvent.click(screen.getByText("A라인 가동률은 92%입니다."));

        expect(onSelectSession).toHaveBeenCalledWith("chat-1");
        expect(onDismiss).not.toHaveBeenCalled();
    });

    it("닫기 버튼을 누르면 onDismiss 만 호출하는가?", () => {
        const onSelectSession = vi.fn();
        const onDismiss = vi.fn();
        render(
            <ReplyToastBanner
                banner={BANNER}
                onSelectSession={onSelectSession}
                onDismiss={onDismiss}
            />,
        );

        fireEvent.click(screen.getByRole("button", { name: "알림 닫기" }));

        expect(onDismiss).toHaveBeenCalledTimes(1);
        expect(onSelectSession).not.toHaveBeenCalled();
    });
});
