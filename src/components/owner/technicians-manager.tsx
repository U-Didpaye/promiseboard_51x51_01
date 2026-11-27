"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Copy, Loader2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  SPECIALIZATIONS,
  SPECIALIZATION_LABELS,
  type Specialization,
} from "@/lib/constants";
import { formatDate } from "@/lib/utils";

export interface TechnicianRow {
  memberId: string;
  userId: string;
  name: string;
  email: string;
  phone: string | null;
  specialization: Specialization;
  isActive: boolean;
  activeJobsCount: number;
}

export interface PendingInviteRow {
  id: string;
  name: string;
  email: string;
  specialization: Specialization;
  expiresAt: string;
}

export function TechniciansManager({
  technicians,
  pendingInvites,
}: {
  technicians: TechnicianRow[];
  pendingInvites: PendingInviteRow[];
}) {
  const router = useRouter();
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [specialization, setSpecialization] =
    React.useState<Specialization>("multiple");
  const [inviting, setInviting] = React.useState(false);
  const [latestInviteUrl, setLatestInviteUrl] = React.useState<string | null>(
    null
  );
  const [togglingId, setTogglingId] = React.useState<string | null>(null);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviting(true);
    setLatestInviteUrl(null);
    try {
      const res = await fetch("/api/owner/technicians/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, phone, specialization }),
      });
      const data = (await res.json()) as {
        error?: string;
        inviteUrl?: string;
        emailStatus?: string;
      };
      if (!res.ok) {
        toast.error(data.error || "Could not create invitation");
        return;
      }
      setLatestInviteUrl(data.inviteUrl ?? null);
      toast.success(
        data.emailStatus === "sent"
          ? "Invitation email sent"
          : "Invitation created (copy link below to share)"
      );
      setName("");
      setEmail("");
      setPhone("");
      router.refresh();
    } catch {
      toast.error("Network error sending invitation");
    } finally {
      setInviting(false);
    }
  };

  const toggleActive = async (memberId: string, currentActive: boolean) => {
    setTogglingId(memberId);
    try {
      const res = await fetch(`/api/owner/technicians/${memberId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: !currentActive }),
      });
      if (!res.ok) {
        toast.error("Could not update technician status");
        return;
      }
      toast.success(
        currentActive ? "Technician deactivated" : "Technician activated"
      );
      router.refresh();
    } catch {
      toast.error("Network error");
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Invite Form */}
      <Card className="lg:col-span-5 h-fit">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-pb-primary" />
            Invite Technician
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleInvite} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="techName">Full Name</Label>
              <Input
                id="techName"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Rohan Verma"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="techEmail">Email Address</Label>
              <Input
                id="techEmail"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="rohan@repairshop.in"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="techPhone">Phone (Optional)</Label>
                <Input
                  id="techPhone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98..."
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="techSpec">Specialization</Label>
                <Select
                  id="techSpec"
                  value={specialization}
                  onChange={(e) =>
                    setSpecialization(e.target.value as Specialization)
                  }
                >
                  {SPECIALIZATIONS.map((s) => (
                    <option key={s} value={s}>
                      {SPECIALIZATION_LABELS[s]}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <Button type="submit" className="w-full" disabled={inviting}>
              {inviting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Creating Invite...
                </>
              ) : (
                "Create One-Time Invitation"
              )}
            </Button>
          </form>

          {latestInviteUrl ? (
            <div className="rounded-lg border border-pb-primary/30 bg-pb-light-green/50 p-3 space-y-2">
              <p className="text-xs font-semibold text-pb-dark">
                Shareable One-Time Invite Link (48h expiry)
              </p>
              <p className="font-mono text-[11px] break-all text-pb-text">
                {latestInviteUrl}
              </p>
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  await navigator.clipboard.writeText(latestInviteUrl);
                  toast.success("Invite link copied");
                }}
              >
                <Copy className="h-3.5 w-3.5" />
                Copy Link
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Team List & Pending Invites */}
      <div className="space-y-6 lg:col-span-7">
        <Card>
          <CardHeader>
            <CardTitle>Technicians ({technicians.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {technicians.length === 0 ? (
              <p className="text-sm text-pb-muted">
                No technicians have joined yet. Send an invitation to add your
                first technician.
              </p>
            ) : (
              <div className="divide-y divide-pb-border">
                {technicians.map((t) => (
                  <div
                    key={t.memberId}
                    className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-semibold text-pb-text">{t.name}</p>
                        <Badge variant={t.isActive ? "success" : "muted"}>
                          {t.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </div>
                      <p className="text-xs text-pb-muted mt-0.5">
                        {t.email} · {SPECIALIZATION_LABELS[t.specialization]} ·{" "}
                        {t.activeJobsCount} active jobs
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={togglingId === t.memberId}
                      onClick={() => toggleActive(t.memberId, t.isActive)}
                    >
                      {t.isActive ? "Deactivate" : "Reactivate"}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Pending Invitations ({pendingInvites.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {pendingInvites.length === 0 ? (
              <p className="text-sm text-pb-muted">No pending invitations.</p>
            ) : (
              <div className="divide-y divide-pb-border">
                {pendingInvites.map((inv) => (
                  <div
                    key={inv.id}
                    className="flex items-center justify-between py-3 text-sm"
                  >
                    <div>
                      <p className="font-medium text-pb-text">{inv.name}</p>
                      <p className="text-xs text-pb-muted">
                        {inv.email} · {SPECIALIZATION_LABELS[inv.specialization]}
                      </p>
                    </div>
                    <span className="text-xs text-pb-muted tabular-nums">
                      Expires {formatDate(inv.expiresAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
