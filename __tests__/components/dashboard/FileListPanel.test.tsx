import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import FileListPanel from "@/components/dashboard/FileListPanel";
import type { UploadedFile } from "@/types/dashboard";

const FILES: UploadedFile[] = [
    { id: "f1", name: "품질보고서.xlsx", size: "1.2MB" },
    { id: "f2", name: "설비점검표.pdf", size: "340KB" },
];

describe("FileListPanel", () => {
    it("업로드된 파일이 없으면 빈 상태 문구와 0개를 보여주는가?", () => {
        render(
            <FileListPanel
                uploadedFiles={[]}
                isUploading={false}
                onRemoveFile={vi.fn()}
            />,
        );

        expect(screen.getByText("업로드된 파일이 없습니다.")).toBeDefined();
        expect(screen.getByText("0개")).toBeDefined();
    });

    it("파일명, 크기, 개수를 보여주는가?", () => {
        render(
            <FileListPanel
                uploadedFiles={FILES}
                isUploading={false}
                onRemoveFile={vi.fn()}
            />,
        );

        expect(screen.getByText("품질보고서.xlsx")).toBeDefined();
        expect(screen.getByText("1.2MB")).toBeDefined();
        expect(screen.getByText("설비점검표.pdf")).toBeDefined();
        expect(screen.getByText("340KB")).toBeDefined();
        expect(screen.getByText("2개")).toBeDefined();
    });

    it("업로드 중이면 개수 대신 업로드 중 문구를 보여주는가?", () => {
        render(
            <FileListPanel
                uploadedFiles={FILES}
                isUploading={true}
                onRemoveFile={vi.fn()}
            />,
        );

        expect(screen.getByText("업로드 중...")).toBeDefined();
        expect(screen.queryByText("2개")).toBeNull();
    });

    it("삭제 버튼을 누르면 해당 파일 ID 로 onRemoveFile 을 호출하는가?", () => {
        const onRemoveFile = vi.fn();
        render(
            <FileListPanel
                uploadedFiles={FILES}
                isUploading={false}
                onRemoveFile={onRemoveFile}
            />,
        );

        fireEvent.click(screen.getAllByTitle("파일 삭제")[1]);

        expect(onRemoveFile).toHaveBeenCalledWith("f2");
        expect(onRemoveFile).toHaveBeenCalledTimes(1);
    });
});
