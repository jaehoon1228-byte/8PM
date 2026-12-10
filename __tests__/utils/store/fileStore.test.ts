import { beforeEach, describe, expect, it } from "vitest";
import type { UploadedFile } from "@/types/dashboard";
import { useFileStore } from "@/utils/store/fileStore";

/**
 * 테스트용 파일 메타데이터를 만듭니다.
 * @param id 파일 ID
 * @param uploadedAt 업로드 시각 (생략 가능)
 * @returns 파일 메타데이터 객체
 */
function file(id: string, uploadedAt?: Temporal.ZonedDateTime): UploadedFile {
    return { id, name: `${id}.pdf`, size: "1.0MB", uploadedAt, shared: false };
}

const UPLOADED_AT = Temporal.ZonedDateTime.from(
    "2026-01-02T03:04:05+09:00[Asia/Seoul]",
);

describe("fileStore", () => {
    beforeEach(() => {
        // 액션을 유지하도록 초기 상태(액션 포함)로 되돌림
        useFileStore.setState(useFileStore.getInitialState(), true);
        localStorage.clear();
    });

    describe("상태 변경", () => {
        it("회사 공용 파일 목록을 회사 ID 기준으로 교체하는가?", () => {
            useFileStore.getState().setSharedFiles(10, [file("s1")]);
            useFileStore.getState().setSharedFiles(10, [file("s2")]);
            useFileStore.getState().setSharedFiles(20, [file("s3")]);

            expect(
                useFileStore.getState().sharedFiles[10].map((f) => f.id),
            ).toEqual(["s2"]);
            expect(useFileStore.getState().sharedFiles[20]).toHaveLength(1);
        });

        it("사원 개별 파일 목록을 사원 ID 기준으로 교체하는가?", () => {
            useFileStore.getState().setPersonalFiles(1, [file("p1")]);

            expect(
                useFileStore.getState().personalFiles[1].map((f) => f.id),
            ).toEqual(["p1"]);
        });

        it("removePersonalFiles 는 해당 사원의 목록만 제거하는가?", () => {
            useFileStore.getState().setPersonalFiles(1, [file("p1")]);
            useFileStore.getState().setPersonalFiles(2, [file("p2")]);

            useFileStore.getState().removePersonalFiles(1);

            expect(useFileStore.getState().personalFiles[1]).toBeUndefined();
            expect(useFileStore.getState().personalFiles[2]).toHaveLength(1);
        });
    });

    describe("localStorage 저장 포맷 (partialize)", () => {
        it("업로드 시각은 ISO 문자열로 저장되는가?", () => {
            useFileStore
                .getState()
                .setSharedFiles(10, [file("s1", UPLOADED_AT)]);

            const saved = JSON.parse(
                localStorage.getItem("mes-files") ?? "{}",
            ) as {
                state: {
                    sharedFiles: Record<number, { uploadedAt?: string }[]>;
                };
            };
            expect(saved.state.sharedFiles[10][0].uploadedAt).toBe(
                UPLOADED_AT.toString(),
            );
        });

        it("업로드 시각이 없는 파일은 그대로 저장되는가?", () => {
            useFileStore.getState().setPersonalFiles(1, [file("p1")]);

            const saved = JSON.parse(
                localStorage.getItem("mes-files") ?? "{}",
            ) as {
                state: {
                    personalFiles: Record<
                        number,
                        { id: string; uploadedAt?: string }[]
                    >;
                };
            };
            expect(saved.state.personalFiles[1][0].id).toBe("p1");
            expect(saved.state.personalFiles[1][0].uploadedAt).toBeUndefined();
        });
    });

    describe("rehydrate (merge)", () => {
        it("저장된 ISO 문자열 시각을 ZonedDateTime 으로 복원하는가?", async () => {
            localStorage.setItem(
                "mes-files",
                JSON.stringify({
                    state: {
                        sharedFiles: {
                            10: [
                                {
                                    id: "s1",
                                    name: "s1.pdf",
                                    size: "1MB",
                                    uploadedAt: UPLOADED_AT.toString(),
                                },
                            ],
                        },
                        personalFiles: {
                            1: [
                                {
                                    id: "p1",
                                    name: "p1.pdf",
                                    size: "1MB",
                                    uploadedAt: UPLOADED_AT.toString(),
                                },
                            ],
                        },
                    },
                    version: 0,
                }),
            );

            await useFileStore.persist.rehydrate();

            const restored = useFileStore.getState().personalFiles[1][0];
            expect(restored.uploadedAt).toBeInstanceOf(Temporal.ZonedDateTime);
            expect(restored.uploadedAt?.epochMilliseconds).toBe(
                UPLOADED_AT.epochMilliseconds,
            );
            expect(
                useFileStore.getState().sharedFiles[10][0].uploadedAt,
            ).toBeInstanceOf(Temporal.ZonedDateTime);
        });

        it("저장된 값이 없으면 빈 맵으로 복원되는가?", async () => {
            await useFileStore.persist.rehydrate();

            expect(useFileStore.getState().sharedFiles).toEqual({});
            expect(useFileStore.getState().personalFiles).toEqual({});
        });

        it("한쪽 항목만 저장되어 있어도 나머지는 빈 맵으로 복원되는가?", async () => {
            localStorage.setItem(
                "mes-files",
                JSON.stringify({
                    state: {
                        personalFiles: {
                            1: [{ id: "p1", name: "p", size: "1" }],
                        },
                    },
                    version: 0,
                }),
            );

            await useFileStore.persist.rehydrate();

            expect(useFileStore.getState().sharedFiles).toEqual({});
            expect(useFileStore.getState().personalFiles[1][0].id).toBe("p1");
        });
    });
});
