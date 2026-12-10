import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import LoginPage from "@/app/login/page";
import LoginForm from "@/components/LoginForm";

vi.mock("@/components/LoginForm", async () => {
    const React = await import("react");
    return {
        default: () =>
            React.createElement(
                "form",
                { "data-testid": "login-form" },
                "로그인 폼",
            ),
    };
});

describe("app/login/page.tsx", () => {
    it("로그인 폼을 중앙 정렬된 main 안에 렌더링하는가?", async () => {
        const element = await LoginPage();

        expect(element.type).toBe("main");
        expect(element.props.className).toContain("items-center");

        render(element);

        expect(screen.getByTestId("login-form")).toBeTruthy();
    });

    it("main 의 자식으로 LoginForm 컴포넌트를 사용하는가?", async () => {
        const element = await LoginPage();
        const child = element.props.children as { type: unknown };

        expect(child.type).toBe(LoginForm);
    });
});
