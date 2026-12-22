"use client";

import { useRouter } from "next/navigation";
import SettingsModal from "@/components/dashboard/SettingsModal";
import { toUserInfo } from "@/utils/endpoints";
import type { DashboardInitialData } from "@/types/dashboard";

interface SettingsPageClientProps {
    userInfo: NonNullable<DashboardInitialData["userInfo"]>;
}

/**
 * `/settings` 라우트에서 서버로부터 전달받은 사용자 정보로 설정 모달을 렌더링하는 클라이언트 래퍼입니다.
 */
export default function SettingsPageClient({
    userInfo,
}: SettingsPageClientProps) {
    const router = useRouter();

    return (
        <div className="min-h-screen app-canvas transition-colors">
            <SettingsModal
                isOpen
                onClose={() => router.push("/chat")}
                userInfo={toUserInfo(userInfo)}
            />
        </div>
    );
}
