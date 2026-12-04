import { cn } from "@/lib/utils";

interface FilterTab<T extends string> {
  key: T;
  label: string;
  count?: number;
}

interface FilterTabsProps<T extends string> {
  tabs: FilterTab<T>[];
  active: T;
  onChange: (key: T) => void;
  className?: string;
}

export default function FilterTabs<T extends string>({
  tabs,
  active,
  onChange,
  className,
}: FilterTabsProps<T>) {
  return (
    <div className={cn("inline-flex items-center rounded-lg border bg-muted p-1 gap-0.5", className)}>
      {tabs.map(({ key, label, count }) => (
        <button
          key={key}
          type="button"
          onClick={() => onChange(key)}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-all",
            active === key
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          {label}
          {count !== undefined && (
            <span
              className={cn(
                "inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold tabular-nums",
                active === key
                  ? "bg-primary/10 text-primary"
                  : "bg-muted-foreground/15 text-muted-foreground"
              )}
            >
              {count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
