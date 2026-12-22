"use client";

import { useSyncExternalStore } from "react";

/**
 * 클라이언트에서 하이드레이션이 끝났는지 반환합니다.
 * SSR 및 하이드레이션 중에는 false 를, 이후에는 true 를 반환하여 서버와 클라이언트의 렌더링 결과 불일치(hydration mismatch)를 피합니다.
 * @returns 하이드레이션 이후이면 true, SSR 및 하이드레이션 중이면 false
 */
export function useIsHydrated(): boolean {
    return useSyncExternalStore(
        () => () => {},
        () => true,
        () => false,
    );
}
