import { NextResponse } from "next/server";
import { getMockDb } from "@/utils/mockStore";
import { nowMs } from "@/utils/time";

// [Mock API] POST /api/v1/login
// - 로컬 개발 및 백엔드 미구동 환경 테스트용
export async function POST(request: Request) {
    try {
        const body = (await request.json().catch(() => ({}))) as {
            companyId?: string | number;
            employeeId?: string | number;
            password?: string;
        };

        const db = getMockDb();
        const reqCompanyId = Number(body.companyId);
        const reqEmployeeId = Number(body.employeeId);

        const targetUser = db.users.find(
            (u) =>
                u.companyId === reqCompanyId && u.employeeId === reqEmployeeId,
        );

        // 계정이 없거나 비밀번호가 일치하지 않으면 401
        if (!targetUser || targetUser.password !== body.password) {
            return NextResponse.json(
                {
                    message:
                        "회사일련번호, 사원번호 또는 비밀번호가 올바르지 않습니다.",
                },
                { status: 401 },
            );
        }

        const identity = `${targetUser.companyId}_${targetUser.employeeId}`;
        const mockAccessToken = `mock-access-${identity}-${nowMs()}`;
        const mockRefreshToken = `mock-refresh-${identity}-${nowMs()}`;

        return NextResponse.json(
            {
                message: "Login Success (Mock)",
                refreshToken: mockRefreshToken,
            },
            {
                status: 200,
                headers: {
                    Authorization: "Bearer " + mockAccessToken,
                },
            },
        );
    } catch {
        return NextResponse.json(
            { message: "Mock login failed" },
            { status: 500 },
        );
    }
}
