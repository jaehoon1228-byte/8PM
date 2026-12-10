import type { ComponentProps } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import LoginForm from "@/components/LoginForm";
import {
    routerMock,
    resetNavigationMocks,
} from "@/__tests__/helpers/nextNavigation";
import {
    jsonResponse,
    stubFetch,
    textResponse,
} from "@/__tests__/helpers/http";
import { setCachedAccessToken } from "@/utils/api";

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

vi.mock("next/link", async () => {
    const React = await import("react");
    return {
        default: ({
            href,
            children,
            ...rest
        }: ComponentProps<"a"> & { href: string }) =>
            React.createElement("a", { href, ...rest }, children),
    };
});

vi.mock("@/utils/api", () => ({
    baseUrl: "http://api.test",
    clearCachedAccessToken: vi.fn(),
    setCachedAccessToken: vi.fn(),
}));

vi.mock("@/utils/createHttpOnlyCookie", () => ({
    setRefreshToken: vi.fn(),
}));

vi.mock("@/utils/preferences", () => ({
    recordLoginTimestamp: vi.fn(),
}));

/**
 * 로그인 폼을 렌더링하고 입력값을 채운 뒤 제출합니다.
 * @returns 렌더링 결과 컨테이너
 */
function fillAndSubmit() {
    const { container } = render(<LoginForm />);
    const inputs = container.querySelectorAll("input");
    const form = container.querySelector("form");
    if (inputs.length < 3 || !form)
        throw new Error("폼 요소를 찾을 수 없습니다.");

    fireEvent.change(inputs[0], { target: { value: "10" } });
    fireEvent.change(inputs[1], { target: { value: "20260101" } });
    fireEvent.change(inputs[2], { target: { value: "Password1!" } });
    fireEvent.submit(form);
    return container;
}

describe("LoginForm", () => {
    beforeEach(() => {
        resetNavigationMocks();
    });

    it("로그인에 성공하면 Authorization 헤더를 저장하고 메인으로 이동하는가?", async () => {
        const fetchMock = stubFetch();
        fetchMock.mockResolvedValue(
            jsonResponse(
                { message: "ok" },
                { status: 200, headers: { Authorization: "Bearer abc" } },
            ),
        );
        fillAndSubmit();

        await waitFor(() => {
            expect(routerMock.push).toHaveBeenCalledWith("/");
        });
        expect(setCachedAccessToken).toHaveBeenCalledWith("Bearer abc");
    });

    it("401 이면 기본 로그인 실패 안내를 표시하는가?", async () => {
        const fetchMock = stubFetch();
        fetchMock.mockResolvedValue(
            textResponse("unauthorized", { status: 401 }),
        );
        const container = fillAndSubmit();

        await waitFor(() => {
            expect(fetchMock).toHaveBeenCalledTimes(1);
        });
        await waitFor(() => {
            expect(container.textContent).toContain(
                "입력한 정보가 일치하지 않습니다.",
            );
        });
        expect(routerMock.push).not.toHaveBeenCalled();
    });

    it("401 이 아닌 실패(500)면 일반 로그인 오류 안내를 표시하는가?", async () => {
        const fetchMock = stubFetch();
        fetchMock.mockResolvedValue(
            textResponse("server error", { status: 500 }),
        );
        fillAndSubmit();

        expect(
            await screen.findByText(
                "로그인에 실패했습니다. 잠시 후 다시 시도해 주세요.",
            ),
        ).toBeTruthy();
        expect(
            screen.queryByText("입력한 정보가 일치하지 않습니다."),
        ).toBeNull();
        expect(routerMock.push).not.toHaveBeenCalled();
    });

    it("400 실패도 일반 로그인 오류 안내를 표시하는가?", async () => {
        const fetchMock = stubFetch();
        fetchMock.mockResolvedValue(textResponse("bad", { status: 400 }));
        fillAndSubmit();

        expect(
            await screen.findByText(
                "로그인에 실패했습니다. 잠시 후 다시 시도해 주세요.",
            ),
        ).toBeTruthy();
    });

    it("네트워크 오류가 나도 예외가 밖으로 새지 않고 일반 로그인 오류 안내를 표시하는가?", async () => {
        const fetchMock = stubFetch();
        fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
        fillAndSubmit();

        expect(
            await screen.findByText(
                "로그인에 실패했습니다. 잠시 후 다시 시도해 주세요.",
            ),
        ).toBeTruthy();
        expect(routerMock.push).not.toHaveBeenCalled();
    });
});
