import UnsavedCustomerAlert from './UnsavedCustomerAlert'

type Dialog = {
    open: boolean
    onOpenChange: (open: boolean) => void
    onDiscard: () => void
}

type Props = {
    navigation: Dialog
    revert: Dialog
    duplicate: Dialog
}

export default function UnsavedCustomerAlerts({ navigation, revert, duplicate }: Props) {
    return (
        <>
            <UnsavedCustomerAlert {...navigation} />
            <UnsavedCustomerAlert {...revert} actionLabel="Discard and revert" />
            <UnsavedCustomerAlert
                {...duplicate}
                title="Duplicate with unsaved changes?"
                description="Your changes have not been saved to the original customer. The new duplicate will be created from the values currently shown."
                actionLabel="Duplicate anyway"
                actionVariant="default"
            />
        </>
    )
}
