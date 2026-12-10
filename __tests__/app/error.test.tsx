import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import RootError from "@/app/error";

describe("app/error.tsx", () => {
    beforeEach(() => {
        vi.spyOn(console, "error").mockImplementation(() => {});
    });

    it("오류 안내 문구를 표시하는가?", () => {
        render(<RootError error={new Error("boom")} retry={vi.fn()} />);

        expect(screen.getByText("문제가 발생했습니다")).toBeTruthy();
        expect(
            screen.getByText(/일시적인 오류로 화면을 표시하지 못했습니다/),
        ).toBeTruthy();
    });

    it("마운트 시 발생한 오류를 콘솔에 기록하는가?", () => {
        const error = new Error("render failed");

        render(<RootError error={error} retry={vi.fn()} />);

        expect(console.error).toHaveBeenCalledWith(error);
    });

    it("다시 시도 버튼을 누르면 retry 를 한 번 호출하는가?", () => {
        const retry = vi.fn();
        render(<RootError error={new Error("boom")} retry={retry} />);

        fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));

        expect(retry).toHaveBeenCalledTimes(1);
    });

    it("digest 가 있는 오류도 동일하게 처리하는가?", () => {
        const error = Object.assign(new Error("boom"), { digest: "123456" });

        render(<RootError error={error} retry={vi.fn()} />);

        expect(console.error).toHaveBeenCalledWith(error);
        expect(screen.getByRole("button", { name: "다시 시도" })).toBeTruthy();
    });
});
