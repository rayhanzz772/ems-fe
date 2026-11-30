"use client";

import Link from "next/link";

import { MISSING_BANK_HINT, getBankAccount } from "@/lib/payroll";

/** Two-line compact form for a table cell. Snapshot values only, never "/structures". */
export function BankAccountCell({
  snapshot,
}: {
  snapshot: Record<string, unknown> | null | undefined;
}) {
  const account = getBankAccount(snapshot);
  return (
    <div className="text-xs">
      <p className={account.complete ? "font-medium" : "text-muted-foreground"}>
        {account.bank_name} · {account.bank_account_number}
      </p>
      <p className="text-muted-foreground">{account.bank_account_holder}</p>
    </div>
  );
}

export function BankAccountBlock({
  snapshot,
  runLocked = false,
}: {
  snapshot: Record<string, unknown> | null | undefined;
  /** FINALIZED/PAID runs keep their snapshot; changing the account needs a reopen first. */
  runLocked?: boolean;
}) {
  const account = getBankAccount(snapshot);
  const rows = [
    ["Bank", account.bank_name],
    ["Nomor rekening", account.bank_account_number],
    ["Atas nama", account.bank_account_holder],
  ] as const;

  return (
    <div className="rounded-lg border">
      <div className="border-b bg-muted/30 px-3 py-2 text-xs font-medium tracking-wide uppercase">
        Rekening tujuan
      </div>
      <div className="divide-y">
        {rows.map(([label, value]) => (
          <div
            key={label}
            className="flex items-center justify-between gap-3 px-3 py-1.5 text-sm"
          >
            <span className="text-muted-foreground">{label}</span>
            <span className="min-w-0 truncate text-right font-medium tabular-nums">
              {value}
            </span>
          </div>
        ))}
      </div>
      {!account.complete && (
        <div className="border-t px-3 py-2 text-xs text-muted-foreground">
          <p>{MISSING_BANK_HINT}</p>
          {runLocked && (
            <p className="mt-1">
              Run ini sudah FINALIZED/PAID, jadi rekening tidak bisa diubah langsung —
              reopen dulu, baru recalculate.
            </p>
          )}
          <Link
            href="/payroll/structures"
            className="mt-1 inline-block text-primary underline-offset-4 hover:underline"
          >
            Buka Salary Structure
          </Link>
        </div>
      )}
    </div>
  );
}
