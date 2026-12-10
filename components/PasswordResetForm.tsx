"use client";

import { baseUrl } from "@/utils/api";
import { extractErrorMessage } from "@/utils/dashboardApi";
import ky, { isHTTPError } from "ky";
import Form from "next/form";
import { useState } from "react";
import BadRequest from "./BadRequest";
import { useRouter } from "next/navigation";
import { KeyRound, LockKeyhole } from "lucide-react";

type PasswordResetRequestData = {
    password: string;
    passwordRepeat: string;
};
type BadRequestType = "missing" | "notMatch" | undefined;

/** 서버 메시지가 비어 있을 때 표시할 기본 문구 */
const DEFAULT_RESET_ERROR_MESSAGE = "비밀번호 재설정에 실패했습니다.";

/**
 * 비밀번호 재설정을 처리하는 함수.
 * @param formData Next.js Form에서 자동 주입됨.
 * @param token 재설정 페이지 토큰.
 * @param handleBadRequest 입력 검증 실패 시 수행할 동작.
 * @returns 성공 여부와 서버 오류 메시지 (검증 실패 시 빈 문자열)
 */
async function handleSubmit(
    formData: FormData,
    token: string,
    handleBadRequest: (status: BadRequestType) => void,
): Promise<{ ok: boolean; message: string }> {
    // FormData에서 필드 추출.
    const data: PasswordResetRequestData = {
        password: formData.get("password")?.toString() ?? "",
        passwordRepeat: formData.get("passwordRepeat")?.toString() ?? "",
    };

    // 비밀번호가 제공되지 않으면 오류 표시 후 요청하지 않음
    if (!data.password || !data.passwordRepeat) {
        handleBadRequest("missing");
        return { ok: false, message: "" };
    }
    // 두 비밀번호가 일치하지 않으면 오류 표시 후 요청하지 않음
    if (data.password !== data.passwordRepeat) {
        handleBadRequest("notMatch");
        return { ok: false, message: "" };
    }

    // 요청 바디 조립
    const requestBody = { token, newPassword: data.password };

    // 백엔드에 비밀번호 재설정 요청
    try {
        await ky.post("/api/v1/password/update", {
            baseUrl,
            json: requestBody,
        });
        return { ok: true, message: "" };
    } catch (e) {
        // ky 는 non-2xx 응답에서 예외를 던지며, 본문은 e.data 에 이미 읽혀 있음
        if (!isHTTPError(e)) throw e;
        return {
            ok: false,
            message: await extractErrorMessage(e, DEFAULT_RESET_ERROR_MESSAGE),
        };
    }
}

export default function PasswordResetForm({ token }: { token: string }) {
    /**
     * Next.js 클라이언트 라우터
     */
    const router = useRouter();
    /**
     * 요청 오류 상태를 담는 State
     */
    const [badRequest, setBadRequest] = useState<BadRequestType>(undefined);
    /**
     * 서버가 반환한 오류 메시지 State
     */
    const [serverMessage, setServerMessage] = useState<string | undefined>(
        undefined,
    );

    // 오류 표시 처리 함수
    const handleBadRequest = (status: BadRequestType) => {
        setBadRequest(status as BadRequestType);
    };

    return (
        <div className="w-full max-w-md rounded-3xl border border-slate-200/80 bg-white/95 p-8 shadow-2xl shadow-slate-900/10 transition-colors dark:border-slate-800 dark:bg-slate-900/95 sm:p-10">
            <div className="mb-8 flex flex-col items-center text-center">
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-linear-to-tr from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-500/25">
                    <KeyRound className="h-6 w-6" />
                </div>
                <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                    비밀번호 재설정
                </h1>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    비밀번호를 재설정하세요.
                </p>
            </div>

            {/* badRequest 상태에 따라 오류 메시지 표시 */}
            {badRequest === "missing" ? (
                <BadRequest message="비밀번호를 입력하세요." />
            ) : badRequest === "notMatch" ? (
                <BadRequest message="두 비밀번호가 일치하지 않습니다." />
            ) : serverMessage !== undefined ? (
                <BadRequest message={serverMessage} />
            ) : undefined}

            {/* 비밀번호 재설정 폼 */}
            <Form
                className="space-y-4"
                action={async (formData) => {
                    // 이전 오류 표시 초기화
                    handleBadRequest(undefined);
                    setServerMessage(undefined);

                    // 요청 전송
                    const result = await handleSubmit(
                        formData,
                        token,
                        handleBadRequest,
                    );

                    // 성공 시 페이지 이동
                    if (result.ok) {
                        router.push("/reset-pw/success?type=reset-success");
                    } else if (result.message) {
                        // 서버 오류 메시지 표시 (검증 실패는 handleBadRequest 에서 처리됨)
                        setServerMessage(result.message);
                    }
                }}
            >
                <div className="flex flex-col gap-4">
                    <div>
                        <label
                            htmlFor="password"
                            className="mb-1.5 ml-1 block text-xs font-semibold text-slate-600 dark:text-slate-300"
                        >
                            새 비밀번호
                        </label>
                        <div className="relative flex items-center">
                            <LockKeyhole className="pointer-events-none absolute left-4 h-4 w-4 text-slate-400" />
                            <input
                                required
                                type="password"
                                name="password"
                                id="password"
                                placeholder="새 비밀번호 입력"
                                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3.5 pl-11 pr-4 text-sm font-medium text-slate-900 transition-all placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-3 focus:ring-indigo-500/15 dark:border-slate-700 dark:bg-slate-800/80 dark:text-white dark:placeholder:text-slate-500 dark:focus:bg-slate-800"
                            />
                        </div>
                    </div>
                    <div>
                        <label
                            htmlFor="passwordRepeat"
                            className="mb-1.5 ml-1 block text-xs font-semibold text-slate-600 dark:text-slate-300"
                        >
                            새 비밀번호 확인
                        </label>
                        <div className="relative flex items-center">
                            <LockKeyhole className="pointer-events-none absolute left-4 h-4 w-4 text-slate-400" />
                            <input
                                required
                                type="password"
                                name="passwordRepeat"
                                id="passwordRepeat"
                                placeholder="비밀번호를 다시 입력하세요"
                                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3.5 pl-11 pr-4 text-sm font-medium text-slate-900 transition-all placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-3 focus:ring-indigo-500/15 dark:border-slate-700 dark:bg-slate-800/80 dark:text-white dark:placeholder:text-slate-500 dark:focus:bg-slate-800"
                            />
                        </div>
                    </div>
                    <button
                        type="submit"
                        className="mt-2 flex w-full cursor-pointer items-center justify-center rounded-xl bg-linear-to-r from-indigo-600 to-violet-600 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition-all hover:from-indigo-500 hover:to-violet-500 active:scale-[0.99]"
                    >
                        변경
                    </button>
                </div>
            </Form>
        </div>
    );
}
