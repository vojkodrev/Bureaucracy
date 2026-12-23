import { useEffect, useState } from "react";
import { fetchBankStatementNumberByDate } from "../bank-statement-api";

async function findStatementPath(date: Date, direction: "PREVIOUS" | "NEXT", signal: AbortSignal) {
    try {
        const number = await fetchBankStatementNumberByDate(date, direction, signal);
        return { path: number === null ? undefined : `/bank-statement/${number}` };
    } catch (error) {
        return { error: error instanceof Error ? error.message : "Finding bank statement by date failed" };
    }
}

export function useBankStatementDateNavigation(
    statementDate: Date | undefined,
    routeStatementNumber: number | null,
) {
    const dateTime = statementDate?.getTime();
    const navigationKey = `${routeStatementNumber ?? ""}:${dateTime ?? ""}`;
    const [result, setResult] = useState<{
        navigationKey: string;
        previousPath?: string;
        nextPath?: string;
        error?: string;
    }>();

    useEffect(() => {
        if (dateTime === undefined) return;
        const controller = new AbortController();
        const date = new Date(dateTime);
        void Promise.all([
            findStatementPath(date, "PREVIOUS", controller.signal),
            findStatementPath(date, "NEXT", controller.signal),
        ]).then(([previous, next]) => {
            if (controller.signal.aborted) return;
            setResult({
                navigationKey,
                previousPath: previous.path,
                nextPath: next.path,
                error: previous.error ?? next.error,
            });
        });
        return () => controller.abort();
    }, [dateTime, navigationKey]);

    const currentResult = result?.navigationKey === navigationKey ? result : undefined;
    return {
        previousPath: currentResult?.previousPath,
        nextPath: currentResult?.nextPath,
        error: currentResult?.error,
    };
}
