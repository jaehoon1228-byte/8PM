import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import BadRequest from "@/components/BadRequest";

describe("BadRequest", () => {
    it("메시지를 지정하지 않으면 기본 안내 문구를 표시한다", () => {
        render(<BadRequest />);

        expect(
            screen.getByText("입력한 정보가 일치하지 않습니다."),
        ).toBeTruthy();
    });

    it("메시지를 지정하면 해당 문구를 표시한다", () => {
        render(<BadRequest message="비밀번호가 올바르지 않습니다." />);

        expect(screen.getByText("비밀번호가 올바르지 않습니다.")).toBeTruthy();
        expect(
            screen.queryByText("입력한 정보가 일치하지 않습니다."),
        ).toBeNull();
    });

    it("빈 문자열 메시지도 그대로 표시한다 (nullish 병합 기준)", () => {
        const { container } = render(<BadRequest message="" />);

        expect(container.querySelector("span")?.textContent).toBe("");
    });
});
