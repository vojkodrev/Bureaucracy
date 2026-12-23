import { useNavigate, useParams } from "react-router-dom";
import RecordNavigationLinks from "@/components/RecordNavigationLinks";
import BankStatementErrors from "./BankStatementErrors";
import BankStatementGeneralInformation from "./BankStatementGeneralInformation";
import BankStatementMenu from "./BankStatementMenu";
import BankStatementNumberAlert from "./BankStatementNumberAlert";
import BankStatementSummary from "./BankStatementSummary";
import StatementTransactions from "./StatementTransactions";
import UnsavedBankStatementAlerts from "./UnsavedBankStatementAlerts";
import { useBankStatementDraft } from "./hooks/useBankStatementDraft";
import { useBankStatementDateNavigation } from "./hooks/useBankStatementDateNavigation";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";
import { useBankStatementLoader } from "./hooks/useBankStatementLoader";
import { useBankStatementRevert } from "./hooks/useBankStatementRevert";
import { useBankStatementSave } from "./hooks/useBankStatementSave";
import { useUnsavedBankStatementGuard } from "./hooks/useUnsavedBankStatementGuard";

function BankStatementPage() {
    const { statementNumber: routeStatementNumberParam } = useParams();
    const routeStatementNumber = routeStatementNumberParam
        ? Number(routeStatementNumberParam)
        : null;
    const navigate = useNavigate();
    const draftState = useBankStatementDraft();
    const { draft, setDraft, setField } = draftState;
    const guard = useUnsavedBankStatementGuard(draftState.hasUnsavedChanges);
    const loader = useBankStatementLoader({
        routeStatementNumber,
        replaceDraft: setDraft,
        markClean: draftState.markClean,
        setCleanField: draftState.setCleanField,
        disallowNavigation: guard.disallowNavigation,
    });
    const navigation = useBankStatementDateNavigation(
        loader.isLoading || loader.error ? undefined : draft.statementDate,
        routeStatementNumber,
    );
    const save = useBankStatementSave({
        statementId: loader.statementId,
        draft,
        routeStatementNumber,
        isLoading: loader.isLoading,
        loadError: loader.error,
        navigate,
        markClean: draftState.markClean,
        allowNavigation: guard.allowNavigation,
        reloadAfterSave: loader.reloadAfterSave,
    });
    const revert = useBankStatementRevert({
        routeStatementNumber,
        hasUnsavedChanges: draftState.hasUnsavedChanges,
        isLoading: loader.isLoading,
        isSaving: save.isSaving,
        clearSaveError: () => save.setSaveError(null),
        reload: loader.reload,
    });
    useKeyboardShortcuts({ onSave: save.requestSave });

    return (
        <div className="max-w-7xl p-4">
            <BankStatementErrors
                loadError={loader.error}
                navigationError={navigation.error}
                nextNumberError={loader.requestErrors.nextStatementNumber ?? null}
                latestNumberError={save.latestNumberError}
                saveError={save.saveError}
            />
            <div className="max-w-5xl">
                <div className="mb-6 flex items-center gap-2">
                    <BankStatementMenu
                        canSave={save.canSave && !save.isSaving}
                        canRevert={revert.canRevert}
                        isSaving={save.isSaving}
                        onSave={() => { void save.requestSave(); }}
                        onRevert={revert.requestRevert}
                    />
                    <RecordNavigationLinks
                        recordName="day"
                        previousPath={navigation.previousPath}
                        nextPath={navigation.nextPath}
                    />
                </div>
                <BankStatementGeneralInformation
                    statementNumber={draft.statementNumber}
                    statementDate={draft.statementDate}
                    bankAccount={draft.bankAccount}
                    selectDefaultAccount={routeStatementNumber === null}
                    onStatementNumberChange={(value) => setField("statementNumber", value)}
                    onStatementDateChange={(value) => setField("statementDate", value)}
                    onBankAccountChange={(value) => setField("bankAccount", value)}
                    onDefaultBankAccountChange={(value) =>
                        draftState.setCleanField("bankAccount", value)}
                />
            </div>
            <StatementTransactions
                entries={draft.entries}
                isLoading={loader.isLoading}
                statementDate={draft.statementDate}
                onChange={draftState.setEntries}
            />
            <BankStatementSummary entries={draft.entries} />
            <UnsavedBankStatementAlerts
                isNavigationBlocked={guard.blocker.state === "blocked"}
                isConfirmingRevert={revert.confirmingRevert}
                onCancelNavigation={() => {
                    if (guard.blocker.state === "blocked") guard.blocker.reset();
                }}
                onDiscardAndNavigate={guard.discardAndNavigate}
                onConfirmingRevertChange={revert.setConfirmingRevert}
                onDiscardAndRevert={revert.performRevert}
            />
            <BankStatementNumberAlert
                warning={save.numberWarning}
                onOpenChange={(open) => {
                    if (!open) save.setNumberWarning(null);
                }}
                onConfirm={() => { void save.confirmSave(); }}
            />
        </div>
    );
}

export default BankStatementPage;
