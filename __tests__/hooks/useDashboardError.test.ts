import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { createHttpError } from "@/__tests__/helpers/http";
import {
    resetNavigationMocks,
    routerMock,
} from "@/__tests__/helpers/nextNavigation";
import { useDashboardError } from "@/hooks/useDashboardError";

vi.mock(
    "next/navigation",
    async () =>
        (await import("@/__tests__/helpers/nextNavigation")).nextNavigationMock,
);

vi.mock("@/utils/createHttpOnlyCookie", () => ({
    clearRefreshToken: vi.fn(async () => {}),
    setRefreshToken: vi.fn(async () => {}),
}));

describe("useDashboardError", () => {
    beforeEach(() => {
        resetNavigationMocks();
        vi.spyOn(console, "error").mockImplementation(() => {});
    });

    it("세션이 만료되면 로그인 페이지로 이동하고 true 를 반환하는가?", async () => {
        const { result } = renderHook(() => useDashboardError());

        const handled = await result.current.handleApiError(
            createHttpError(401),
            "기본 메시지",
            true,
        );

        expect(handled).toBe(true);
        expect(routerMock.push).toHaveBeenCalledWith("/login");
        expect(alert).not.toHaveBeenCalled();
    });

    it("세션 만료 리다이렉트는 한 번만 실행되는가?", async () => {
        const { result } = renderHook(() => useDashboardError());

        await result.current.handleApiError(createHttpError(401), "기본");
        await result.current.handleApiError(createHttpError(401), "기본");

        expect(routerMock.push).toHaveBeenCalledTimes(1);
    });

    it("일반 에러는 서버 메시지를 알림으로 띄우고 false 를 반환하는가?", async () => {
        const { result } = renderHook(() => useDashboardError());

        const handled = await result.current.handleApiError(
            createHttpError(403, { message: "권한이 없습니다." }),
            "기본 메시지",
            true,
        );

        expect(handled).toBe(false);
        expect(alert).toHaveBeenCalledWith("권한이 없습니다.");
        expect(routerMock.push).not.toHaveBeenCalled();
    });

    it("notify 가 false 이면 알림을 띄우지 않는가?", async () => {
        const { result } = renderHook(() => useDashboardError());

        await result.current.handleApiError(
            createHttpError(500),
            "기본 메시지",
        );

        expect(alert).not.toHaveBeenCalled();
    });

    it("서버 메시지가 없으면 기본 메시지를 알림으로 띄우는가?", async () => {
        const { result } = renderHook(() => useDashboardError());

        await result.current.handleApiError(
            createHttpError(500),
            "기본 메시지",
            true,
        );

        expect(alert).toHaveBeenCalledWith("기본 메시지");
    });

    it("HTTP 에러가 아닌 Error 는 그 메시지를 알림으로 띄우는가?", async () => {
        const { result } = renderHook(() => useDashboardError());

        await result.current.handleApiError(
            new Error("연결 실패"),
            "기본",
            true,
        );

        expect(alert).toHaveBeenCalledWith("연결 실패");
        expect(console.error).toHaveBeenCalled();
    });
});
