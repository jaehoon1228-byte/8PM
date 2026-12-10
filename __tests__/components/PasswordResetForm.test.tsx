import type { ComponentProps } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import PasswordResetForm from "@/components/PasswordResetForm";
import {
    routerMock,
    resetNavigationMocks,
} from "@/__tests__/helpers/nextNavigation";
import { stubFetch, textResponse } from "@/__tests__/helpers/http";

vi.mock(
    "next/navigation",
    async () =>
        (await import("@/__tests__/helpers/nextNavigation")).nextNavigationMock,
);

vi.mock("next/form", async () => {
    const React = await import("react");
    return {
        default: (props: ComponentProps<"form">) =>
            React.createElement("form", props),
    };
});

vi.mock("@/utils/api", () => ({
    baseUrl: "http://api.test",
    api: {},
    clearCachedAccessToken: vi.fn(),
}));

const TOKEN = "reset-token-123";

/**
 * 폼을 렌더링하고 새 비밀번호/확인 입력을 채운 뒤 제출합니다.
 * @param password 새 비밀번호
 * @param passwordRepeat 새 비밀번호 확인
 * @returns 렌더링 결과 컨테이너
 */
function submitForm(password: string, passwordRepeat: string) {
    const { container } = render(<PasswordResetForm token={TOKEN} />);
    const passwordInput = container.querySelector('input[name="password"]');
    const repeatInput = container.querySelector('input[name="passwordRepeat"]');
    const form = container.querySelector("form");
    if (
        !(passwordInput instanceof HTMLInputElement) ||
        !(repeatInput instanceof HTMLInputElement) ||
        !form
    ) {
        throw new Error("폼 요소를 찾을 수 없습니다.");
    }
    fireEvent.change(passwordInput, { target: { value: password } });
    fireEvent.change(repeatInput, { target: { value: passwordRepeat } });
    fireEvent.submit(form);
    return container;
}

describe("PasswordResetForm", () => {
    beforeEach(() => {
        resetNavigationMocks();
    });

    it("비밀번호를 입력하지 않으면 안내를 표시하고 요청을 보내지 않는가?", async () => {
        const fetchMock = stubFetch();
        submitForm("", "");

        expect(await screen.findByText("비밀번호를 입력하세요.")).toBeTruthy();
        expect(fetchMock).not.toHaveBeenCalled();
        expect(routerMock.push).not.toHaveBeenCalled();
    });

    it("두 비밀번호가 다르면 불일치 안내를 표시하고 요청을 보내지 않는가?", async () => {
        const fetchMock = stubFetch();
        submitForm("Password1!", "Password2!");

        expect(
            await screen.findByText("두 비밀번호가 일치하지 않습니다."),
        ).toBeTruthy();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("성공하면 토큰과 새 비밀번호를 보내고 성공 페이지로 이동하는가?", async () => {
        const fetchMock = stubFetch();
        let captured:
            { method: string; path: string; body: unknown } | undefined;
        fetchMock.mockImplementation(async (input) => {
            if (input instanceof Request) {
                captured = {
                    method: input.method,
                    path: new URL(input.url).pathname,
                    body: await input.clone().json(),
                };
            }
            return textResponse("비밀번호가 변경되었습니다.");
        });
        submitForm("Password1!", "Password1!");

        await waitFor(() => {
            expect(routerMock.push).toHaveBeenCalledWith(
                "/reset-pw/success?type=reset-success",
            );
        });
        expect(captured?.method).toBe("POST");
        expect(captured?.path).toBe("/api/v1/password/update");
        expect(captured?.body).toEqual({
            token: TOKEN,
            newPassword: "Password1!",
        });
    });

    it("서버가 400 을 반환하면 서버 메시지를 그대로 표시하는가?", async () => {
        const fetchMock = stubFetch();
        fetchMock.mockResolvedValue(
            textResponse("비밀번호 형식이 올바르지 않습니다.", { status: 400 }),
        );
        submitForm("Password1!", "Password1!");

        expect(
            await screen.findByText("비밀번호 형식이 올바르지 않습니다."),
        ).toBeTruthy();
        expect(
            screen.queryByText("비밀번호 재설정에 실패했습니다."),
        ).toBeNull();
        expect(routerMock.push).not.toHaveBeenCalled();
    });

    it("서버 메시지가 비어 있으면 기본 문구를 표시하는가?", async () => {
        const fetchMock = stubFetch();
        fetchMock.mockResolvedValue(textResponse("", { status: 400 }));
        submitForm("Password1!", "Password1!");

        expect(
            await screen.findByText("비밀번호 재설정에 실패했습니다."),
        ).toBeTruthy();
    });

    it("이전 검증 오류가 남아 있어도 새 서버 오류 메시지로 교체되는가?", async () => {
        const fetchMock = stubFetch();
        fetchMock.mockResolvedValue(
            textResponse("토큰이 만료되었습니다.", { status: 400 }),
        );
        const container = submitForm("Password1!", "Password2!");
        expect(
            await screen.findByText("두 비밀번호가 일치하지 않습니다."),
        ).toBeTruthy();

        // React 는 action 완료 후 uncontrolled 폼을 reset 하므로 입력값을 다시 채운다
        const passwordInput = container.querySelector('input[name="password"]');
        const repeatInput = container.querySelector(
            'input[name="passwordRepeat"]',
        );
        const form = container.querySelector("form");
        if (
            !(passwordInput instanceof HTMLInputElement) ||
            !(repeatInput instanceof HTMLInputElement) ||
            !form
        ) {
            throw new Error("폼 요소를 찾을 수 없습니다.");
        }
        fireEvent.change(passwordInput, { target: { value: "Password1!" } });
        fireEvent.change(repeatInput, { target: { value: "Password1!" } });
        fireEvent.submit(form);

        expect(await screen.findByText("토큰이 만료되었습니다.")).toBeTruthy();
        expect(
            screen.queryByText("두 비밀번호가 일치하지 않습니다."),
        ).toBeNull();
    });
});
