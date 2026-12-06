import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  FileCheck2,
  Laptop,
  Lock,
  ShieldCheck,
  Smartphone,
  Wrench,
} from "lucide-react";
import { BrandLogo } from "@/components/shared/brand-logo";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col bg-pb-bg text-pb-text">
      <header className="sticky top-0 z-30 border-b border-pb-border bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <BrandLogo href="/" />
          <nav className="flex items-center gap-3">
            <Link
              href="/login"
              className="inline-flex h-9 items-center justify-center rounded-lg px-3.5 text-sm font-medium text-pb-text hover:bg-pb-light-green transition-colors"
            >
              Staff Sign In
            </Link>
            <Link
              href="/register-shop"
              className={buttonVariants({ size: "sm" })}
            >
              Register Shop
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="border-b border-pb-border bg-pb-deep text-white">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:items-center lg:py-24">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-pb-dark/80 px-3 py-1 text-xs font-medium text-pb-lime">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Built for Laptop, Desktop &amp; Mobile Repair Shops
              </div>
              <h1 className="text-3xl font-semibold tracking-tight sm:text-5xl leading-[1.12]">
                Every repair.
                <br />
                <span className="text-pb-lime">One clear update.</span>
              </h1>
              <p className="max-w-xl text-base text-pb-light-green/85 sm:text-lg leading-relaxed">
                PromiseBoard connects repair shop owners, technicians, and
                customers in one structured workflow—from device intake and
                versioned quotations to PIN-protected tracking and 15-day
                post-closure privacy retention.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  href="/register-shop"
                  className={cn(
                    buttonVariants({ size: "lg" }),
                    "bg-pb-secondary hover:bg-pb-primary text-white"
                  )}
                >
                  Create Your Shop
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/login"
                  className={cn(
                    buttonVariants({ size: "lg", variant: "outline" }),
                    "border-white/25 bg-transparent text-white hover:bg-white/10"
                  )}
                >
                  Staff Login
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5">
              <Card className="border-white/10 bg-pb-dark text-white shadow-md">
                <CardContent className="p-6 space-y-5">
                  <div className="flex items-center justify-between border-b border-white/10 pb-4">
                    <div>
                      <p className="text-xs uppercase tracking-wider text-pb-light-green/70">
                        Sample Repair Ticket
                      </p>
                      <p className="mt-1 font-mono text-lg font-semibold text-white">
                        PB-26001
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-pb-secondary/20 px-3 py-1 text-xs font-medium text-pb-lime">
                      <span className="h-1.5 w-1.5 rounded-full bg-pb-lime" />
                      Quality Testing
                    </span>
                  </div>

                  <div className="space-y-3 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-pb-light-green/70">Device</span>
                      <span className="font-medium">MacBook Pro 14&quot; (M2)</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-pb-light-green/70">Quotation</span>
                      <span className="font-medium tabular-nums">
                        ₹6,450 · Approved (v1)
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-pb-light-green/70">
                        Customer Access
                      </span>
                      <span className="inline-flex items-center gap-1 font-medium text-pb-lime">
                        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                        Link + PIN Access
                      </span>
                    </div>
                  </div>

                  <div className="rounded-lg bg-pb-deep/70 p-3.5 text-xs text-pb-light-green/85 leading-relaxed">
                    Display flex cable replaced and thermal calibration passed.
                    Final battery drain check running before pickup notice.
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </section>

        {/* Three Experiences */}
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-semibold tracking-tight text-pb-text sm:text-3xl">
              Three workspaces, one source of truth
            </h2>
            <p className="mt-2 text-sm text-pb-muted sm:text-base">
              Role-isolated workflows enforced by server-side authorization and
              Supabase Row Level Security.
            </p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            <Card>
              <CardContent className="p-6 space-y-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-pb-light-green text-pb-primary">
                  <Laptop className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="text-base font-semibold">Owner Command</h3>
                <p className="text-sm text-pb-muted leading-relaxed">
                  Register repairs, invite technicians by specialization,
                  publish reviewed quotations in INR, override transfers, and
                  monitor turnaround metrics.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6 space-y-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-pb-light-green text-pb-primary">
                  <Wrench className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="text-base font-semibold">Technician Bench</h3>
                <p className="text-sm text-pb-muted leading-relaxed">
                  Inspect assigned devices, keep internal bench notes separate
                  from customer updates, submit estimate proposals, and request
                  safe job transfers.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6 space-y-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-pb-light-green text-pb-primary">
                  <Smartphone className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="text-base font-semibold">Customer Portal</h3>
                <p className="text-sm text-pb-muted leading-relaxed">
                  Mobile-first tracking via unique secure link, registered
                  mobile number, and 6-digit access PIN—no account required.
                  Review and approve versioned quotations directly.
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            <div className="flex items-start gap-3 rounded-xl border border-pb-border bg-white p-4">
              <FileCheck2
                className="mt-0.5 h-5 w-5 shrink-0 text-pb-primary"
                aria-hidden="true"
              />
              <div>
                <p className="text-sm font-semibold">Versioned Quotations</p>
                <p className="mt-0.5 text-xs text-pb-muted">
                  Revised estimates create a new version and require a fresh
                  customer decision.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-xl border border-pb-border bg-white p-4">
              <CheckCircle2
                className="mt-0.5 h-5 w-5 shrink-0 text-pb-primary"
                aria-hidden="true"
              />
              <div>
                <p className="text-sm font-semibold">Atomic Job Transfers</p>
                <p className="mt-0.5 text-xs text-pb-muted">
                  Assignments stay with the current technician until accepted or
                  overridden by the owner.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-xl border border-pb-border bg-white p-4">
              <Clock
                className="mt-0.5 h-5 w-5 shrink-0 text-pb-primary"
                aria-hidden="true"
              />
              <div>
                <p className="text-sm font-semibold">15-Day Retention</p>
                <p className="mt-0.5 text-xs text-pb-muted">
                  Countdown begins only on Delivered or Cancelled; expired data
                  and attachments are cleaned automatically.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-pb-border bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-xs text-pb-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>PromiseBoard · 51X51 Project 01</p>
          <p>Every repair. One clear update.</p>
        </div>
      </footer>
    </div>
  );
}
