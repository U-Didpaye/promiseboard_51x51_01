import { requireStaffRole } from "@/lib/auth/session";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SPECIALIZATION_LABELS } from "@/lib/constants";

export default async function TechnicianProfilePage() {
  const ctx = await requireStaffRole("technician");

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">My Profile</h1>
        <p className="text-sm text-pb-muted">
          Your technician membership and specialization details.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{ctx.profile.full_name}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex justify-between py-2 border-b border-pb-border">
            <span className="text-pb-muted">Shop</span>
            <span className="font-medium">{ctx.shop.name}</span>
          </div>
          <div className="flex justify-between py-2 border-b border-pb-border">
            <span className="text-pb-muted">Email</span>
            <span className="font-medium">{ctx.profile.email}</span>
          </div>
          <div className="flex justify-between py-2 border-b border-pb-border">
            <span className="text-pb-muted">Phone</span>
            <span className="font-medium tabular-nums">
              {ctx.profile.phone || "—"}
            </span>
          </div>
          <div className="flex justify-between py-2">
            <span className="text-pb-muted">Specialization</span>
            <Badge variant="success">
              {SPECIALIZATION_LABELS[ctx.membership.specialization]}
            </Badge>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
