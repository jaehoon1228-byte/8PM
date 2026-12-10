import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import NotFound from "@/app/not-found";

describe("app/not-found.tsx", () => {
    it("404 안내 문구를 표시하는가?", () => {
        render(<NotFound />);

        expect(screen.getByText("페이지를 찾을 수 없습니다")).toBeTruthy();
        expect(
            screen.getByText("요청하신 페이지를 찾을 수 없습니다."),
        ).toBeTruthy();
    });

    it("돌아가기 링크는 루트 경로를 가리키는가?", () => {
        render(<NotFound />);

        const link = screen.getByRole("link", { name: "돌아가기" });
        expect(link.getAttribute("href")).toBe("/");
    });
});
