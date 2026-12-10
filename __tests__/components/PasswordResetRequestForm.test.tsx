import type { ComponentProps } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, waitFor } from "@testing-library/react";
import PasswordResetRequestForm from "@/components/PasswordResetRequestForm";
import {
    routerMock,
    resetNavigationMocks,
} from "@/__tests__/helpers/nextNavigation";
import {
    emptyResponse,
    stubFetch,
    textResponse,
} from "@/__tests__/helpers/http";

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

vi.mock("@/utils/api", () => ({ baseUrl: "http://api.test" }));

/**
 * 폼을 렌더링하고 입력값을 채운 뒤 제출합니다.
 * @param values 회사일련번호, 사원번호, 사내 이메일 (빈 문자열이면 입력하지 않음)
 * @returns 렌더링 결과 컨테이너
 */
function fillAndSubmit(values: {
    companyCode: string;
    employeeId: string;
    email: string;
}) {
    const { container } = render(<PasswordResetRequestForm />);
    const inputs = container.querySelectorAll("input");
    const form = container.querySelector("form");
    if (inputs.length !== 3 || !form)
        throw new Error("폼 요소를 찾을 수 없습니다.");

    fireEvent.change(inputs[0], { target: { value: values.companyCode } });
    fireEvent.change(inputs[1], { target: { value: values.employeeId } });
    fireEvent.change(inputs[2], { target: { value: values.email } });
    fireEvent.submit(form);
    return container;
}

const VALID_VALUES = {
    companyCode: "10",
    employeeId: "20260101",
    email: "user@example.com",
};

describe("PasswordResetRequestForm", () => {
    beforeEach(() => {
        resetNavigationMocks();
    });

    it("회사일련번호가 비어 있으면 안내하고 요청을 보내지 않으며 제출 버튼을 활성 상태로 두는가?", async () => {
        const fetchMock = stubFetch();
        const container = fillAndSubmit({ ...VALID_VALUES, companyCode: "" });

        await waitFor(() => {
            expect(alert).toHaveBeenCalledWith("회사일련번호를 입력하세요.");
        });
        expect(fetchMock).not.toHaveBeenCalled();
        const button = container.querySelector('button[type="submit"]');
        expect(button instanceof HTMLButtonElement && button.disabled).toBe(
            false,
        );
    });

    it("사원번호가 비어 있으면 안내하고 요청을 보내지 않는가?", async () => {
        const fetchMock = stubFetch();
        fillAndSubmit({ ...VALID_VALUES, employeeId: "" });

        await waitFor(() => {
            expect(alert).toHaveBeenCalledWith("사원번호를 입력하세요.");
        });
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("이메일이 비어 있으면 안내하고 요청을 보내지 않는가?", async () => {
        const fetchMock = stubFetch();
        fillAndSubmit({ ...VALID_VALUES, email: "" });

        await waitFor(() => {
            expect(alert).toHaveBeenCalledWith("사내 이메일을 입력하세요.");
        });
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("성공하면 회사일련번호, 사원번호, 이메일을 숫자/문자열로 보내고 성공 페이지로만 이동하는가?", async () => {
        const fetchMock = stubFetch();
        let captured: { path: string; body: unknown } | undefined;
        fetchMock.mockImplementation(async (input) => {
            if (input instanceof Request) {
                captured = {
                    path: new URL(input.url).pathname,
                    body: await input.clone().json(),
                };
            }
            return emptyResponse(200);
        });
        fillAndSubmit(VALID_VALUES);

        await waitFor(() => {
            expect(routerMock.push).toHaveBeenCalledWith("/reset-pw/success");
        });
        expect(routerMock.push).toHaveBeenCalledTimes(1);
        expect(alert).not.toHaveBeenCalled();
        expect(captured?.path).toBe("/api/v1/password/request");
        expect(captured?.body).toEqual({
            companyId: 10,
            employeeId: 20260101,
            email: "user@example.com",
        });
    });

    it("서버가 400 을 반환하면 잘못된 정보 안내를 띄우고 제출 버튼을 다시 활성화하는가?", async () => {
        const fetchMock = stubFetch();
        fetchMock.mockResolvedValue(
            textResponse("정보 불일치", { status: 400 }),
        );
        const container = fillAndSubmit(VALID_VALUES);

        await waitFor(() => {
            expect(alert).toHaveBeenCalledWith("정보가 잘못되었습니다.");
        });
        expect(routerMock.push).not.toHaveBeenCalled();
        await waitFor(() => {
            const button = container.querySelector('button[type="submit"]');
            expect(button instanceof HTMLButtonElement && button.disabled).toBe(
                false,
            );
        });
    });
});
