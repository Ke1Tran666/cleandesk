import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Building2, Check, Coffee, Copy, Heart, QrCode, Wallet } from "lucide-react";
import donateBankQr from "@/assets/donates/donate-bank.jpg";
import donateMomoQr from "@/assets/donates/donate-momo.jpg";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { type Lang, translations } from "@/i18n/translations";
import { cn } from "@/lib/cn";

export type DonateMethod = "bank" | "momo";

interface DonateModalProps {
  onClose: () => void;
  lang: Lang;
  initialMethod?: DonateMethod;
}

interface DetailRow {
  key: string;
  label: string;
  value: string;
  copyValue?: string;
  mono?: boolean;
}

function buildDonateMethods(lang: Lang) {
  const t = translations[lang];
  return [
    {
      id: "bank" as DonateMethod,
      label: t.donate.tabBank,
      shortLabel: "Techcombank",
      badge: "VietQR · Napas 247",
      icon: Building2,
      qrSrc: donateBankQr,
      qrAlt: "Techcombank VietQR - TRAN HUU HUNG - 6110 3989 89",
      rows: [
        { key: "bank", label: t.donate.bankLabel, value: "Techcombank" },
        {
          key: "holder",
          label: t.donate.accountHolderLabel,
          value: "TRAN HUU HUNG",
          copyValue: "TRAN HUU HUNG",
        },
        {
          key: "account",
          label: t.donate.accountNumberLabel,
          value: "6110 3989 89",
          copyValue: "6110398989",
          mono: true,
        },
        {
          key: "note",
          label: t.donate.noteLabel,
          value: "Ung ho CleanDesk",
          copyValue: "Ung ho CleanDesk",
        },
      ] as DetailRow[],
    },
    {
      id: "momo" as DonateMethod,
      label: t.donate.tabMomo,
      shortLabel: "MoMo",
      badge: "MoMo · VietQR",
      icon: Wallet,
      qrSrc: donateMomoQr,
      qrAlt: "MoMo VietQR - TRAN HUU HUNG - PSG2634812800000008",
      rows: [
        { key: "wallet", label: t.donate.walletLabel, value: "MoMo" },
        { key: "fund", label: t.donate.fundLabel, value: "Dự án nhỏ" },
        {
          key: "momo-holder",
          label: t.donate.accountHolderLabel,
          value: "TRAN HUU HUNG",
          copyValue: "TRAN HUU HUNG",
        },
        {
          key: "momo-id",
          label: t.donate.fundIdLabel,
          value: "PSG2634812800000008",
          copyValue: "PSG2634812800000008",
          mono: true,
        },
        {
          key: "momo-note",
          label: t.donate.noteLabel,
          value: "Ung ho CleanDesk",
          copyValue: "Ung ho CleanDesk",
        },
      ] as DetailRow[],
    },
  ];
}

function useCopyText() {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
    }
    setCopiedKey(key);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setCopiedKey(null), 1800);
  };

  return { copiedKey, copy };
}

