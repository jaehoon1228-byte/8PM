"use client";

import { useEffect } from "react";
import { CircleExclamationPoint } from "lucide-react";

interface ErrorProps {
    error: Error & { digest?: string };
    retry: () => void;
}

/**
 * 처리되지 않은 렌더링 오류가 발생했을 때 표시되는 전역 오류 화면입니다.
 */
export default function RootError({ error, retry }: ErrorProps) {
    useEffect(() => {
        console.error(error);
    }, [error]);

    return (
        <main className="flex min-h-screen items-center justify-center app-canvas p-4 transition-colors">
            <section className="gap-3 w-full max-w-md bg-white/90 dark:bg-slate-900/90 rounded-3xl flex flex-col items-center p-8 text-center shadow-lg shadow-slate-900/5 border border-slate-200/80 dark:border-slate-800 transition-colors">
                <div className="w-14 h-14 rounded-2xl bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center mb-4">
                    <CircleExclamationPoint className="w-7 h-7" />
                </div>
                <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                    문제가 발생했습니다
                </h1>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 max-w-sm">
                    일시적인 오류로 화면을 표시하지 못했습니다.
                    <br />
                    잠시 후 다시 시도해 주세요.
                </p>
                <button
                    type="button"
                    onClick={() => retry()}
                    className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-sm font-bold text-white shadow-md shadow-indigo-500/20 transition"
                >
                    다시 시도
                </button>
            </section>
        </main>
    );
}
