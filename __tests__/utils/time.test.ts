import { afterEach, describe, expect, it, vi } from "vitest";
import { nowMs, parseDateTime, parseOptionalDateTime } from "@/utils/time";

describe("nowMs", () => {
    it("현재 시각을 epoch 밀리초로 반환하는가?", () => {
        const before = Date.now();
        const value = nowMs();
        const after = Date.now();

        expect(value).toBeGreaterThanOrEqual(before);
        expect(value).toBeLessThanOrEqual(after);
    });
});

describe("parseDateTime", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("오프셋이 포함된 문자열은 같은 순간의 ZonedDateTime 으로 변환하는가?", () => {
        const value = "2026-01-01T00:00:00Z";

        const result = parseDateTime(value);

        expect(result.epochMilliseconds).toBe(Date.parse(value));
    });

    it("오프셋이 없는 로컬 날짜/시각 문자열은 현재 타임존의 같은 벽시계 시각으로 해석하는가?", () => {
        const result = parseDateTime("2026-01-01T09:00:00");

        expect(result.toPlainDateTime().toString()).toBe("2026-01-01T09:00:00");
    });

    it("형식이 잘못된 문자열이면 RangeError 를 던지는가?", () => {
        expect(() => parseDateTime("not-a-date")).toThrow(RangeError);
    });

    it("RangeError 가 아닌 예상치 못한 오류는 그대로 던지는가?", () => {
        vi.spyOn(Temporal.Instant, "from").mockImplementation(() => {
            throw new TypeError("unexpected");
        });

        expect(() => parseDateTime("2026-01-01T00:00:00Z")).toThrow(TypeError);
    });

    it("브라우저 시간대가 뉴욕이면 UTC(Z)와 오프셋 문자열을 같은 뉴욕 벽시계 시각으로 변환하는가?", () => {
        vi.spyOn(Temporal.Now, "timeZoneId").mockReturnValue(
            "America/New_York",
        );

        const results = [
            parseDateTime("2026-12-22T01:00:00Z"),
            parseDateTime("2026-12-22T01:00:00.123456Z"),
            parseDateTime("2026-12-22T10:00:00+09:00[Asia/Seoul]"),
        ];

        expect(results.map((result) => result.timeZoneId)).toEqual([
            "America/New_York",
            "America/New_York",
            "America/New_York",
        ]);
        expect(
            results.map((result) => result.toPlainDateTime().toString()),
        ).toEqual([
            "2026-12-21T20:00:00",
            "2026-12-21T20:00:00.123456",
            "2026-12-21T20:00:00",
        ]);
    });
});

describe("parseOptionalDateTime", () => {
    it("값이 없으면(undefined, null, 빈 문자열) undefined 를 반환하는가?", () => {
        expect(parseOptionalDateTime(undefined)).toBeUndefined();
        expect(parseOptionalDateTime(null)).toBeUndefined();
        expect(parseOptionalDateTime("")).toBeUndefined();
    });

    it("형식이 잘못되면 RangeError 를 흡수하고 undefined 를 반환하는가?", () => {
        expect(parseOptionalDateTime("not-a-date")).toBeUndefined();
    });

    it("올바른 문자열이면 ZonedDateTime 을 반환하는가?", () => {
        const result = parseOptionalDateTime("2026-01-01T00:00:00Z");

        expect(result).toBeDefined();
        expect(result?.epochMilliseconds).toBe(
            Date.parse("2026-01-01T00:00:00Z"),
        );
    });

    it("RangeError 가 아닌 예상치 못한 오류는 그대로 던지는가?", () => {
        vi.spyOn(Temporal.Instant, "from").mockImplementation(() => {
            throw new TypeError("unexpected");
        });

        expect(() => parseOptionalDateTime("2026-01-01T00:00:00Z")).toThrow(
            TypeError,
        );
    });
});
