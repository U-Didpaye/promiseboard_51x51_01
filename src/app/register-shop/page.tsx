"use client";

import * as React from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Building2, CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { BrandLogo } from "@/components/shared/brand-logo";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { registerShopSchema } from "@/lib/validations/schemas";
import type { z } from "zod";

type RegisterShopValues = z.infer<typeof registerShopSchema>;

const emptySubscribe = () => () => {};

export default function RegisterShopPage() {
  const isHydrated = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [registeredState, setRegisteredState] = React.useState<{
    message: string;
    requiresEmailConfirmation: boolean;
  } | null>(null);

  React.useEffect(() => {
    if (window.location.search) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterShopValues>({
    resolver: zodResolver(registerShopSchema),
  });

  const onSubmit = async (values: RegisterShopValues) => {
    if (isSubmitting || registeredState) return;
    setServerError(null);
    try {
      const res = await fetch("/api/auth/register-shop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = (await res.json()) as {
        error?: string;
        message?: string;
        requiresEmailConfirmation?: boolean;
      };

      if (!res.ok) {
        setServerError(data.error || "Shop registration failed");
        return;
      }

      const msg = data.message || "Shop registered successfully.";
      toast.success(msg);
      setRegisteredState({
        message: msg,
        requiresEmailConfirmation: Boolean(data.requiresEmailConfirmation),
      });
    } catch {
      setServerError("Network error while registering shop.");
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-pb-bg">
      <header className="border-b border-pb-border bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <BrandLogo href="/" />
          <Link
            href="/login"
            className="text-sm font-medium text-pb-primary hover:underline"
          >
            Already registered? Sign in
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10">
        {registeredState ? (
          <Card className="w-full max-w-md border-pb-primary/40">
            <CardHeader className="space-y-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-pb-light-green text-pb-primary">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <CardTitle className="text-xl">Shop Workspace Created</CardTitle>
              <CardDescription>{registeredState.message}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {registeredState.requiresEmailConfirmation ? (
                <p className="rounded-lg border border-pb-border bg-pb-light-green/50 p-3 text-sm text-pb-dark">
                  Check your inbox to confirm your email address before signing
                  in.
                </p>
              ) : null}
              <Link
                href="/login"
                className={cn(buttonVariants(), "w-full")}
              >
                Continue to Sign In
              </Link>
            </CardContent>
          </Card>
        ) : (
          <Card className="w-full max-w-xl">
            <CardHeader className="space-y-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-pb-light-green text-pb-primary">
                <Building2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <CardTitle className="text-xl">Register Your Repair Shop</CardTitle>
              <CardDescription>
                Create a new shop workspace and its primary Owner account.
                Default currency is INR (₹).
              </CardDescription>
            </CardHeader>

            <CardContent>
              <form
                method="post"
                onSubmit={handleSubmit(onSubmit)}
                noValidate
                className="space-y-5"
              >
                {serverError ? (
                  <div
                    role="alert"
                    className="rounded-lg border border-pb-error/30 bg-[#fdf0f0] px-3.5 py-2.5 text-sm text-[#a32b2b]"
                  >
                    {serverError}
                  </div>
                ) : null}

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="shopName">Shop Name</Label>
                    <Input
                      id="shopName"
                      placeholder="Apex Care Electronics"
                      {...register("shopName")}
                    />
                    {errors.shopName ? (
                      <p className="text-xs text-pb-error">
                        {errors.shopName.message}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="shopPhone">Shop Contact Phone</Label>
                    <Input
                      id="shopPhone"
                      type="tel"
                      placeholder="+91 98765 43210"
                      {...register("shopPhone")}
                    />
                    {errors.shopPhone ? (
                      <p className="text-xs text-pb-error">
                        {errors.shopPhone.message}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="shopAddress">Shop Address (Optional)</Label>
                  <Textarea
                    id="shopAddress"
                    rows={2}
                    placeholder="Shop 12, MG Road, Pune"
                    {...register("shopAddress")}
                  />
                </div>

                <div className="border-t border-pb-border pt-4 grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="ownerName">Owner Full Name</Label>
                    <Input
                      id="ownerName"
                      placeholder="Ujwal Didpaye"
                      {...register("ownerName")}
                    />
                    {errors.ownerName ? (
                      <p className="text-xs text-pb-error">
                        {errors.ownerName.message}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="mobileNumber">Owner Mobile Number</Label>
                    <Input
                      id="mobileNumber"
                      type="tel"
                      placeholder="+91 98765 43210"
                      {...register("mobileNumber")}
                    />
                    {errors.mobileNumber ? (
                      <p className="text-xs text-pb-error">
                        {errors.mobileNumber.message}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="email">Owner Email</Label>
                    <Input
                      id="email"
                      type="email"
                      autoComplete="email"
                      placeholder="owner@repairshop.in"
                      {...register("email")}
                    />
                    {errors.email ? (
                      <p className="text-xs text-pb-error">
                        {errors.email.message}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="password">Password</Label>
                    <Input
                      id="password"
                      type="password"
                      autoComplete="new-password"
                      placeholder="Minimum 8 characters"
                      {...register("password")}
                    />
                    {errors.password ? (
                      <p className="text-xs text-pb-error">
                        {errors.password.message}
                      </p>
                    ) : null}
                  </div>
                </div>

                <Button
                  type={isHydrated ? "submit" : "button"}
                  className="w-full"
                  disabled={!isHydrated || isSubmitting}
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Creating Shop...
                    </>
                  ) : (
                    "Create Shop & Owner Account"
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}
