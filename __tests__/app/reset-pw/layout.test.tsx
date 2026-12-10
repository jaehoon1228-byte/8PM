import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import PasswordResetLayout from "@/app/reset-pw/layout";

describe("app/reset-pw/layout.tsx", () => {
    it("children 을 중앙 정렬된 main 안에 렌더링하는가?", () => {
        const { container } = render(
            <PasswordResetLayout>
                <div>재설정 폼</div>
            </PasswordResetLayout>,
        );

        expect(screen.getByText("재설정 폼")).toBeTruthy();
        const main = container.querySelector("main");
        expect(main).toBeTruthy();
        expect(main?.className).toContain("items-center");
        expect(main?.className).toContain("min-h-screen");
    });
});
