import { Suspense } from "react";
import { RedirectIfAuthenticated } from "@/components/auth/redirect-if-authenticated";

export default function AuthLayout({ children }: LayoutProps<'/'>) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 p-4">
      <div className="w-full max-w-100 rounded-xl bg-white p-8 shadow">
        <p className="mb-6 text-center text-xl font-semibold">TaskFlow</p>
        {/* Suspense: with cacheComponents, useSearchParams must be inside a boundary or the build fails */}
        <Suspense fallback={null}>
          <RedirectIfAuthenticated>{children}</RedirectIfAuthenticated>
        </Suspense>
      </div>
    </div>
  );
}
