import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ChangeEvent } from "react";
import type { UploadedFile } from "@/types/dashboard";
import {
    deleteFile,
    fetchPersonalFiles,
    setStoredPersonalFiles,
    uploadFiles,
} from "@/utils/dashboardApi";
import { useDashboardFiles } from "@/hooks/useDashboardFiles";
import { resetStores } from "@/utils/store/resetStores";

vi.mock("@/utils/createHttpOnlyCookie", () => ({
    clearRefreshToken: vi.fn(async () => {}),
    setRefreshToken: vi.fn(async () => {}),
}));

vi.mock("@/utils/dashboardApi", async (importOriginal) => {
    const actual =
        await importOriginal<typeof import("@/utils/dashboardApi")>();
    return {
        ...actual,
        deleteFile: vi.fn(),
        fetchPersonalFiles: vi.fn(),
        uploadFiles: vi.fn(),
    };
});

/**
 * 테스트용 업로드 파일 메타데이터를 만듭니다.
 * @param id 파일 ID
 * @param name 파일 이름
 * @returns 업로드 파일 객체
 */
function uploaded(id: string, name = `${id}.pdf`): UploadedFile {
    return { id, name, size: "1.0MB" };
}

/**
 * 테스트용 File 객체를 만듭니다.
 * @param name 파일 이름
 * @returns File 객체
 */
function fileOf(name: string): File {
    return new File(["content"], name, { type: "application/pdf" });
}

/**
 * 파일 입력 change 이벤트를 흉내 냅니다.
 * @param files 선택된 파일 목록
 * @returns change 이벤트 형태의 객체
 */
function changeEvent(files: File[]): ChangeEvent<HTMLInputElement> {
    return {
        target: { files, value: "selected" },
    } as unknown as ChangeEvent<HTMLInputElement>;
}

