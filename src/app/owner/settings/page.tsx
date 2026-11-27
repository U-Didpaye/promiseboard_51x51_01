import { requireStaffRole } from "@/lib/auth/session";
import { SettingsForm } from "@/components/owner/settings-form";
import {
  isEmailProviderConfigured,
  isSmsProviderConfigured,
} from "@/lib/notifications/providers";

export default async function OwnerSettingsPage() {
  const ctx = await requireStaffRole("owner");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Shop Settings</h1>
        <p className="text-sm text-pb-muted">
          Manage shop details, integration status, and retention policy
          execution.
        </p>
      </div>

      <SettingsForm
        shop={ctx.shop}
        smsConfigured={isSmsProviderConfigured()}
        emailConfigured={isEmailProviderConfigured()}
      />
    </div>
  );
}
