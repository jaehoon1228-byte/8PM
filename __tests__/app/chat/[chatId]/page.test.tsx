import { beforeEach, describe, expect, it, vi } from "vitest";
import ChatRoomPage from "@/app/chat/[chatId]/page";
import ChatRoomClient from "@/components/dashboard/ChatRoomClient";
import { getChatRoomHistories } from "@/utils/serverApi";
import { NotFoundError } from "@/__tests__/helpers/nextNavigation";

vi.mock(
    "next/navigation",
    async () =>
        (await import("@/__tests__/helpers/nextNavigation")).nextNavigationMock,
);

vi.mock("@/utils/serverApi", () => ({
    getChatRoomHistories: vi.fn(),
}));

vi.mock("@/components/dashboard/ChatRoomClient", () => ({
    default: () => null,
}));

const CHAT_ID = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";

/** SSR 로 조회된 대화 내역 */
const messages = [
    {
        chatId: "m1",
        message: "질문입니다.",
        role: "user",
        recordedAt: undefined,
    },
];

/**
 * 채팅방 페이지를 params 와 함께 호출합니다.
 * @param chatId 경로의 채팅방 ID
 * @returns 페이지가 반환한 엘리먼트 (Promise)
 */
function renderPage(chatId: string) {
    return ChatRoomPage({ params: Promise.resolve({ chatId }) });
}

describe("app/chat/[chatId]/page.tsx", () => {
    beforeEach(() => {
        vi.mocked(getChatRoomHistories).mockReset();
    });

    it("경로의 chatId 로 대화 내역을 조회한다", async () => {
        vi.mocked(getChatRoomHistories).mockResolvedValue({
            status: "ok",
            messages: [],
        });

        await renderPage(CHAT_ID);

        expect(getChatRoomHistories).toHaveBeenCalledWith(CHAT_ID);
    });

    it("조회 결과가 ok 이면 chatId 와 대화 내역을 넘긴 채팅방 클라이언트를 반환한다", async () => {
        vi.mocked(getChatRoomHistories).mockResolvedValue({
            status: "ok",
            messages: messages as never,
        });

        const element = await renderPage(CHAT_ID);

        expect(element.type).toBe(ChatRoomClient);
        expect(element.props).toEqual({
            chatId: CHAT_ID,
            initialMessages: messages,
        });
    });

    it("chatId 를 key 로 사용해 채팅방 전환 시 클라이언트를 다시 마운트한다", async () => {
        vi.mocked(getChatRoomHistories).mockResolvedValue({
            status: "ok",
            messages: [],
        });

        const element = await renderPage(CHAT_ID);

        expect(element.key).toBe(CHAT_ID);
    });

    it("대화방이 존재하지 않거나 권한이 없으면 404 를 반환한다", async () => {
        vi.mocked(getChatRoomHistories).mockResolvedValue({
            status: "not-found",
        });

        await expect(renderPage(CHAT_ID)).rejects.toBeInstanceOf(NotFoundError);
    });

    it("세션이 만료된 경우에도 404 로 처리한다 (레이아웃이 로그인으로 보냄)", async () => {
        vi.mocked(getChatRoomHistories).mockResolvedValue({
            status: "expired",
        });

        await expect(renderPage(CHAT_ID)).rejects.toBeInstanceOf(NotFoundError);
    });
});
