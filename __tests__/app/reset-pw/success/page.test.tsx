import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import ResetPasswordRequestSuccess from "@/app/reset-pw/success/page";

vi.mock("next/link", async () => {
    const React = await import("react");
    return {
        default: (props: {
            href: string;
            className?: string;
            children: React.ReactNode;
        }) =>
            React.createElement(
                "a",
                { href: props.href, className: props.className },
                props.children,
            ),
    };
});

/**
 * 성공 페이지를 searchParams 와 함께 호출하고 렌더링합니다.
 * @param searchParams 쿼리 파라미터 객체
 */
async function renderPage(
    searchParams: Record<string, string | string[] | undefined>,
) {
    const element = await ResetPasswordRequestSuccess({
        searchParams: Promise.resolve(searchParams),
    });
    render(element);
}

describe("app/reset-pw/success/page.tsx", () => {
    it("type 이 없으면 재설정 안내 메일 발송 문구를 표시하는가?", async () => {
        await renderPage({});

        expect(
            screen.getByText("재설정 안내 메일이 발송되었습니다."),
        ).toBeTruthy();
        expect(screen.queryByRole("link")).toBeNull();
    });

    it("type 이 reset-success 가 아니면 메일 발송 문구를 표시하는가?", async () => {
        await renderPage({ type: "other" });

        expect(
            screen.getByText("재설정 안내 메일이 발송되었습니다."),
        ).toBeTruthy();
    });

    it("type 이 배열이면 메일 발송 문구를 표시하는가?", async () => {
        await renderPage({ type: ["reset-success", "reset-success"] });

        expect(
            screen.getByText("재설정 안내 메일이 발송되었습니다."),
        ).toBeTruthy();
    });

    it("type 이 reset-success 이면 재설정 완료 문구와 로그인 링크를 표시하는가?", async () => {
        await renderPage({ type: "reset-success" });

        expect(
            screen.getByText("비밀번호 재설정이 완료되었습니다!"),
        ).toBeTruthy();
        expect(
            screen.getByText("이제 변경한 비밀번호로 로그인할 수 있습니다."),
        ).toBeTruthy();
        const link = screen.getByRole("link", { name: "로그인 페이지로 이동" });
        expect(link.getAttribute("href")).toBe("/login");
    });
});
