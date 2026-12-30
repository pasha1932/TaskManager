import Link from "next/link";

export default function NotFound() {
   return (<div className="flex min-h-screen flex-col items-center justify-center gap-4">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <Link href="/workspaces" className="text-blue-600 underline">Go to your workspaces</Link>
    </div>)
}
