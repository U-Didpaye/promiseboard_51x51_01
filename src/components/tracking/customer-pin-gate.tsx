"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Loader2, Lock, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function CustomerPinGate({
  token,
  shopName,
  shopPhone,
}: {
  token: string;
  shopName: string;
  shopPhone: string;
}) {
  const router = useRouter();
  const [phone, setPhone] = React.useState("");
  const [pin, setPin] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/track/${token}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, pin }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(
          data.error ||
            "Unable to verify access. Check your registered mobile number and 6-digit access PIN."
        );
        return;
      }
      toast.success("Access verified. Loading your repair status...");
      router.refresh();
    } catch {
      setError("Network error while verifying access.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="w-full max-w-md mx-auto">
      <CardHeader className="space-y-2">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-pb-light-green text-pb-primary">
          <Lock className="h-5 w-5" aria-hidden="true" />
        </div>
        <CardTitle className="text-xl">Verify Your Repair Access</CardTitle>
        <CardDescription>
          Enter the registered mobile number and the 6-digit access PIN provided
          by <strong>{shopName}</strong>.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {error ? (
          <div
            role="alert"
            className="rounded-lg border border-pb-error/30 bg-[#fdf0f0] px-3.5 py-2.5 text-sm text-[#a32b2b]"
          >
            {error}
          </div>
        ) : null}

        <form onSubmit={handleVerify} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="phone">Registered Mobile Number</Label>
            <div className="relative">
              <Smartphone className="absolute left-3 top-3 h-4 w-4 text-pb-muted" />
              <Input
                id="phone"
                type="tel"
                required
                className="pl-9"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pin">6-Digit Access PIN</Label>
            <div className="relative">
              <KeyRound className="absolute left-3 top-3 h-4 w-4 text-pb-muted" />
              <Input
                id="pin"
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                className="pl-9 font-mono text-base tracking-[0.25em]"
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
                placeholder="000000"
              />
            </div>
          </div>

          <Button type="submit" className="w-full h-11" disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Verifying...
              </>
            ) : (
              "View Repair Status"
            )}
          </Button>
        </form>

        <p className="text-center text-xs text-pb-muted pt-2 border-t border-pb-border">
          Lost your access PIN? Contact {shopName} at{" "}
          <span className="font-medium text-pb-text tabular-nums">
            {shopPhone}
          </span>
        </p>
      </CardContent>
    </Card>
  );
}
