// =====================================================================
// 메인(대시보드) 화면에서 사용하는 타입 정의
//  - 백엔드(MES-AI-ChatBot-Web-BackEnd) 실제 DTO / Entity 와 1:1 매핑
//  - UI 타입의 시간 필드는 Temporal.ZonedDateTime 이며, DTO 의 시간 필드는 JSON 원형인 ISO 문자열
// =====================================================================

// ---------------------------- UI 타입 ----------------------------------
/** 화면에 표시되는 각 채팅 메시지 */
export interface Message {
    /** 메시지 고유 ID (백엔드 chatId 또는 생성된 임시 ID) */
    id: string;
    /** 메시지 본문 */
    text: string;
    /** 발신자 (user: 사용자, bot: AI) */
    sender: "user" | "bot";
    /** 메시지 시각 (ISO 8601 문자열). 표시용 포맷은 클라이언트에서 수행합니다. */
    timestamp: string;
    /** 시각화용 차트데이터 */
    chartData?: ChartDataPoint[];
}

/** 차트 데이터 항목 타입 */
export interface ChartDataPoint {
    /** 차트 항목 이름 */
    x: string;
    /** 차트 항목 수치 데이터 */
    y: number;
}

/** 화면에 표시되는 각 대화방 */
export interface ChatSession {
    /** 백엔드 sessionId (UUID 문자열) */
    id: string;
    /** 대화방 제목 */
    title: string;
    /** 대화방에 속한 메시지 목록 */
    messages: Message[];
    /** 서버에서 과거 대화 내역(/histories)을 이미 불러왔는지 여부 */
    isLoaded?: boolean;
}

/** 사용자 권한 코드 (최고관리자, 중간관리자, 하위관리자) */
export type UserRole = "ROLE_MASTER" | "ROLE_MANAGER" | "ROLE_USER";

/** UserController GET /api/v1/users/me → UserInfoResponseDTO */
export interface UserInfo {
    /** 소속 회사일련번호 */
    companyId: number;
    /** 소속 회사명 */
    companyName?: string;
    /** 사원번호 */
    employeeId: number;
    /** 사원 이름 */
    username: string;
    /** 사내 이메일 */
    email: string;
    /** 권한 코드 */
    role: UserRole | string;
    /** 계정 생성 일시 */
    createdAt?: Temporal.ZonedDateTime;
}

/** 화면에서 사용하는 업로드 파일 메타데이터 */
export interface UploadedFile {
    /** 백엔드 fileId (UUID 문자열) */
    id: string;
    /** 파일 표시 이름 (원본 파일명) */
    name: string;
    size: string;
    uploadedAt?: Temporal.ZonedDateTime;
    employeeId?: number;
    companyId?: number;
    shared?: boolean;
}

/**
 * 서버(SSR)에서 미리 받아온 초기 데이터. null 이면 SSR 실패 → 클라이언트(CSR)에서 다시 요청
 *  - 서버 → 클라이언트 props 는 직렬화 가능해야 하므로 시간 필드는 ISO 문자열로 전달하고, 클라이언트에서 ZonedDateTime 으로 복원
 */
export interface DashboardInitialData {
    userInfo: (Omit<UserInfo, "createdAt"> & { createdAt?: string }) | null;
    chatSessions: ChatSession[] | null;
    files:
        (Omit<UploadedFile, "uploadedAt"> & { uploadedAt?: string })[] | null;
}

/** 관리자 화면(/admin) 서버(SSR)에서 병렬로 미리 받아온 초기 데이터 */
export interface AdminInitialData {
    userInfo: (Omit<UserInfo, "createdAt"> & { createdAt?: string }) | null;
    companyUsers:
        (Omit<UserInfo, "createdAt"> & { createdAt?: string })[] | null;
    sharedFiles:
        (Omit<UploadedFile, "uploadedAt"> & { uploadedAt?: string })[] | null;
    userFilesMap: Record<
        number,
        (Omit<UploadedFile, "uploadedAt"> & { uploadedAt?: string })[]
    > | null;
}

// --------------------- 백엔드 DTO / Entity 타입 ------------------------
/** ChatController POST /api/v1/chat/sessionrooms 요청 (ChatSessionRequestDto) */
export interface ChatSessionRequestDto {
    title: string | null;
}

/** ChatController POST /api/v1/chat/sessionrooms 응답 (ChatSessionResponseDto) */
export interface ChatSessionResponseDto {
    sessionId: string;
    companyId: number;
    employeeId: number;
    sessionTitle: string;
    createdAt: string; // LocalDateTime ISO 문자열
}

/** ChatController POST /api/v1/chat/sessions/{sessionId}/ask 요청 (UserQuestionDto) */
export interface UserQuestionDto {
    message: string;
}

/** ChatController POST /api/v1/chat/sessions/{sessionId}/ask 응답 (AskResponseDto) */
export interface AskResponseDto {
    chatId: string;
    companyId: number;
    employeeId: number;
    sessionId: string;
    message: string;
    recordedAt: string;
    role: "user" | "assistant" | string;
}

/** ChatController GET /api/v1/chat/sessions/{sessionId}/histories 응답 요소 (ChatHistory Entity) */
export interface ChatHistoryDto {
    chatId: string;
    id?: string;
    message: string;
    recordedAt: string;
    role: "user" | "assistant" | string;
}

/** FileMetadata Entity & FileResponseDto (GET/POST /api/v1/files) */
export interface FileMetadataDto {
    fileId: string;
    companyId?: number;
    employeeId?:
        number | { employeeId: number; companyId?: { companyId: number } };
    originName: string;
    fileType: string;
    shared?: boolean;
    uploadedAt: string;
}

/** UserController POST /api/v1/users 요청 (JoinRequestDTO) */
export interface JoinRequestDto {
    companyId: number;
    employeeId: number;
    password: string;
    username: string;
    email: string;
    role: UserRole;
}

/** FileController POST /api/v1/files/upload 응답 (FileUploadResponseDto) */
export interface FileUploadResponseDto {
    message: string;
    fileData: FileMetadataDto | null;
    parsedData: unknown[] | null;
}

/** FileController DELETE /api/v1/files/delete/{fileId} 응답 (FileDeleteResponseDto) */
export interface FileDeleteResponseDto {
    fileId: string | null;
    message: string;
    deletedAt: string | null;
}

