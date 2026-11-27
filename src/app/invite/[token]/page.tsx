import Link from "next/link";
import { BrandLogo } from "@/components/shared/brand-logo";
import { AcceptInviteForm } from "@/components/auth/accept-invite-form";

export default async function AcceptInvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  return (
    <div className="min-h-screen flex flex-col bg-pb-bg">
      <header className="border-b border-pb-border bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <BrandLogo href="/" />
          <Link
            href="/login"
            className="text-sm font-medium text-pb-primary hover:underline"
          >
            Staff Sign In
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <AcceptInviteForm token={token} />
      </main>
    </div>
  );
}