export function DonatePopover({
  lang,
  leftOffset = 276,
  initialMethod = "bank",
}: {
  lang: Lang;
  leftOffset?: number;
  initialMethod?: DonateMethod;
}) {
  const t = translations[lang];
  const [method, setMethod] = useState<DonateMethod>(initialMethod);
  const { copiedKey, copy } = useCopyText();
  const methods = buildDonateMethods(lang);
  const active = methods.find((m) => m.id === method) ?? methods[0];

  const popover = (
    <div
      role="region"
      aria-label={t.donate.modalTitle}
      style={{ left: `${leftOffset}px` }}
      className="animate-dialog-in fixed bottom-4 z-[60] w-[520px] max-w-[calc(100vw-96px)] rounded-2xl border border-border-default bg-surface-elevated p-4 text-fg-primary shadow-popover backdrop-blur-xl transition-[left] duration-180 select-text"
    >
      {/* Compact Header + Method Switcher */}
      <div className="mb-3 flex items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-risk-danger-soft text-risk-danger-fg ring-1 ring-risk-danger-border">
            <Heart className="h-3.5 w-3.5" aria-hidden="true" />
          </div>
          <h3 className="truncate text-[13.5px] font-bold tracking-tight text-fg-primary">
            {t.donate.settingsTitle}
          </h3>
        </div>

        <div
          role="tablist"
          aria-label={t.donate.modalTitle}
          className="inline-flex shrink-0 gap-1 rounded-lg bg-surface-subtle p-0.5"
        >
          {methods.map((item) => {
            const Icon = item.icon;
            const isSelected = item.id === active.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setMethod(item.id)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11.5px] font-semibold transition-all duration-150",
                  isSelected
                    ? "bg-surface-card text-fg-primary shadow-card ring-1 ring-border-subtle"
                    : "text-fg-secondary hover:text-fg-primary"
                )}
              >
                <Icon
                  className={cn(
                    "h-3 w-3 shrink-0",
                    isSelected ? "text-accent-fg" : "text-fg-muted"
                  )}
                  aria-hidden="true"
                />
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Horizontal QR + Details */}
      <div className="grid grid-cols-[220px_1fr] items-center gap-4">
        <div className="flex flex-col items-center">
          <div className="w-full overflow-hidden rounded-xl bg-white p-2 shadow-card ring-1 ring-black/10">
            <img
              src={active.qrSrc}
              alt={active.qrAlt}
              className="mx-auto max-h-[260px] w-full rounded-lg object-contain"
            />
          </div>
          <p className="mt-1.5 text-center text-[10.5px] leading-tight text-fg-muted">
            {active.badge}
          </p>
        </div>

        <div className="min-w-0 space-y-2">
          <div className="divide-y divide-border-subtle overflow-hidden rounded-xl border border-border-subtle bg-surface-subtle/60">
            {active.rows.map((row) => {
              const isCopied = copiedKey === row.key;
              return (
                <div
                  key={row.key}
                  className="flex items-center justify-between gap-2 px-2.5 py-1.5"
                >
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-medium text-fg-muted">{row.label}</p>
                    <p
                      className={cn(
                        "truncate text-xs font-semibold text-fg-primary",
                        row.mono && "font-mono tracking-tight"
                      )}
                    >
                      {row.value}
                    </p>
                  </div>

                  {row.copyValue && (
                    <button
                      type="button"
                      onClick={() => void copy(row.key, row.copyValue!)}
                      className={cn(
                        "inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold transition-colors",
                        isCopied
                          ? "border-safe-border bg-safe-soft text-safe-fg"
                          : "border-border-subtle bg-surface-card text-fg-secondary hover:border-border-strong hover:text-fg-primary"
                      )}
                    >
                      {isCopied ? (
                        <Check className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3 w-3" aria-hidden="true" />
                      )}
                      <span>{isCopied ? t.donate.copied : t.donate.copy}</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <p className="text-[11px] leading-snug text-fg-muted">{t.donate.thankYou}</p>
        </div>
      </div>
    </div>
  );

  return createPortal(popover, document.body);
}

export function DonateModal({ onClose, lang, initialMethod = "bank" }: DonateModalProps) {
  const t = translations[lang];
  const [method, setMethod] = useState<DonateMethod>(initialMethod);
  const { copiedKey, copy: handleCopy } = useCopyText();
  const methods = buildDonateMethods(lang);
  const active = methods.find((m) => m.id === method) ?? methods[0];

  return (
    <Dialog
      title={t.donate.modalTitle}
      subtitle={t.donate.modalSubtitle}
      icon={
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-risk-danger-soft text-risk-danger-fg ring-1 ring-risk-danger-border">
          <Heart className="h-5 w-5" aria-hidden="true" />
        </div>
      }
      closeLabel={t.common.close}
      onClose={onClose}
      maxWidthClass="max-w-2xl"
      headerExtra={
        <div className="border-b border-border-subtle bg-surface-subtle/50 px-5 py-2.5">
          <div
            role="tablist"
            aria-label={t.donate.modalTitle}
            className="grid grid-cols-2 gap-1.5 rounded-xl bg-surface-subtle p-1"
          >
            {methods.map((item) => {
              const Icon = item.icon;
              const isSelected = item.id === active.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setMethod(item.id)}
                  className={cn(
                    "inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-[13px] font-semibold transition-all duration-150",
                    isSelected
                      ? "bg-surface-card text-fg-primary shadow-card ring-1 ring-border-subtle"
                      : "text-fg-secondary hover:text-fg-primary"
                  )}
                >
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0",
                      isSelected ? "text-accent-fg" : "text-fg-muted"
                    )}
                    aria-hidden="true"
                  />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      }
      footer={
        <>
          <span className="inline-flex items-center gap-1.5 text-xs text-fg-muted">
            <Coffee className="h-3.5 w-3.5 shrink-0 text-accent-fg" aria-hidden="true" />
            {t.donate.freeNote}
          </span>
          <Button variant="secondary" size="sm" onClick={onClose}>
            {t.common.close}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 items-center gap-5 sm:grid-cols-[260px_1fr]">
        {/* QR Code Card */}
        <div className="flex flex-col items-center">
          <div className="w-full max-w-[260px] overflow-hidden rounded-2xl bg-white p-2.5 shadow-card ring-1 ring-black/10">
            <img
              src={active.qrSrc}
              alt={active.qrAlt}
              className="mx-auto max-h-[300px] w-full rounded-xl object-contain"
            />
          </div>
          <p className="mt-2.5 inline-flex items-center gap-1.5 text-center text-[11.5px] text-fg-muted">
            <QrCode className="h-3.5 w-3.5 shrink-0 text-accent-fg" aria-hidden="true" />
            <span>{t.donate.scanHint}</span>
          </p>
        </div>

        {/* Account Details */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-fg-primary">{active.label}</h3>
            <span className="rounded-full border border-accent-border bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-accent-fg">
              {active.badge}
            </span>
          </div>

          <div className="divide-y divide-border-subtle overflow-hidden rounded-xl border border-border-subtle bg-surface-subtle/60">
            {active.rows.map((row) => {
              const isCopied = copiedKey === row.key;
              return (
                <div
                  key={row.key}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-fg-muted">{row.label}</p>
                    <p
                      className={cn(
                        "mt-0.5 truncate text-[13.5px] font-semibold text-fg-primary select-text",
                        row.mono && "font-mono tracking-tight"
                      )}
                    >
                      {row.value}
                    </p>
                  </div>

                  {row.copyValue && (
                    <button
                      type="button"
                      onClick={() => void handleCopy(row.key, row.copyValue!)}
                      className={cn(
                        "inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-[11.5px] font-semibold transition-colors",
                        isCopied
                          ? "border-safe-border bg-safe-soft text-safe-fg"
                          : "border-border-subtle bg-surface-card text-fg-secondary hover:border-border-strong hover:text-fg-primary"
                      )}
                    >
                      {isCopied ? (
                        <>
                          <Check className="h-3 w-3" aria-hidden="true" />
                          <span>{t.donate.copied}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" aria-hidden="true" />
                          <span>{t.donate.copy}</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <p className="rounded-xl border border-safe-border/60 bg-safe-soft/50 px-3.5 py-2.5 text-xs leading-relaxed text-safe-fg">
            {t.donate.thankYou}
          </p>
        </div>
      </div>
    </Dialog>
  );
}
