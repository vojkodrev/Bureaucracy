import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useConversionState } from "@/hooks/useConversionState";
import { toast } from "@/lib/toast";
import {
    fetchInventoryItem,
    fetchNextInventoryItemCode,
} from "../inventory-item-api";
import {
    inventoryItemDraft,
    type InventoryItemDraft,
} from "./useInventoryItemDraft";

type Options = {
    routeInventoryItemCode?: string;
    replaceDraft: (draft: InventoryItemDraft) => void;
    markClean: (draft: InventoryItemDraft) => void;
    disallowNavigation: () => void;
};

const wasAborted = (error: unknown) =>
    error instanceof DOMException && error.name === "AbortError";

export function useInventoryItemLoader({
    routeInventoryItemCode,
    replaceDraft,
    markClean,
    disallowNavigation,
}: Options) {
    const productConversion = useConversionState<{
        productConversion?: Pick<InventoryItemDraft, "name" | "unit">;
    }>()?.productConversion;
    const preserveDuplicateRef = useRef(false);
    const announcedProductDraft = useRef(false);
    const [itemId, setItemId] = useState<number | null>(null);
    const [reloadVersion, setReloadVersion] = useState(0);
    const replaceLoadedDraft = useEffectEvent(replaceDraft);
    const markLoadedDraftClean = useEffectEvent(markClean);
    const finishNavigation = useEffectEvent(disallowNavigation);
    const requestKey = `${routeInventoryItemCode ?? ""}:${reloadVersion}`;
    const [loadResult, setLoadResult] = useState({
        requestKey: "__initial__",
        error: null as string | null,
    });
    const isLoading = Boolean(routeInventoryItemCode) &&
        loadResult.requestKey !== requestKey;
    const error = loadResult.requestKey === requestKey
        ? loadResult.error
        : null;

    useEffect(() => {
        if (!routeInventoryItemCode) return;
        const controller = new AbortController();
        void fetchInventoryItem(routeInventoryItemCode, controller.signal)
            .then((item) => {
                const loadedDraft = inventoryItemDraft(item);
                setItemId(item.id);
                replaceLoadedDraft(loadedDraft);
                markLoadedDraftClean(loadedDraft);
                finishNavigation();
                setLoadResult({ requestKey, error: null });
            })
            .catch((requestError: unknown) => {
                if (wasAborted(requestError)) return;
                setLoadResult({
                    requestKey,
                    error: requestError instanceof Error
                        ? requestError.message
                        : "Loading inventory item failed",
                });
            });
        return () => controller.abort();
    }, [requestKey, routeInventoryItemCode]);

    useEffect(() => {
        if (routeInventoryItemCode) return;
        if (preserveDuplicateRef.current) {
            preserveDuplicateRef.current = false;
            finishNavigation();
            setLoadResult({ requestKey, error: null });
            return;
        }
        const emptyDraft = inventoryItemDraft();
        const { name = "", unit = "" } = productConversion ?? {};
        const handoffDraft = {
            ...emptyDraft,
            name,
            unit,
        };
        setItemId(null);
        replaceLoadedDraft(handoffDraft);
        markLoadedDraftClean(emptyDraft);
        finishNavigation();
        setLoadResult({ requestKey, error: null });

        const controller = new AbortController();
        void fetchNextInventoryItemCode(controller.signal)
            .then((inventoryItemCode) => {
                if (controller.signal.aborted) return;
                const codeOnlyDraft = { ...emptyDraft, inventoryItemCode };
                const initialDraft = {
                    ...handoffDraft,
                    inventoryItemCode,
                };
                replaceLoadedDraft(initialDraft);
                markLoadedDraftClean(
                    name || unit ? codeOnlyDraft : initialDraft,
                );
                if ((name || unit) &&
                    !announcedProductDraft.current) {
                    announcedProductDraft.current = true;
                    toast.add({
                        title: "Inventory item draft created",
                        description:
                            `Inventory item code ${inventoryItemCode} has been assigned. ` +
                            "Review the inventory item and save it when ready.",
                        type: "info",
                    });
                }
            })
            .catch((requestError: unknown) => {
                if (!wasAborted(requestError)) console.error(requestError);
            });
        return () => controller.abort();
    }, [productConversion, requestKey, routeInventoryItemCode]);

    return {
        itemId,
        setItemId,
        isLoading,
        error,
        reload: () => setReloadVersion((version) => version + 1),
        reloadAfterSave: () => setReloadVersion((version) => version + 1),
        preserveDuplicateDraft: () => {
            preserveDuplicateRef.current = true;
        },
    };
}
