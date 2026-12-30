import type { ReactNode } from "react";
import { CircleAlert, CircleCheck, Info } from "lucide-react";
import { cn } from "@/lib/cn";

// sistema-visual.md §7.20
export type BannerTone = "success" | "warning" | "error";

const tones: Record<BannerTone, { box: string; icon: ReactNode }> = {
  success: { box: "bg-mint text-success", icon: <CircleCheck size={20} strokeWidth={2.4} /> },
  warning: { box: "bg-cream text-amber-dark", icon: <Info size={20} strokeWidth={2.4} /> },
  error: { box: "bg-surface text-coral-dark shadow-card", icon: <CircleAlert size={20} strokeWidth={2.4} /> },
};

type Props = { tone: BannerTone; children: ReactNode; action?: ReactNode; className?: string };

export function Banner({ tone, children, action, className }: Props) {
  const t = tones[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn("flex items-center gap-3 rounded-[22px] px-4 py-3 text-[15px] font-bold", t.box, className)}
    >
      <span aria-hidden="true" className="shrink-0">{t.icon}</span>
      <div className="min-w-0 flex-1">{children}</div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
