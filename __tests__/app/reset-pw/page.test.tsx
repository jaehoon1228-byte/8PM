import { beforeEach, describe, expect, it, vi } from "vitest";
import ResetPassword from "@/app/reset-pw/page";
import PasswordResetForm from "@/components/PasswordResetForm";
import PasswordResetRequestForm from "@/components/PasswordResetRequestForm";
import { NotFoundError } from "@/__tests__/helpers/nextNavigation";
import {
    createHttpError,
    emptyResponse,
    stubFetch,
} from "@/__tests__/helpers/http";

vi.mock(
    "next/navigation",
    async () =>
        (await import("@/__tests__/helpers/nextNavigation")).nextNavigationMock,
);

vi.mock("@/utils/api", () => ({ baseUrl: "http://api.test" }));

vi.mock("next/form", async () => {
    const React = await import("react");
    return {
        default: (props: Record<string, unknown>) =>
            React.createElement("form", props),
    };
});

/**
 * 재설정 페이지를 searchParams 로 호출합니다.
 * @param searchParams 쿼리 파라미터 객체
 * @returns 페이지가 반환한 엘리먼트 (Promise)
 */
function renderPage(
    searchParams: Record<string, string | string[] | undefined>,
) {
    return ResetPassword({ searchParams: Promise.resolve(searchParams) });
}

describe("app/reset-pw/page.tsx", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("토큰이 없으면 재설정 메일 요청 폼을 반환하고 토큰 검증을 하지 않는가?", async () => {
        const fetchMock = stubFetch();

        const element = await renderPage({});

        expect(element.type).toBe(PasswordResetRequestForm);
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("토큰이 배열이면 재설정 메일 요청 폼을 반환하는가?", async () => {
        const element = await renderPage({ token: ["a", "b"] });

        expect(element.type).toBe(PasswordResetRequestForm);
    });

    it("유효한 토큰이면 토큰을 props 로 넘긴 재설정 폼을 반환하는가?", async () => {
        const fetchMock = stubFetch();
        fetchMock.mockResolvedValue(emptyResponse(200));

        const element = await renderPage({ token: "valid-token" });

        expect(element.type).toBe(PasswordResetForm);
        expect(element.props).toEqual({ token: "valid-token" });
    });

    it("토큰을 URL 인코딩하여 검증 API 를 호출하는가?", async () => {
        const fetchMock = stubFetch();
        fetchMock.mockResolvedValue(emptyResponse(200));

        await renderPage({ token: "a/b?c" });

        const [request] = fetchMock.mock.calls[0];
        const url = request instanceof Request ? request.url : String(request);
        expect(url).toBe("http://api.test/api/v1/password/token/a%2Fb%3Fc");
    });

    it("백엔드가 404 를 반환하면 notFound 로 처리하는가?", async () => {
        const fetchMock = stubFetch();
        fetchMock.mockRejectedValue(createHttpError(404));

        await expect(renderPage({ token: "expired" })).rejects.toBeInstanceOf(
            NotFoundError,
        );
    });

    it("404 가 아닌 오류는 그대로 다시 던지는가?", async () => {
        const fetchMock = stubFetch();
        fetchMock.mockRejectedValue(createHttpError(500));

        await expect(
            renderPage({ token: "broken" }),
        ).rejects.not.toBeInstanceOf(NotFoundError);
    });
});
