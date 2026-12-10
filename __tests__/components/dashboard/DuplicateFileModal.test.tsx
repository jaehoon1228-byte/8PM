import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import DuplicateFileModal from "@/components/dashboard/DuplicateFileModal";

describe("DuplicateFileModal", () => {
    it("중복 파일 목록이 null 이면 아무것도 렌더링하지 않는가?", () => {
        const { container } = render(
            <DuplicateFileModal duplicateNames={null} onClose={vi.fn()} />,
        );

        expect(container.innerHTML).toBe("");
    });

    it("중복 파일 목록이 비어 있으면 아무것도 렌더링하지 않는가?", () => {
        const { container } = render(
            <DuplicateFileModal duplicateNames={[]} onClose={vi.fn()} />,
        );

        expect(container.innerHTML).toBe("");
    });

    it("중복 파일명을 목록으로 보여주는가?", () => {
        render(
            <DuplicateFileModal
                duplicateNames={["품질기준.pdf", "설비목록.xlsx"]}
                onClose={vi.fn()}
            />,
        );

        expect(screen.getByRole("dialog")).toBeDefined();
        expect(
            screen.getByText("이미 업로드한 파일이 존재합니다."),
        ).toBeDefined();
        expect(screen.getByText("• 품질기준.pdf")).toBeDefined();
        expect(screen.getByText("• 설비목록.xlsx")).toBeDefined();
    });

    it("확인 버튼을 누르면 onClose 를 호출하는가?", () => {
        const onClose = vi.fn();
        render(
            <DuplicateFileModal duplicateNames={["a.pdf"]} onClose={onClose} />,
        );

        fireEvent.click(screen.getByRole("button", { name: "확인" }));

        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("배경(오버레이)을 클릭하면 onClose 를 호출하는가?", () => {
        const onClose = vi.fn();
        render(
            <DuplicateFileModal duplicateNames={["a.pdf"]} onClose={onClose} />,
        );

        fireEvent.click(screen.getByRole("dialog"));

        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("카드 내부를 클릭하면 onClose 를 호출하지 않는가?", () => {
        const onClose = vi.fn();
        render(
            <DuplicateFileModal duplicateNames={["a.pdf"]} onClose={onClose} />,
        );

        fireEvent.click(screen.getByText("이미 업로드한 파일이 존재합니다."));

        expect(onClose).not.toHaveBeenCalled();
    });

    it("Escape 키를 누르면 onClose 를 호출하는가?", () => {
        const onClose = vi.fn();
        render(
            <DuplicateFileModal duplicateNames={["a.pdf"]} onClose={onClose} />,
        );

        fireEvent.keyDown(window, { key: "Escape" });

        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("Escape 이외의 키는 onClose 를 호출하지 않는가?", () => {
        const onClose = vi.fn();
        render(
            <DuplicateFileModal duplicateNames={["a.pdf"]} onClose={onClose} />,
        );

        fireEvent.keyDown(window, { key: "Enter" });

        expect(onClose).not.toHaveBeenCalled();
    });

    it("닫힌 뒤에는 Escape 키 리스너가 제거되는가?", () => {
        const onClose = vi.fn();
        const { rerender } = render(
            <DuplicateFileModal duplicateNames={["a.pdf"]} onClose={onClose} />,
        );

        rerender(
            <DuplicateFileModal duplicateNames={null} onClose={onClose} />,
        );
        fireEvent.keyDown(window, { key: "Escape" });

        expect(onClose).not.toHaveBeenCalled();
    });
});
