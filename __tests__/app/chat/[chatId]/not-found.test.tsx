import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import ChatRoomNotFound from "@/app/chat/[chatId]/not-found";

describe("app/chat/[chatId]/not-found.tsx", () => {
    it("채팅방을 찾을 수 없다는 안내를 표시하는가?", () => {
        render(<ChatRoomNotFound />);

        expect(screen.getByText("채팅방을 찾을 수 없습니다")).toBeTruthy();
        expect(
            screen.getByText(
                /요청하신 대화방이 삭제되었거나 접근 권한이 없습니다/,
            ),
        ).toBeTruthy();
    });

    it("새 채팅으로 돌아가기 링크는 /chat 을 가리키는가?", () => {
        render(<ChatRoomNotFound />);

        const link = screen.getByRole("link", { name: "새 채팅으로 돌아가기" });
        expect(link.getAttribute("href")).toBe("/chat");
    });
});
