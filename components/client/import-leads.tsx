"use client";
import { useState } from "react";
import { Upload, FileSpreadsheet, CheckCircle2, AlertTriangle } from "lucide-react";
import { Button, Modal, Field, Select } from "@/components/ui";
import { useAction, submit } from "./use-action";
import { importLeadsAction } from "@/app/actions/leads";
import { useCan } from "./shell";

export function ImportLeadsButton({ canAssign }: { canAssign?: boolean }) {
  const can = useCan();
  const [open, setOpen] = useState(false);
  const [fileName, setFileName] = useState("");
  const [result, setResult] = useState<{ created: number; skipped: number; errors: { row: number; reason: string }[] } | null>(null);
  const a = useAction(importLeadsAction, {
    onSuccess: (d) => setResult(d),
  });
  if (!can("leads.create")) return null;
  return (
    <>
      <Button variant="outline" onClick={() => { setOpen(true); setResult(null); setFileName(""); }}>
        <Upload className="h-4 w-4" />Import
      </Button>
      <Modal open={open} onClose={() => !a.pending && setOpen(false)} title="Import leads" description="Upload an Excel (.xlsx) or CSV file. Header row must include Client Name and Phone." size="md"
        footer={!result ? undefined : <Button onClick={() => setOpen(false)}>Done</Button>}>
        {!result ? (
          <form onSubmit={submit(a.exec)} className="space-y-4">
            <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center transition hover:border-brand-300 hover:bg-brand-50/40">
              <FileSpreadsheet className="h-8 w-8 text-brand-600" />
              <span className="text-sm font-semibold text-navy">{fileName || "Choose Excel or CSV file"}</span>
              <span className="text-xs text-slate-500">Max 4 MB · up to 2,000 leads</span>
              <input type="file" name="file" accept=".xlsx,.xls,.csv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" required className="sr-only"
                onChange={(e) => setFileName(e.target.files?.[0]?.name ?? "")} />
            </label>
            <Field label="Assign imported leads" hint="Matching agent names from the file are used when “From file / auto” is selected">
              <Select name="assign_mode" defaultValue="auto" options={[
                { value: "auto", label: canAssign ? "From file / auto-assign settings" : "Assign to me" },
                { value: "me", label: "Assign all to me" },
                ...(canAssign ? [{ value: "pool", label: "Leave in Lead Pool (unassigned)" }] : []),
              ]} />
            </Field>
            <div className="rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-600">
              <p className="font-semibold text-slate-800">Expected columns</p>
              <p>Client Name, Phone, Email, Country, Property, Type, Budget, Timeline, Source, Status, Priority, Assigned To, Notes</p>
              <p className="mt-1">You can upload the CRM’s own Lead Report export, or any spreadsheet with those headers. Duplicate phone numbers are skipped.</p>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" loading={a.pending}><Upload className="h-4 w-4" />Upload &amp; import</Button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-emerald-50 p-4 text-center">
                <CheckCircle2 className="mx-auto mb-1 h-5 w-5 text-emerald-600" />
                <p className="text-2xl font-bold text-emerald-700">{result.created}</p>
                <p className="text-xs font-semibold text-emerald-700">Imported</p>
              </div>
              <div className="rounded-2xl bg-amber-50 p-4 text-center">
                <AlertTriangle className="mx-auto mb-1 h-5 w-5 text-amber-600" />
                <p className="text-2xl font-bold text-amber-700">{result.skipped}</p>
                <p className="text-xs font-semibold text-amber-700">Skipped</p>
              </div>
            </div>
            {result.errors.length > 0 && (
              <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-100">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-50 text-slate-500"><tr><th className="px-3 py-2">Row</th><th className="px-3 py-2">Reason</th></tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {result.errors.map((e, i) => <tr key={i}><td className="px-3 py-2 font-semibold text-navy">{e.row}</td><td className="px-3 py-2 text-slate-600">{e.reason}</td></tr>)}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
