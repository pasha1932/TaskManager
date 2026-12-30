import { Suspense } from "react";
import { AcceptInvite } from "./accept-invite";

export const metadata = { title: 'Invitation' };

export default function InvitePage({ params }: PageProps<'/invite/[token]'>) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 p-4">
      <div className="w-full max-w-100 rounded-xl bg-white p-8 shadow">
        <h1 className="mb-4 text-xl font-semibold">You&apos;ve been invited</h1>
        {/* with cacheComponents the token is request data, so it is awaited inside Suspense */}
        <Suspense fallback={<p className="text-gray-500">Loading…</p>}>
          <InviteContent params={params} />
        </Suspense>
      </div>
    </div>
  );
}

async function InviteContent({ params }: { params: PageProps<'/invite/[token]'>['params'] }) {
  const { token } = await params;
  return <AcceptInvite token={token} />;
}
