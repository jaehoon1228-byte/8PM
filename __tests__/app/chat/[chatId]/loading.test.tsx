import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import ChatRoomLoading from "@/app/chat/[chatId]/loading";

describe("app/chat/[chatId]/loading.tsx", () => {
    it("대화 내역 로딩 문구를 표시하는가?", () => {
        render(<ChatRoomLoading />);

        expect(screen.getByText("대화 내역을 불러오는 중...")).toBeTruthy();
    });
});
