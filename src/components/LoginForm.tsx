"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Building2, IdCard, Lock } from "lucide-react";
import ky, { isNetworkError, isTimeoutError, type KyResponse } from "ky";
import { setRefreshToken } from "@/utils/createHttpOnlyCookie";
import { recordLoginTimestamp } from "@/utils/preferences";
import BadRequest from "./BadRequest";
import {
    baseUrl,
    clearCachedAccessToken,
    setCachedAccessToken,
} from "@/utils/api";
import Link from "next/link";
import Form from "next/form";

export default function LoginForm() {
    const router = useRouter();
    const employeeId = useRef<string>("");
    const password = useRef<string>("");
    const companycode = useRef<string>("");
    const [loginFailed, setLoginFailed] = useState(false);
    const [serverError, setServerError] = useState(false);

    const handleSubmit = async () => {
        type LoginResponse = {
            message?: string;
            refreshToken?: string;
        };

        if (!companycode.current.trim()) {
            alert("회사일련번호를 입력하세요.");
            return;
        }
        if (!employeeId.current.trim()) {
            alert("사원번호를 입력하세요.");
            return;
        }
        if (!password.current.trim()) {
            alert("비밀번호를 입력하세요.");
            return;
        }

        const loginCredentials = {
            companyId: Number(companycode.current.trim()),
            employeeId: Number(employeeId.current.trim()),
            password: password.current,
        };

        let loginRequest: KyResponse;
        try {
            loginRequest = await ky.post(`/api/v1/login`, {
                baseUrl,
                json: loginCredentials,
                credentials: "include",
                throwHttpErrors: false,
            });
        } catch (e) {
            // 네트워크 오류 또는 타임아웃은 일반 오류 메시지로 표시
            if (isNetworkError(e) || isTimeoutError(e)) {
                setLoginFailed(false);
                setServerError(true);
                return;
            }
            throw e;
        }

        if (loginRequest.ok) {
            setLoginFailed(false);
            setServerError(false);
            clearCachedAccessToken();
            const authHeader = loginRequest.headers.get("Authorization");
            if (authHeader) {
                setCachedAccessToken(authHeader);
            }
            const loginResponse = await loginRequest
                .json<LoginResponse>()
                .catch(() => ({}) as LoginResponse);
            if (loginResponse.refreshToken) {
                await setRefreshToken(loginResponse.refreshToken);
            }
            recordLoginTimestamp();
            router.push("/");
        } else if (loginRequest.status === 401) {
            setServerError(false);
            setLoginFailed(true);
        } else {
            // 401 외의 실패 (400, 403, 500 등)는 일반 오류 메시지로 표시
            setLoginFailed(false);
            setServerError(true);
        }
    };

    return (
        <div className="w-full max-w-md bg-white/95 dark:bg-slate-900/95 rounded-3xl p-8 sm:p-10 shadow-2xl shadow-slate-900/10 border border-slate-200/80 dark:border-slate-800 transition-colors">
            <div className="flex flex-col items-center text-center mb-8">
                {/* <span className="text-[11px] font-bold uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
                    MES AI ChatBot Web
                </span> */}
                <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white mt-1">
                    로그인
                </h1>
                {/* <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    회사 일련번호와 사원 계정으로 워크스페이스에 접속하세요.
                </p> */}
            </div>

            {loginFailed && <BadRequest />}
            {serverError && (
                <BadRequest message="로그인에 실패했습니다. 잠시 후 다시 시도해 주세요." />
            )}

            <Form
                action={handleSubmit}
                onReset={() => {
                    companycode.current = "";
                    employeeId.current = "";
                    password.current = "";
                }}
                className="space-y-4"
            >
                <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5 ml-1">
                        회사일련번호
                    </label>
                    <div className="relative flex items-center">
                        <Building2 className="w-4 h-4 text-slate-400 absolute left-4 pointer-events-none" />
                        <input
                            required
                            type="text"
                            inputMode="numeric"
                            placeholder="회사일련번호 입력"
                            onChange={(e) =>
                                (companycode.current = e.target.value)
                            }
                            className="[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none w-full pl-11 pr-4 py-3.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-800 focus:ring-3 focus:ring-indigo-500/15 text-sm font-medium transition-all"
                        />
                    </div>
                </div>

                <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5 ml-1">
                        사원번호
                    </label>
                    <div className="relative flex items-center">
                        <IdCard className="w-4 h-4 text-slate-400 absolute left-4 pointer-events-none" />
                        <input
                            required
                            type="text"
                            inputMode="numeric"
                            placeholder="사원번호 입력"
                            onChange={(e) =>
                                (employeeId.current = e.target.value)
                            }
                            className="[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none w-full pl-11 pr-4 py-3.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-800 focus:ring-3 focus:ring-indigo-500/15 text-sm font-medium transition-all"
                        />
                    </div>
                </div>

                <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5 ml-1">
                        비밀번호
                    </label>
                    <div className="relative flex items-center">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-4 pointer-events-none" />
                        <input
                            required
                            type="password"
                            placeholder="비밀번호 입력"
                            onChange={(e) =>
                                (password.current = e.target.value)
                            }
                            className="w-full pl-11 pr-4 py-3.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-800 focus:ring-3 focus:ring-indigo-500/15 text-sm font-medium transition-all"
                        />
                    </div>
                </div>

                <button
                    type="submit"
                    className="w-full mt-2 py-3.5 bg-linear-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-semibold rounded-xl shadow-lg shadow-indigo-500/25 transition-all text-sm cursor-pointer flex items-center justify-center gap-2 active:scale-[0.99]"
                >
                    <span>로그인</span>
                    <ArrowRight className="w-4 h-4" />
                </button>
            </Form>

            <div className="flex justify-between items-center mt-8 pt-5 border-t border-slate-100 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 px-1">
                <Link
                    type="button"
                    href="/reset-pw"
                    className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors focus:outline-none cursor-pointer"
                >
                    비밀번호를 잊으셨나요?
                </Link>
            </div>
        </div>
    );
}
