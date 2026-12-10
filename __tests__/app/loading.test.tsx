import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import DashboardLoading from "@/app/loading";

describe("app/loading.tsx", () => {
    it("대시보드 로딩 문구를 표시하는가?", () => {
        render(<DashboardLoading />);

        expect(screen.getByText("불러오는 중...")).toBeTruthy();
    });

    it("사이드바와 패널 자리의 골격 영역을 렌더링하는가?", () => {
        const { container } = render(<DashboardLoading />);

        expect(container.querySelectorAll("aside")).toHaveLength(3);
        expect(container.querySelector("main")).toBeTruthy();
    });
});
