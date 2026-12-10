import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import NewChatPage from "@/app/chat/page";
import ChatRoomClient from "@/components/dashboard/ChatRoomClient";

vi.mock("@/components/dashboard/ChatRoomClient", async () => {
    const React = await import("react");
    return {
        default: () => React.createElement("div", null, "새 채팅 화면"),
    };
});

describe("app/chat/page.tsx", () => {
    it("새 채팅 대기 화면으로 ChatRoomClient 를 chatId 없이 렌더링하는가?", () => {
        const element = NewChatPage();

        expect(element.type).toBe(ChatRoomClient);
        expect(element.props).toEqual({});
    });

    it("새 채팅 화면 문구를 표시하는가?", () => {
        render(NewChatPage());

        expect(screen.getByText("새 채팅 화면")).toBeTruthy();
    });
});
