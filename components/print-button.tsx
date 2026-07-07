"use client";

export default function PrintButton() {
  return (
    <button onClick={() => window.print()} className="btn-outline no-print">
      Download PDF / Print
    </button>
  );
}
