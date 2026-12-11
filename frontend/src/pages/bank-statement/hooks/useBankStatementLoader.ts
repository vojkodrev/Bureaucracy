import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useLocation, useNavigationType } from "react-router-dom";
import { dateFromSearchValue } from "@/lib/dates";
import { toast } from "@/lib/toast";
import { fetchBankStatement, fetchLatestBankStatementNumber } from "../bank-statement-api";
import { emptyBankStatementDraft } from "./useBankStatementDraft";
import type { BankStatementConversion, BankStatementDraft } from "./useBankStatementDraft";

export type BankStatementRequestErrors = Partial<Record<"nextStatementNumber", string>>;

const wasAborted = (error: unknown) =>
    error instanceof DOMException && error.name === "AbortError";
const errorMessage = (error: unknown, fallback: string) =>
    error instanceof Error ? error.message : fallback;
const fromApiDate = (value?: string | null) =>
    value ? dateFromSearchValue(value.slice(0, 10)) : undefined;

type Options = {
    routeStatementNumber: number | null;
    replaceDraft: (draft: BankStatementDraft) => void;
    markClean: (draft: BankStatementDraft) => void;
    setCleanField: <K extends keyof BankStatementDraft>(
        field: K,
        value: BankStatementDraft[K],
    ) => void;
    disallowNavigation: () => void;
};

export function useBankStatementLoader({
    routeStatementNumber,
    replaceDraft,
    markClean,
    setCleanField,
    disallowNavigation,
}: Options) {
    const { state } = useLocation();
    const navigationType = useNavigationType();
    const pendingRevertRef = useRef(false);
    const [statementId, setStatementId] = useState<number | null>(null);
    const [reloadVersion, setReloadVersion] = useState(0);
    const [requestErrors, setRequestErrors] = useState<BankStatementRequestErrors>({});
    const applyLoadedDraft = useEffectEvent((draft: BankStatementDraft, handoff: BankStatementConversion | null) => {
        markClean(draft);
        replaceDraft(handoff ? { ...draft, entries: [...draft.entries, handoff.entry] } : draft);
    });
    const setLoadedCleanField = useEffectEvent(setCleanField);
    const finishNavigation = useEffectEvent(disallowNavigation);
    const requestKey = `${routeStatementNumber ?? ""}:${reloadVersion}`;
    const [loadResult, setLoadResult] = useState({
        requestKey: "__initial__",
        error: null as string | null,
    });
    const isLoading = routeStatementNumber !== null && loadResult.requestKey !== requestKey;
    const error = loadResult.requestKey === requestKey ? loadResult.error : null;
    const handoff = navigationType === "PUSH" && reloadVersion === 0
        ? (state as { bankStatementConversion?: BankStatementConversion } | null)?.bankStatementConversion ?? null
        : null;

    useEffect(() => {
        if (routeStatementNumber === null) return;
        const controller = new AbortController();
        void fetchBankStatement(routeStatementNumber, controller.signal)
            .then((statement) => {
                if (controller.signal.aborted) return;
                if (handoff && statement.statementDate?.slice(0, 10) !== handoff.serviceDate) {
                    throw new Error("This bank statement’s date changed. Return to the invoice and convert it again.");
                }
                const draft: BankStatementDraft = {
                    statementNumber: String(statement.statementNumber ?? ""),
                    statementDate: fromApiDate(statement.statementDate),
                    bankAccount: statement.bankAccount ?? "",
                    entries: statement.entries,
                };
                setStatementId(statement.id);
                applyLoadedDraft(draft, handoff);
                finishNavigation();
                setLoadResult({ requestKey, error: null });
                if (pendingRevertRef.current) {
                    pendingRevertRef.current = false;
                    toast.add({
                        title: "Bank statement reverted",
                        description: `Statement ${statement.statementNumber} was restored to its last saved version.`,
                        type: "success",
                    });
                }
            })
            .catch((requestError: unknown) => {
                if (controller.signal.aborted || wasAborted(requestError)) return;
                pendingRevertRef.current = false;
                setLoadResult({
                    requestKey,
                    error: errorMessage(requestError, "Loading bank statement failed"),
                });
            });
        return () => controller.abort();
    }, [handoff, requestKey, routeStatementNumber]);

    useEffect(() => {
        if (routeStatementNumber !== null) return;
        finishNavigation();
        const initialDraft = emptyBankStatementDraft();
        if (handoff) initialDraft.statementDate = dateFromSearchValue(handoff.serviceDate);
        setStatementId(null);
        applyLoadedDraft(initialDraft, handoff);
        setRequestErrors({});
        const controller = new AbortController();
        void fetchLatestBankStatementNumber(controller.signal)
            .then((latest) => {
                if (controller.signal.aborted) return;
                setLoadedCleanField("statementNumber", String((latest ?? 0) + 1));
            })
            .catch((requestError: unknown) => {
                if (!controller.signal.aborted && !wasAborted(requestError)) {
                    setRequestErrors({
                        nextStatementNumber: errorMessage(
                            requestError,
                            "Loading next bank statement number failed",
                        ),
                    });
                }
            });
        return () => controller.abort();
    }, [handoff, routeStatementNumber]);

    const reload = () => {
        pendingRevertRef.current = true;
        setReloadVersion((version) => version + 1);
    };

    return {
        statementId,
        isLoading,
        error,
        requestErrors,
        reload,
        reloadAfterSave: () => setReloadVersion((version) => version + 1),
    };
}
