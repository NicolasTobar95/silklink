import { NavLink } from "react-router";
import { cn } from "@/lib/cn";
import { groupSections, moreIcon } from "./nav";

// sistema visual §7.9: píldora flotante, solo en móvil (< 1024 px)
export function BottomNav({ groupId }: { groupId: string }) {
  const items = [...groupSections(groupId), { to: `/g/${groupId}/mas`, label: "Más", icon: moreIcon }];
  return (
    <nav
      aria-label="Secciones del grupo"
      className="fixed inset-x-3.5 bottom-[calc(16px+env(safe-area-inset-bottom))] z-30 grid h-[76px] grid-cols-4 gap-1 rounded-full bg-surface p-2 shadow-nav lg:hidden"
    >
      {items.map((i) => (
        <NavLink
          key={i.to}
          to={i.to}
          className={({ isActive }) =>
            cn(
              "flex flex-col items-center justify-center gap-0.5 rounded-full text-[13px] text-navy",
              isActive ? "bg-pink font-extrabold" : "font-semibold [&_svg]:text-ink-soft",
            )
          }
        >
          {i.icon}
          {i.label}
        </NavLink>
      ))}
    </nav>
  );
}
