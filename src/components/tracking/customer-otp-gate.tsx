"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Lock, Smartphone } from "lucide-react";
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

export function CustomerOtpGate({
  token,
  shopName,
  shopPhone,
}: {
  token: string;
  shopName: string;
  shopPhone: string;
}) {
  const router = useRouter();
  const [step, setStep] = React.useState<"phone" | "otp">("phone");
  const [phone, setPhone] = React.useState("");
  const [otp, setOtp] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [cooldown, setCooldown] = React.useState(0);

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/track/${token}/otp/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      });
      const data = (await res.json()) as {
        error?: string;
        cooldownSeconds?: number;
      };
      if (!res.ok) {
        setError(data.error || "Could not send verification code.");
        return;
      }
      setCooldown(data.cooldownSeconds ?? 60);
      setStep("otp");
      toast.success("Verification code sent to your mobile number.");
    } catch {
      setError("Network error while requesting verification code.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/track/${token}/otp/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, otp }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Invalid or expired code.");
        return;
      }
      toast.success("Verified! Loading your repair status...");
      router.refresh();
    } catch {
      setError("Network error while verifying code.");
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
          <strong>{shopName}</strong> protects your repair details with mobile
          OTP verification.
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

        {step === "phone" ? (
          <form onSubmit={handleSendOtp} className="space-y-4">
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
            <Button type="submit" className="w-full h-11" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Sending Code...
                </>
              ) : (
                "Send Verification Code"
              )}
            </Button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="otp">6-Digit Verification Code</Label>
              <Input
                id="otp"
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                className="text-center font-mono text-lg tracking-[0.3em]"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                placeholder="000000"
              />
            </div>

            <Button type="submit" className="w-full h-11" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Verifying...
                </>
              ) : (
                "Verify & View Repair"
              )}
            </Button>

            <div className="flex items-center justify-between text-xs text-pb-muted pt-1">
              <button
                type="button"
                onClick={() => setStep("phone")}
                className="text-pb-primary hover:underline cursor-pointer"
              >
                Change number
              </button>
              <button
                type="button"
                disabled={cooldown > 0 || loading}
                onClick={handleSendOtp}
                className="text-pb-primary hover:underline disabled:opacity-50 cursor-pointer"
              >
                {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
              </button>
            </div>
          </form>
        )}

        <p className="text-center text-xs text-pb-muted pt-2 border-t border-pb-border">
          Need help? Contact {shopName} at{" "}
          <span className="font-medium text-pb-text tabular-nums">
            {shopPhone}
          </span>
        </p>
      </CardContent>
    </Card>
  );
}
