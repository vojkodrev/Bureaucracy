import type { ReactNode } from "react";
import { Navigate, Outlet, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { hasBillingAccess, hasStorageAccess, isAdminUser, logout } from "@/lib/auth";
import { ProductPage } from "@/pages";

const accessChecks = {
    admin: isAdminUser,
    billing: hasBillingAccess,
    storage: hasStorageAccess,
};

function AccessDenied() {
    return (
        <main className="space-y-4 p-6">
            <h1 className="text-xl font-semibold">Access denied</h1>
            <p>Your account needs a Bureaucracy role to open this application.</p>
            <Button onClick={() => void logout()}>Sign out</Button>
        </main>
    );
}

export function HomeRedirect({ billingPath = "/invoices/search" }: { billingPath?: string }) {
    if (hasBillingAccess()) return <Navigate to={billingPath} replace />;
    if (hasStorageAccess()) return <Navigate to="/inventory-items/search" replace />;
    return <AccessDenied />;
}

export function RequireRouteAccess({
    access,
    billingRedirect,
    children,
}: {
    access: keyof typeof accessChecks;
    billingRedirect?: string;
    children?: ReactNode;
}) {
    if (!accessChecks[access]()) return <HomeRedirect billingPath={billingRedirect} />;
    return children ?? <Outlet />;
}

export function ProductRoute() {
    const { productCode } = useParams();
    return (
        <RequireRouteAccess access={productCode ? "storage" : "billing"}>
            <ProductPage />
        </RequireRouteAccess>
    );
}
