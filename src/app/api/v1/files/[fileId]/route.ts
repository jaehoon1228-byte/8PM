import { NextResponse } from "next/server";
import { getMockDb, resolveMockUserFromRequest } from "@/utils/mockStore";

// [Mock API] FileController: DELETE /api/v1/files/[fileId]
// 백엔드 FileService.delete() 권한 검증 및 삭제 로직과 1:1 대응

/**
 * 파일을 삭제합니다 (Mock FileController DELETE).
 * 최고관리자는 모든 파일을, 중간관리자는 같은 회사 파일 중 최고관리자가 업로드하지 않은 파일을 삭제할 수 있습니다. 일반 사원은 본인이 업로드한 파일만 삭제할 수 있습니다.
 * @param request 현재 HTTP 요청 (요청자 식별에 사용)
 * @param context 동적 경로 파라미터 컨텍스트. `params.fileId` 는 삭제할 파일 ID 입니다.
 * @returns 삭제 성공 시 삭제 결과 JSON(200), 파일 없음 404, 권한 없음 403 응답
 */
export async function DELETE(
    request: Request,
    context: { params: Promise<{ fileId: string }> },
) {
    const currentUser = resolveMockUserFromRequest(request);
    const { fileId } = await context.params;
    const db = getMockDb();

    const index = db.files.findIndex((f) => f.fileId === fileId);
    if (index === -1) {
        return NextResponse.json(
            {
                fileId: null,
                message: "존재하지 않는 파일 ID입니다.",
                deletedAt: null,
            },
            { status: 404 },
        );
    }

    const targetFile = db.files[index];

    if (currentUser.role === "ROLE_USER") {
        const isOwnFile =
            targetFile.companyId === currentUser.companyId &&
            targetFile.employeeId === currentUser.employeeId;
        if (!isOwnFile) {
            return NextResponse.json(
                {
                    fileId: null,
                    message:
                        "일반 사원은 본인이 업로드한 파일만 삭제할 수 있습니다.",
                    deletedAt: null,
                },
                { status: 403 },
            );
        }
    }

    if (currentUser.role === "ROLE_MANAGER") {
        if (targetFile.companyId !== currentUser.companyId) {
            return NextResponse.json(
                {
                    fileId: null,
                    message: "타 회사의 파일은 삭제할 수 없습니다.",
                    deletedAt: null,
                },
                { status: 403 },
            );
        }

        // 업로더가 현재 최고관리자이면 중간관리자는 삭제할 수 없음
        const uploader = db.users.find(
            (u) =>
                u.companyId === targetFile.companyId &&
                u.employeeId === targetFile.employeeId,
        );
        if (uploader?.role === "ROLE_MASTER") {
            return NextResponse.json(
                {
                    fileId: null,
                    message:
                        "중간 관리자는 최고 관리자의 파일을 삭제할 수 없습니다.",
                    deletedAt: null,
                },
                { status: 403 },
            );
        }
    }

    db.files.splice(index, 1);

    return NextResponse.json({
        fileId,
        message: "파일 메타데이터가 성공적으로 삭제되었습니다.",
        deletedAt: Temporal.Now.zonedDateTimeISO().toString(),
    });
}
