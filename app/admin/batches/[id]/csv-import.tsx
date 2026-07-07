"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { importStudentsCsv, type CsvRow } from "../../actions";

interface PreviewRow extends CsvRow {
  problem: string | null;
}

/** Minimal CSV parser that handles quoted fields. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.some((f) => f.trim() !== "")) rows.push(row);
      row = [];
    } else {
      field += c;
    }
  }
  row.push(field);
  if (row.some((f) => f.trim() !== "")) rows.push(row);
  return rows;
}

export default function CsvImport({ batchId }: { batchId: string }) {
  const router = useRouter();
  const [preview, setPreview] = useState<PreviewRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<number | null>(null);

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setDone(null);
    const reader = new FileReader();
    reader.onload = () => {
      const raw = parseCsv(String(reader.result));
      if (!raw.length) {
        setPreview([]);
        return;
      }
      // Skip a header row if present.
      const looksLikeHeader = /name/i.test(raw[0][0] ?? "") || /email/i.test(raw[0][1] ?? "");
      const dataRows = looksLikeHeader ? raw.slice(1) : raw;
      const seen = new Set<string>();
      const rows: PreviewRow[] = dataRows.map((r) => {
        const name = (r[0] ?? "").trim();
        const email = (r[1] ?? "").trim().toLowerCase();
        const roll = (r[2] ?? "").trim();
        let problem: string | null = null;
        if (!name) problem = "Missing name";
        else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) problem = "Invalid email";
        else if (seen.has(email)) problem = "Duplicate email in file";
        if (email) seen.add(email);
        return { name, email, roll, problem };
      });
      setPreview(rows);
    };
    reader.readAsText(file);
  }

  async function confirm() {
    if (!preview) return;
    setBusy(true);
    const valid = preview.filter((r) => !r.problem).map(({ name, email, roll }) => ({ name, email, roll }));
    const result = await importStudentsCsv(batchId, valid);
    setBusy(false);
    setPreview(null);
    setDone(result.imported);
    router.refresh();
  }

  const validCount = preview?.filter((r) => !r.problem).length ?? 0;

  return (
    <div className="card">
      <h2 className="font-semibold">Bulk-add students (CSV)</h2>
      <p className="mt-1 text-sm text-slate-600">
        Columns: <code>name, email, roll number</code>. A header row is skipped automatically.
      </p>
      <input type="file" accept=".csv,text/csv" onChange={onFile} className="input mt-3" />

      {done !== null && (
        <p className="mt-3 text-sm font-medium text-green-700">Imported {done} students.</p>
      )}

      {preview && (
        <div className="mt-4">
          <div className="max-h-64 overflow-auto rounded-lg border border-slate-200">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-slate-50">
                <tr>
                  <th className="th">Name</th>
                  <th className="th">Email</th>
                  <th className="th">Roll</th>
                  <th className="th">Check</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {preview.map((r, i) => (
                  <tr key={i} className={r.problem ? "bg-red-50" : ""}>
                    <td className="td">{r.name || "—"}</td>
                    <td className="td">{r.email || "—"}</td>
                    <td className="td">{r.roll || "—"}</td>
                    <td className="td">
                      {r.problem ? (
                        <span className="text-red-600">{r.problem}</span>
                      ) : (
                        <span className="text-green-700">OK</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex items-center gap-3">
            <button onClick={confirm} disabled={busy || validCount === 0} className="btn">
              {busy ? "Importing…" : `Import ${validCount} valid rows`}
            </button>
            <button onClick={() => setPreview(null)} className="btn-outline">
              Cancel
            </button>
            {preview.length - validCount > 0 && (
              <span className="text-sm text-red-600">
                {preview.length - validCount} rows will be skipped
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
