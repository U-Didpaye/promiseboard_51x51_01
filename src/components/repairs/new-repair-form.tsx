"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Copy, Loader2, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { createRepairSchema } from "@/lib/validations/schemas";
import {
  DEVICE_CATEGORIES,
  DEVICE_CATEGORY_LABELS,
} from "@/lib/constants";
import type { z } from "zod";
import type { TechnicianOption } from "@/components/repairs/repair-actions-panel";

type CreateRepairValues = z.infer<typeof createRepairSchema>;

export function NewRepairForm({
  shopName,
  technicians,
}: {
  shopName: string;
  technicians: TechnicianOption[];
}) {
  const router = useRouter();
  const [createdResult, setCreatedResult] = React.useState<{
    jobId: string;
    jobCode: string;
    trackingUrl: string;
    accessPin: string;
    customerPhone: string;
  } | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CreateRepairValues>({
    resolver: zodResolver(createRepairSchema),
    defaultValues: {
      deviceCategory: "laptop",
      priority: "normal",
    },
  });

  const onSubmit = async (values: CreateRepairValues) => {
    try {
      const res = await fetch("/api/repairs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = (await res.json()) as {
        error?: string;
        job?: { id: string; job_code: string };
        trackingUrl?: string;
        accessPin?: string;
      };
      if (!res.ok || !data.job || !data.trackingUrl || !data.accessPin) {
        toast.error(data.error || "Failed to register repair");
        return;
      }
      toast.success(`Repair ${data.job.job_code} registered`);
      setCreatedResult({
        jobId: data.job.id,
        jobCode: data.job.job_code,
        trackingUrl: data.trackingUrl,
        accessPin: data.accessPin,
        customerPhone: values.customerPhone,
      });
    } catch {
      toast.error("Network error registering repair");
    }
  };

  if (createdResult) {
    const digits = createdResult.customerPhone.replace(/\D/g, "");
    const waPhone = digits.length === 10 ? `91${digits}` : digits;
    const waLinkText = `Hello from ${shopName}. Your repair ticket ${createdResult.jobCode} has been logged. Track live updates here: ${createdResult.trackingUrl}`;
    const waPinText = `Hello from ${shopName}. Your 6-digit PromiseBoard access PIN for ${createdResult.jobCode} is: ${createdResult.accessPin}`;
    const waLinkUrl = `https://wa.me/${waPhone}?text=${encodeURIComponent(waLinkText)}`;
    const waPinUrl = `https://wa.me/${waPhone}?text=${encodeURIComponent(waPinText)}`;

    return (
      <Card className="border-pb-primary/40">
        <CardHeader>
          <div className="flex items-center gap-2 text-pb-primary">
            <CheckCircle2 className="h-6 w-6" />
            <CardTitle className="text-xl">
              Repair Registered: {createdResult.jobCode}
            </CardTitle>
          </div>
          <CardDescription>
            Shown once — share the tracking link and 6-digit access PIN
            separately with the customer.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-pb-muted">Tracking Link</p>
            <div className="rounded-lg border border-pb-border bg-pb-bg p-3.5 font-mono text-xs break-all text-pb-text">
              {createdResult.trackingUrl}
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-medium text-pb-muted">
              6-Digit Access PIN (shown once)
            </p>
            <div className="inline-flex items-center rounded-lg border border-pb-primary/30 bg-pb-light-green/50 px-4 py-2 font-mono text-xl font-semibold tracking-[0.25em] text-pb-dark">
              {createdResult.accessPin}
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Button
              variant="outline"
              onClick={async () => {
                await navigator.clipboard.writeText(createdResult.trackingUrl);
                toast.success("Tracking link copied");
              }}
            >
              <Copy className="h-4 w-4" />
              Copy Link
            </Button>

            <Button
              variant="outline"
              onClick={async () => {
                await navigator.clipboard.writeText(createdResult.accessPin);
                toast.success("Access PIN copied");
              }}
            >
              <Copy className="h-4 w-4" />
              Copy PIN
            </Button>

            <a
              href={waLinkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: "secondary" })}
            >
              <MessageCircle className="h-4 w-4" />
              WhatsApp Link
            </a>

            <a
              href={waPinUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: "secondary" })}
            >
              <MessageCircle className="h-4 w-4" />
              WhatsApp PIN
            </a>

            <Button
              onClick={() => router.push(`/owner/repairs/${createdResult.jobId}`)}
            >
              Open Repair Workspace
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Customer Information</CardTitle>
          <CardDescription>
            The registered mobile number is used for OTP verification on the
            customer tracking link.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="customerName">Full Name</Label>
            <Input
              id="customerName"
              placeholder="Aarav Sharma"
              {...register("customerName")}
            />
            {errors.customerName ? (
              <p className="text-xs text-pb-error">
                {errors.customerName.message}
              </p>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="customerPhone">Registered Mobile Number</Label>
            <Input
              id="customerPhone"
              type="tel"
              placeholder="+91 98765 43210"
              {...register("customerPhone")}
            />
            {errors.customerPhone ? (
              <p className="text-xs text-pb-error">
                {errors.customerPhone.message}
              </p>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="customerEmail">Email (Optional)</Label>
            <Input
              id="customerEmail"
              type="email"
              placeholder="aarav@example.com"
              {...register("customerEmail")}
            />
            {errors.customerEmail ? (
              <p className="text-xs text-pb-error">
                {errors.customerEmail.message}
              </p>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Device &amp; Intake Details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="deviceCategory">Category</Label>
              <Select id="deviceCategory" {...register("deviceCategory")}>
                {DEVICE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {DEVICE_CATEGORY_LABELS[c]}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="deviceBrand">Brand</Label>
              <Input
                id="deviceBrand"
                placeholder="Apple / Dell / Samsung"
                {...register("deviceBrand")}
              />
              {errors.deviceBrand ? (
                <p className="text-xs text-pb-error">
                  {errors.deviceBrand.message}
                </p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="deviceModel">Model</Label>
              <Input
                id="deviceModel"
                placeholder="MacBook Pro 14 M2"
                {...register("deviceModel")}
              />
              {errors.deviceModel ? (
                <p className="text-xs text-pb-error">
                  {errors.deviceModel.message}
                </p>
              ) : null}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="serialOrImei">Serial Number / IMEI (Optional)</Label>
              <Input
                id="serialOrImei"
                placeholder="C02X..."
                {...register("serialOrImei")}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="conditionNotes">Physical Condition</Label>
              <Input
                id="conditionNotes"
                placeholder="Minor scratches on lid"
                {...register("conditionNotes")}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="accessoriesReceived">Accessories Received</Label>
              <Input
                id="accessoriesReceived"
                placeholder="67W USB-C charger & sleeve"
                {...register("accessoriesReceived")}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reportedProblem">Reported Problem</Label>
            <Textarea
              id="reportedProblem"
              rows={3}
              placeholder="No display output on internal screen; external HDMI works intermittently."
              {...register("reportedProblem")}
            />
            {errors.reportedProblem ? (
              <p className="text-xs text-pb-error">
                {errors.reportedProblem.message}
              </p>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Assignment &amp; SLA</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="priority">Priority</Label>
            <Select id="priority" {...register("priority")}>
              <option value="normal">Normal</option>
              <option value="urgent">Urgent</option>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="assignedTechnicianId">
              Assign Technician (Optional)
            </Label>
            <Select
              id="assignedTechnicianId"
              {...register("assignedTechnicianId")}
            >
              <option value="">Unassigned (assign later)</option>
              {technicians.map((t) => (
                <option key={t.userId} value={t.userId}>
                  {t.name} ({t.specialization})
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="expectedCompletionAt">
              Expected Completion Date
            </Label>
            <Input
              id="expectedCompletionAt"
              type="date"
              {...register("expectedCompletionAt")}
            />
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" size="lg" disabled={isSubmitting}>
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Registering Repair...
            </>
          ) : (
            "Register Repair & Generate Tracking Link"
          )}
        </Button>
      </div>
    </form>
  );
}