describe("useDashboardFiles", () => {
    const handleApiError = vi.fn(async () => false);

    beforeEach(() => {
        resetStores();
        vi.mocked(fetchPersonalFiles).mockResolvedValue([]);
        vi.mocked(uploadFiles).mockResolvedValue({ uploaded: [], failed: [] });
        vi.mocked(deleteFile).mockResolvedValue({
            fileId: null,
            message: "",
            deletedAt: null,
        });
        handleApiError.mockClear();
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    /**
     * 기본 옵션으로 훅을 렌더링합니다.
     * @param overrides 옵션 일부 재정의
     * @returns renderHook 결과
     */
    function renderFiles(
        overrides: Partial<Parameters<typeof useDashboardFiles>[0]> = {},
    ) {
        return renderHook(() =>
            useDashboardFiles({
                initialFiles: [],
                handleApiError,
                ...overrides,
            }),
        );
    }

    describe("초기 목록과 동기화", () => {
        it("초기 파일 목록을 그대로 반환하는가?", () => {
            const { result } = renderFiles({ initialFiles: [uploaded("a")] });

            expect(result.current.uploadedFiles.map((f) => f.id)).toEqual([
                "a",
            ]);
        });

        it("사원 정보가 없으면 서버 조회를 하지 않는가?", async () => {
            renderFiles();
            await Promise.resolve();

            expect(fetchPersonalFiles).not.toHaveBeenCalled();
        });

        it("사원 정보가 있으면 서버 개인 파일 목록으로 교체하는가?", async () => {
            vi.mocked(fetchPersonalFiles).mockResolvedValue([uploaded("srv")]);

            const { result } = renderFiles({
                initialFiles: [uploaded("old")],
                employeeId: 1,
                companyId: 10,
            });

            await waitFor(() => {
                expect(result.current.uploadedFiles.map((f) => f.id)).toEqual([
                    "srv",
                ]);
            });
            expect(fetchPersonalFiles).toHaveBeenCalledWith(1, 10);
        });

        it("서버 조회가 실패하면 로컬 상태를 유지하는가?", async () => {
            vi.mocked(fetchPersonalFiles).mockRejectedValue(
                new Error("offline"),
            );

            const { result } = renderFiles({
                initialFiles: [uploaded("keep")],
                employeeId: 1,
                companyId: 10,
            });

            await waitFor(() => {
                expect(fetchPersonalFiles).toHaveBeenCalled();
            });
            expect(result.current.uploadedFiles.map((f) => f.id)).toEqual([
                "keep",
            ]);
        });

        it("로컬 저장소의 개인 파일을 복원하는가?", async () => {
            setStoredPersonalFiles(1, [uploaded("local")]);

            const { result } = renderFiles({ employeeId: 1 });

            await waitFor(() => {
                expect(result.current.uploadedFiles.map((f) => f.id)).toEqual([
                    "local",
                ]);
            });
        });
    });

    describe("업로드", () => {
        it("이미 있는 파일 이름은 업로드하지 않고 중복 모달에 표시하는가?", async () => {
            const { result } = renderFiles({
                initialFiles: [uploaded("a", "a.pdf")],
            });
            vi.mocked(uploadFiles).mockResolvedValue({
                uploaded: [uploaded("b", "b.pdf")],
                failed: [],
            });

            await act(async () => {
                await result.current.handleFileUpload(
                    changeEvent([fileOf("a.pdf"), fileOf("b.pdf")]),
                );
            });

            expect(result.current.duplicateFileModal).toEqual(["a.pdf"]);
            expect(uploadFiles).toHaveBeenCalledTimes(1);
            const [sent] = vi.mocked(uploadFiles).mock.calls[0];
            expect(sent.map((f) => f.name)).toEqual(["b.pdf"]);
        });

        it("파일 이름 비교는 공백과 대소문자를 무시하는가?", async () => {
            const { result } = renderFiles({
                initialFiles: [uploaded("a", "Report.PDF")],
            });

            await act(async () => {
                await result.current.handleFileUpload(
                    changeEvent([fileOf("  report.pdf ")]),
                );
            });

            expect(result.current.duplicateFileModal).toEqual([
                "  report.pdf ",
            ]);
            expect(uploadFiles).not.toHaveBeenCalled();
        });

        it("업로드에 성공한 파일을 목록 맨 앞에 추가하는가?", async () => {
            const { result } = renderFiles({ initialFiles: [uploaded("old")] });
            vi.mocked(uploadFiles).mockResolvedValue({
                uploaded: [uploaded("new")],
                failed: [],
            });

            await act(async () => {
                await result.current.handleFileUpload(
                    changeEvent([fileOf("new.pdf")]),
                );
            });

            expect(result.current.uploadedFiles.map((f) => f.id)).toEqual([
                "new",
                "old",
            ]);
        });

        it("업로드 중에는 isUploading 이 true 이고 끝나면 false 가 되는가?", async () => {
            const { result } = renderFiles();
            let resolveUpload!: (value: {
                uploaded: UploadedFile[];
                failed: [];
            }) => void;
            vi.mocked(uploadFiles).mockReturnValue(
                new Promise((resolve) => {
                    resolveUpload = resolve;
                }),
            );

            act(() => {
                void result.current.handleFileUpload(
                    changeEvent([fileOf("a.pdf")]),
                );
            });
            expect(result.current.isUploading).toBe(true);

            await act(async () => {
                resolveUpload({ uploaded: [], failed: [] });
            });
            expect(result.current.isUploading).toBe(false);
        });

        it("서버가 중복이라고 응답한 파일은 중복 모달에 추가하는가?", async () => {
            const { result } = renderFiles();
            vi.mocked(uploadFiles).mockResolvedValue({
                uploaded: [],
                failed: [
                    { name: "dup.pdf", reason: "이미 업로드한 파일입니다." },
                ],
            });

            await act(async () => {
                await result.current.handleFileUpload(
                    changeEvent([fileOf("dup.pdf")]),
                );
            });

            expect(result.current.duplicateFileModal).toEqual(["dup.pdf"]);
            expect(alert).not.toHaveBeenCalled();
        });

        it("중복이 아닌 실패는 파일별 사유를 담아 알림으로 보여주는가?", async () => {
            const { result } = renderFiles();
            vi.mocked(uploadFiles).mockResolvedValue({
                uploaded: [],
                failed: [{ name: "bad.exe", reason: "형식 오류" }],
            });

            await act(async () => {
                await result.current.handleFileUpload(
                    changeEvent([fileOf("bad.exe")]),
                );
            });

            expect(alert).toHaveBeenCalledWith(
                "일부 파일 업로드에 실패했습니다.\n- bad.exe: 형식 오류",
            );
        });

        it("업로드 요청이 실패하면 알림 처리 함수를 호출하는가?", async () => {
            const { result } = renderFiles();
            const error = new Error("network");
            vi.mocked(uploadFiles).mockRejectedValue(error);

            await act(async () => {
                await result.current.handleFileUpload(
                    changeEvent([fileOf("a.pdf")]),
                );
            });

            expect(handleApiError).toHaveBeenCalledWith(
                error,
                "파일 업로드에 실패했습니다.",
                true,
            );
            expect(result.current.isUploading).toBe(false);
        });

        it("선택된 파일이 없으면 아무 작업도 하지 않는가?", async () => {
            const { result } = renderFiles();

            await act(async () => {
                await result.current.handleFileUpload(changeEvent([]));
            });

            expect(uploadFiles).not.toHaveBeenCalled();
            expect(result.current.duplicateFileModal).toBeNull();
        });

        it("중복 모달을 직접 닫을 수 있는가?", async () => {
            const { result } = renderFiles({
                initialFiles: [uploaded("a", "a.pdf")],
            });

            await act(async () => {
                await result.current.handleFileUpload(
                    changeEvent([fileOf("a.pdf")]),
                );
            });
            act(() => {
                result.current.setDuplicateFileModal(null);
            });

            expect(result.current.duplicateFileModal).toBeNull();
        });
    });

    describe("파일 선택창 열기", () => {
        it("파일 입력 요소가 있으면 클릭하여 선택창을 여는가?", () => {
            const { result } = renderFiles();
            const input = document.createElement("input");
            const clickSpy = vi.spyOn(input, "click");
            result.current.fileInputRef.current = input;

            act(() => {
                result.current.handleOpenFilePicker();
            });

            expect(clickSpy).toHaveBeenCalledTimes(1);
        });
    });

    describe("삭제", () => {
        it("확인을 취소하면 삭제하지 않는가?", async () => {
            vi.mocked(confirm).mockReturnValue(false);
            const { result } = renderFiles({ initialFiles: [uploaded("a")] });

            await act(async () => {
                await result.current.handleRemoveFile("a");
            });

            expect(deleteFile).not.toHaveBeenCalled();
            expect(result.current.uploadedFiles.map((f) => f.id)).toEqual([
                "a",
            ]);
        });

        it("삭제에 성공하면 목록에서 제거하고 서버 삭제를 요청하는가?", async () => {
            const { result } = renderFiles({
                initialFiles: [uploaded("a"), uploaded("b")],
            });

            await act(async () => {
                await result.current.handleRemoveFile("a");
            });

            expect(deleteFile).toHaveBeenCalledWith("a");
            expect(result.current.uploadedFiles.map((f) => f.id)).toEqual([
                "b",
            ]);
        });

        it("삭제에 실패하면 원래 위치로 되돌리고 알림 처리 함수를 호출하는가?", async () => {
            const error = new Error("삭제 실패");
            vi.mocked(deleteFile).mockRejectedValue(error);
            const { result } = renderFiles({
                initialFiles: [uploaded("a"), uploaded("b"), uploaded("c")],
            });

            await act(async () => {
                await result.current.handleRemoveFile("b");
            });

            expect(result.current.uploadedFiles.map((f) => f.id)).toEqual([
                "a",
                "b",
                "c",
            ]);
            expect(handleApiError).toHaveBeenCalledWith(
                error,
                "파일 삭제에 실패했습니다.",
                true,
            );
        });

        it("목록에 없는 파일 ID 면 아무 작업도 하지 않는가?", async () => {
            vi.mocked(confirm).mockReturnValue(true);
            const { result } = renderFiles({ initialFiles: [uploaded("a")] });

            await act(async () => {
                await result.current.handleRemoveFile("zzz");
            });

            expect(deleteFile).not.toHaveBeenCalled();
        });
    });

    describe("초기화", () => {
        it("clearFileState 는 파일 목록과 중복 모달을 비우는가?", async () => {
            const { result } = renderFiles({
                initialFiles: [uploaded("a", "a.pdf")],
            });
            await act(async () => {
                await result.current.handleFileUpload(
                    changeEvent([fileOf("a.pdf")]),
                );
            });

            act(() => {
                result.current.clearFileState();
            });

            expect(result.current.uploadedFiles).toEqual([]);
            expect(result.current.duplicateFileModal).toBeNull();
        });
    });
});
