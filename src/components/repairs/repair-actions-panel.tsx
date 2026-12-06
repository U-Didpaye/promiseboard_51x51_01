"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  Download,
  FilePlus2,
  Loader2,
  Paperclip,
  Plus,
  Send,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { EstimateStatusBadge } from "@/components/shared/status-badge";
import {
  REPAIR_STATUS_LABELS,
  TECHNICIAN_ALLOWED_TARGET_STATUSES,
  VALID_STATUS_TRANSITIONS,
  type RepairStatus,
} from "@/lib/constants";
import { formatDateTime, formatINRFromPaise } from "@/lib/utils";
import type {
  Attachment,
  Estimate,
  ShopRole,
} from "@/types/database";

export interface TechnicianOption {
  userId: string;
  name: string;
  specialization: string;
}

export function RepairActionsPanel({
  repairId,
  currentStatus,
  assignedTechnicianId,
  role,
  technicians,
  estimates,
  attachments,
  hasPendingTransfer,
}: {
  repairId: string;
  currentStatus: RepairStatus;
  assignedTechnicianId: string | null;
  role: ShopRole;
  technicians: TechnicianOption[];
  estimates: Estimate[];
  attachments: Attachment[];
  hasPendingTransfer: boolean;
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = React.useState("status");

  // Status update state
  const allowedTransitions = VALID_STATUS_TRANSITIONS[currentStatus].filter(
    (target) =>
      role === "owner" || TECHNICIAN_ALLOWED_TARGET_STATUSES.includes(target)
  );
  const [selectedNextStatus, setSelectedNextStatus] = React.useState<string>("");
  const effectiveNextStatus = allowedTransitions.includes(
    selectedNextStatus as RepairStatus
  )
    ? selectedNextStatus
    : (allowedTransitions[0] ?? "");
  const [statusNote, setStatusNote] = React.useState("");
  const [collectionInstructions, setCollectionInstructions] = React.useState("");
  const [updatingStatus, setUpdatingStatus] = React.useState(false);

  // Standalone note state
  const [noteVisibility, setNoteVisibility] = React.useState<"customer" | "internal">("internal");
  const [noteTitle, setNoteTitle] = React.useState("");
  const [noteMessage, setNoteMessage] = React.useState("");
  const [addingNote, setAddingNote] = React.useState(false);

  // Estimate builder state
  const [diagnosisNotes, setDiagnosisNotes] = React.useState("");
  const [suggestedWork, setSuggestedWork] = React.useState("");
  const [estimateNotes, setEstimateNotes] = React.useState("");
  const [items, setItems] = React.useState<
    Array<{
      item_type: "labour" | "part" | "additional";
      description: string;
      quantity: number;
      unit_price_rupees: number;
    }>
  >([{ item_type: "part", description: "", quantity: 1, unit_price_rupees: 0 }]);
  const [savingEstimate, setSavingEstimate] = React.useState(false);
  const [publishingId, setPublishingId] = React.useState<string | null>(null);

  // Attachment upload state
  const [uploadCategory, setUploadCategory] = React.useState("progress");
  const [uploadVisibility, setUploadVisibility] = React.useState("internal");
  const [uploading, setUploading] = React.useState(false);

  // Assignment & Transfer state
  const [selectedAssignTechId, setSelectedAssignTechId] = React.useState<
    string | null
  >(null);
  const effectiveAssignTechId =
    selectedAssignTechId ?? (assignedTechnicianId ?? "");
  const [assignNote, setAssignNote] = React.useState("");
  const [assigning, setAssigning] = React.useState(false);

  const [transferTechId, setTransferTechId] = React.useState("");
  const [transferReason, setTransferReason] = React.useState("");
  const [requestingTransfer, setRequestingTransfer] = React.useState(false);

  const isClosed = currentStatus === "delivered" || currentStatus === "cancelled";

  const handleStatusUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveNextStatus) return;
    setUpdatingStatus(true);
    try {
      const res = await fetch(`/api/repairs/${repairId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          toStatus: effectiveNextStatus,
          note: statusNote,
          visibility: "customer",
          collectionInstructions:
            effectiveNextStatus === "ready_for_collection"
              ? collectionInstructions
              : undefined,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error(data.error || "Could not update status");
        return;
      }
      toast.success("Repair status updated");
      setSelectedNextStatus("");
      setStatusNote("");
      router.refresh();
    } catch {
      toast.error("Network error updating status");
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddingNote(true);
    try {
      const res = await fetch(`/api/repairs/${repairId}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          visibility: noteVisibility,
          title: noteTitle,
          message: noteMessage,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error(data.error || "Could not add note");
        return;
      }
      toast.success("Note added");
      setNoteTitle("");
      setNoteMessage("");
      router.refresh();
    } catch {
      toast.error("Network error adding note");
    } finally {
      setAddingNote(false);
    }
  };

  const handleCreateEstimate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEstimate(true);
    try {
      const res = await fetch(`/api/repairs/${repairId}/estimates`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          diagnosisNotes,
          suggestedWork,
          notes: estimateNotes,
          items,
          submitForReview: true,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error(data.error || "Could not submit estimate");
        return;
      }
      toast.success("Estimate version created and submitted for review");
      setDiagnosisNotes("");
      setSuggestedWork("");
      setEstimateNotes("");
      setItems([{ item_type: "part", description: "", quantity: 1, unit_price_rupees: 0 }]);
      router.refresh();
    } catch {
      toast.error("Network error submitting estimate");
    } finally {
      setSavingEstimate(false);
    }
  };

  const handlePublishEstimate = async (estimateId: string) => {
    setPublishingId(estimateId);
    try {
      const res = await fetch(`/api/estimates/${estimateId}/publish`, {
        method: "POST",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error(data.error || "Failed to publish quotation");
        return;
      }
      toast.success("Quotation published to customer tracking portal");
      router.refresh();
    } catch {
      toast.error("Network error publishing quotation");
    } finally {
      setPublishingId(null);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("category", uploadCategory);
      formData.append("visibility", uploadVisibility);

      const res = await fetch(`/api/repairs/${repairId}/attachments`, {
        method: "POST",
        body: formData,
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error(data.error || "Upload failed");
        return;
      }
      toast.success("Attachment uploaded");
      router.refresh();
    } catch {
      toast.error("Network error uploading file");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleDownloadAttachment = async (attachmentId: string) => {
    try {
      const res = await fetch(
        `/api/repairs/${repairId}/attachments/${attachmentId}`
      );
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        toast.error(data.error || "Could not open attachment");
        return;
      }
      window.open(data.url, "_blank", "noopener,noreferrer");
    } catch {
      toast.error("Network error opening attachment");
    }
  };

  const handleAssignTechnician = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveAssignTechId) return;
    setAssigning(true);
    try {
      const res = await fetch(`/api/repairs/${repairId}/assign`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          technicianId: effectiveAssignTechId,
          note: assignNote,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error(data.error || "Could not assign technician");
        return;
      }
      toast.success("Technician assignment updated");
      setSelectedAssignTechId(null);
      setAssignNote("");
      router.refresh();
    } catch {
      toast.error("Network error assigning technician");
    } finally {
      setAssigning(false);
    }
  };

  const handleRequestTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferTechId) return;
    setRequestingTransfer(true);
    try {
      const res = await fetch(`/api/repairs/${repairId}/transfers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          toTechnicianId: transferTechId,
          reason: transferReason,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error(data.error || "Could not submit transfer request");
        return;
      }
      toast.success("Transfer request submitted (assignment remains unchanged until accepted)");
      setTransferReason("");
      router.refresh();
    } catch {
      toast.error("Network error submitting transfer");
    } finally {
      setRequestingTransfer(false);
    }
  };

  return (
    <Tabs value={activeTab} onValueChange={setActiveTab}>
      <TabsList className="w-full justify-start">
        <TabsTrigger value="status">Status &amp; Notes</TabsTrigger>
        <TabsTrigger value="quotations">
          Quotations ({estimates.length})
        </TabsTrigger>
        <TabsTrigger value="attachments">
          Attachments ({attachments.length})
        </TabsTrigger>
        <TabsTrigger value="transfer">Assignment &amp; Transfer</TabsTrigger>
      </TabsList>

      {/* Status & Notes */}
      <TabsContent value="status" className="space-y-5">
        <Card>
          <CardHeader>
            <CardTitle>Update Repair Status</CardTitle>
          </CardHeader>
          <CardContent>
            {isClosed || allowedTransitions.length === 0 ? (
              <p className="text-sm text-pb-muted">
                {isClosed
                  ? "This repair is closed. Status transitions are locked."
                  : "No further status transitions are available for your role from the current state."}
              </p>
            ) : (
              <form onSubmit={handleStatusUpdate} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="nextStatus">Next Status</Label>
                  <Select
                    id="nextStatus"
                    value={effectiveNextStatus}
                    onChange={(e) => setSelectedNextStatus(e.target.value)}
                  >
                    {allowedTransitions.map((s) => (
                      <option key={s} value={s}>
                        {REPAIR_STATUS_LABELS[s]}
                      </option>
                    ))}
                  </Select>
                </div>

                {effectiveNextStatus === "ready_for_collection" ? (
                  <div className="space-y-1.5">
                    <Label htmlFor="collectionInstructions">
                      Collection Instructions (Customer Visible)
                    </Label>
                    <Input
                      id="collectionInstructions"
                      value={collectionInstructions}
                      onChange={(e) => setCollectionInstructions(e.target.value)}
                      placeholder="Bring original job receipt & valid ID between 10 AM – 7 PM"
                    />
                  </div>
                ) : null}

                <div className="space-y-1.5">
                  <Label htmlFor="statusNote">Customer-Visible Update Note</Label>
                  <Textarea
                    id="statusNote"
                    rows={2}
                    value={statusNote}
                    onChange={(e) => setStatusNote(e.target.value)}
                    placeholder="Clear, concise summary of progress..."
                  />
                </div>

                <Button type="submit" disabled={updatingStatus}>
                  {updatingStatus ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Updating...
                    </>
                  ) : (
                    "Save Status Transition"
                  )}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Add Progress or Internal Bench Note</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAddNote} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="noteVisibility">Visibility</Label>
                  <Select
                    id="noteVisibility"
                    value={noteVisibility}
                    onChange={(e) =>
                      setNoteVisibility(e.target.value as "customer" | "internal")
                    }
                  >
                    <option value="internal">Internal Only (Staff)</option>
                    <option value="customer">Customer Visible</option>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="noteTitle">Summary Title</Label>
                  <Input
                    id="noteTitle"
                    required
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    placeholder="e.g., Motherboard power rail tested"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="noteMessage">Details</Label>
                <Textarea
                  id="noteMessage"
                  required
                  rows={3}
                  value={noteMessage}
                  onChange={(e) => setNoteMessage(e.target.value)}
                  placeholder="Enter technical findings or customer update..."
                />
              </div>
              <Button type="submit" variant="secondary" disabled={addingNote}>
                {addingNote ? "Saving..." : "Add Update"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </TabsContent>

      {/* Quotations */}
      <TabsContent value="quotations" className="space-y-5">
        {estimates.length > 0 ? (
          <div className="space-y-3">
            {estimates.map((est) => (
              <Card key={est.id}>
                <CardContent className="p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-semibold">
                        Version v{est.version_number}
                      </span>
                      <EstimateStatusBadge status={est.status} />
                    </div>
                    <span className="text-base font-semibold tabular-nums text-pb-dark">
                      {formatINRFromPaise(est.total_paise)}
                    </span>
                  </div>
                  <p className="text-sm text-pb-text">
                    <strong>Diagnosis:</strong> {est.diagnosis_notes}
                  </p>
                  <p className="text-sm text-pb-muted">
                    <strong>Suggested Work:</strong> {est.suggested_work}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-pb-border text-xs text-pb-muted">
                    <span>Created {formatDateTime(est.created_at)}</span>
                    {role === "owner" &&
                    ["draft", "pending_owner_review"].includes(est.status) ? (
                      <Button
                        size="sm"
                        onClick={() => handlePublishEstimate(est.id)}
                        disabled={publishingId === est.id}
                      >
                        <Send className="h-3.5 w-3.5" />
                        {publishingId === est.id
                          ? "Publishing..."
                          : "Approve & Publish to Customer"}
                      </Button>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : null}

        {!isClosed ? (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FilePlus2 className="h-4 w-4 text-pb-primary" />
                Propose New Quotation Version
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateEstimate} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="diagnosisNotes">Diagnosis Findings</Label>
                  <Textarea
                    id="diagnosisNotes"
                    required
                    rows={2}
                    value={diagnosisNotes}
                    onChange={(e) => setDiagnosisNotes(e.target.value)}
                    placeholder="Root cause identified during bench inspection..."
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="suggestedWork">Suggested Repair Work</Label>
                  <Textarea
                    id="suggestedWork"
                    required
                    rows={2}
                    value={suggestedWork}
                    onChange={(e) => setSuggestedWork(e.target.value)}
                    placeholder="Parts replacement and calibration scope..."
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label>Line Items (INR ₹)</Label>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setItems((prev) => [
                          ...prev,
                          {
                            item_type: "part",
                            description: "",
                            quantity: 1,
                            unit_price_rupees: 0,
                          },
                        ])
                      }
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Item
                    </Button>
                  </div>

                  {items.map((item, idx) => (
                    <div
                      key={idx}
                      className="grid gap-2 rounded-lg border border-pb-border p-3 sm:grid-cols-12 items-end"
                    >
                      <div className="sm:col-span-3 space-y-1">
                        <Label htmlFor={`estimate-item-type-${idx}`} className="text-xs">
                          Type
                        </Label>
                        <Select
                          id={`estimate-item-type-${idx}`}
                          value={item.item_type}
                          onChange={(e) => {
                            const val = e.target.value as
                              | "labour"
                              | "part"
                              | "additional";
                            setItems((prev) =>
                              prev.map((p, i) =>
                                i === idx ? { ...p, item_type: val } : p
                              )
                            );
                          }}
                        >
                          <option value="part">Part</option>
                          <option value="labour">Labour</option>
                          <option value="additional">Additional</option>
                        </Select>
                      </div>
                      <div className="sm:col-span-4 space-y-1">
                        <Label htmlFor={`estimate-item-desc-${idx}`} className="text-xs">
                          Description
                        </Label>
                        <Input
                          id={`estimate-item-desc-${idx}`}
                          required
                          value={item.description}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((p, i) =>
                                i === idx
                                  ? { ...p, description: e.target.value }
                                  : p
                              )
                            )
                          }
                          placeholder="Display assembly"
                        />
                      </div>
                      <div className="sm:col-span-2 space-y-1">
                        <Label htmlFor={`estimate-item-qty-${idx}`} className="text-xs">
                          Qty
                        </Label>
                        <Input
                          id={`estimate-item-qty-${idx}`}
                          type="number"
                          min={1}
                          required
                          value={item.quantity}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((p, i) =>
                                i === idx
                                  ? { ...p, quantity: Number(e.target.value) || 1 }
                                  : p
                              )
                            )
                          }
                        />
                      </div>
                      <div className="sm:col-span-2 space-y-1">
                        <Label htmlFor={`estimate-item-price-${idx}`} className="text-xs">
                          Unit ₹
                        </Label>
                        <Input
                          id={`estimate-item-price-${idx}`}
                          type="number"
                          min={0}
                          step="1"
                          required
                          value={item.unit_price_rupees}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((p, i) =>
                                i === idx
                                  ? {
                                      ...p,
                                      unit_price_rupees:
                                        Number(e.target.value) || 0,
                                    }
                                  : p
                              )
                            )
                          }
                        />
                      </div>
                      <div className="sm:col-span-1 flex justify-end">
                        {items.length > 1 ? (
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            aria-label="Remove item"
                            onClick={() =>
                              setItems((prev) =>
                                prev.filter((_, i) => i !== idx)
                              )
                            }
                          >
                            <Trash2 className="h-4 w-4 text-pb-error" />
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="estimateNotes">Additional Notes (Optional)</Label>
                  <Input
                    id="estimateNotes"
                    value={estimateNotes}
                    onChange={(e) => setEstimateNotes(e.target.value)}
                    placeholder="Includes 90-day part warranty"
                  />
                </div>

                <Button type="submit" disabled={savingEstimate}>
                  {savingEstimate
                    ? "Submitting..."
                    : "Submit Estimate for Owner Review"}
                </Button>
              </form>
            </CardContent>
          </Card>
        ) : null}
      </TabsContent>

      {/* Attachments */}
      <TabsContent value="attachments" className="space-y-5">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Paperclip className="h-4 w-4 text-pb-primary" />
              Upload Repair Photo or Document
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="uploadCategory">Category</Label>
                <Select
                  id="uploadCategory"
                  value={uploadCategory}
                  onChange={(e) => setUploadCategory(e.target.value)}
                >
                  <option value="intake">Intake Photo</option>
                  <option value="progress">Repair Progress</option>
                  <option value="document">Diagnostic Report</option>
                  <option value="receipt">Collection Receipt</option>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="uploadVisibility">Visibility</Label>
                <Select
                  id="uploadVisibility"
                  value={uploadVisibility}
                  onChange={(e) => setUploadVisibility(e.target.value)}
                >
                  <option value="internal">Internal Only</option>
                  <option value="customer">Customer Visible</option>
                </Select>
              </div>
            </div>
            <div>
              <Label htmlFor="attachmentFile" className="block mb-1.5">
                Select File (JPEG, PNG, WebP, PDF · Max 5 MB)
              </Label>
              <Input
                id="attachmentFile"
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={handleFileUpload}
                disabled={uploading}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Stored Files</CardTitle>
          </CardHeader>
          <CardContent>
            {attachments.length === 0 ? (
              <p className="text-sm text-pb-muted">
                No files uploaded for this repair yet.
              </p>
            ) : (
              <ul className="divide-y divide-pb-border">
                {attachments.map((att) => (
                  <li
                    key={att.id}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-pb-text">
                        {att.file_name}
                      </p>
                      <p className="text-xs text-pb-muted">
                        {att.category} · {att.visibility} ·{" "}
                        {Math.round(att.size_bytes / 1024)} KB
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleDownloadAttachment(att.id)}
                    >
                      <Download className="h-3.5 w-3.5" />
                      Open
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </TabsContent>

      {/* Assignment & Transfer */}
      <TabsContent value="transfer" className="space-y-5">
        {role === "owner" && !isClosed ? (
          <Card>
            <CardHeader>
              <CardTitle>Direct Technician Assignment (Owner)</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAssignTechnician} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="assignTechId">Assign To</Label>
                  <Select
                    id="assignTechId"
                    value={effectiveAssignTechId}
                    onChange={(e) => setSelectedAssignTechId(e.target.value)}
                  >
                    <option value="">Select technician...</option>
                    {technicians.map((t) => (
                      <option key={t.userId} value={t.userId}>
                        {t.name} ({t.specialization})
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="assignNote">Assignment Note (Optional)</Label>
                  <Input
                    id="assignNote"
                    value={assignNote}
                    onChange={(e) => setAssignNote(e.target.value)}
                    placeholder="Prioritize board-level check"
                  />
                </div>
                <Button type="submit" disabled={assigning || !effectiveAssignTechId}>
                  {assigning ? "Saving..." : "Update Assignment"}
                </Button>
              </form>
            </CardContent>
          </Card>
        ) : null}

        {!isClosed ? (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ArrowLeftRight className="h-4 w-4 text-pb-primary" />
                Request Technician Transfer
              </CardTitle>
            </CardHeader>
            <CardContent>
              {hasPendingTransfer ? (
                <p className="text-sm text-pb-muted">
                  There is already a pending transfer request for this job.
                  Resolve or cancel it before creating another.
                </p>
              ) : (
                <form onSubmit={handleRequestTransfer} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="transferTechId">Proposed Recipient</Label>
                    <Select
                      id="transferTechId"
                      value={transferTechId}
                      onChange={(e) => setTransferTechId(e.target.value)}
                    >
                      <option value="">Select active technician...</option>
                      {technicians
                        .filter((t) => t.userId !== assignedTechnicianId)
                        .map((t) => (
                          <option key={t.userId} value={t.userId}>
                            {t.name} ({t.specialization})
                          </option>
                        ))}
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="transferReason">Reason for Transfer</Label>
                    <Textarea
                      id="transferReason"
                      required
                      rows={2}
                      value={transferReason}
                      onChange={(e) => setTransferReason(e.target.value)}
                      placeholder="Requires BGA micro-soldering station..."
                    />
                  </div>
                  <Button
                    type="submit"
                    variant="secondary"
                    disabled={requestingTransfer || !transferTechId}
                  >
                    {requestingTransfer
                      ? "Submitting..."
                      : "Submit Transfer Request"}
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>
        ) : null}
      </TabsContent>
    </Tabs>
  );
}
