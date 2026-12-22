type Save = {
    canSave: boolean
    saveCustomer: () => Promise<void>
}

type Deletion = {
    dialogOpen: boolean
    isDeleting: boolean
}

export function useCustomerSaveAction(save: Save, deletion: Deletion) {
    const canSave = save.canSave && !deletion.dialogOpen && !deletion.isDeleting

    function requestSave() {
        if (canSave) void save.saveCustomer()
    }

    return { canSave, requestSave }
}
