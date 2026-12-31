"use client";
import { ResponsiveFilters } from "@/shared/components/ui/responsive-filters";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Search,
  X,
  Inbox,
} from "lucide-react";
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogClose,
  DialogFooter,
} from "@/shared/components/ui/dialog";
import { listWindow, pageSizes } from "./admin-list-query";

type Filter = { date?:boolean;reset?: string; key: string; label: string; values: Record<string, string> };
export type Column = { label: string; sort?: string; numeric?: boolean };
export type RecordRow = {
  id: string;
  title: string;
  cells: ReactNode[];
  details?: ReactNode;
  actions?: ReactNode;
};
type Options = {
  scope?: string;
  detailSize?: "lg" | "xl";
  search?: string;
  filters?: Filter[];
  total?: number | null;
  defaultSize?: number;
  clear?: string[];
  children?: ReactNode;
};

function useListLocation(scope = "") {
  const source = useSearchParams(),
    router = useRouter(),
    path = usePathname();
  const prefix = scope ? scope + "." : "";
  const params = scope
    ? new URLSearchParams(
        [...source].filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k.slice(prefix.length), v]),
      )
    : source;
  const [busy, start] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), [path, source]);
  function change(updates: Record<string, string>, delay = 0) {
    clearTimeout(timer.current);
    const next = new URLSearchParams(source);
    for (const key of [prefix + "page", "message", "saved", "notice", "published", "edit"]) next.delete(key);
    for (const [key, value] of Object.entries(updates))
      if (value) next.set(prefix + key, value);
      else next.delete(prefix + key);
    const url = path + (next.size ? "?" + next : "");
    const navigate = () => start(() => router.replace(url, { scroll: false }));
    if (delay) timer.current = setTimeout(navigate, delay);
    else navigate();
  }
  return { params, busy, change };
}

export function AdminPageSize({ size, onChange }: { size: number; onChange: (value: string) => void }) {
  return (
    <label className="inline-flex items-center gap-2 text-xs">
      عدد الصفوف
      <select className="admin-control" value={size} onChange={(event) => onChange(event.target.value)}>
        {pageSizes.map((n) => (
          <option key={n}>{n}</option>
        ))}
      </select>
    </label>
  );
}

export function AdminToolbar({ scope, search, filters = [], total, clear = [], defaultSize, children }: Options) {
  const { params, change, busy } = useListLocation(scope);
  const { size } = listWindow(Object.fromEntries(params), defaultSize);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (input.current && document.activeElement !== input.current) input.current.value = params.get("q") ?? "";
  }, [params]);
  const keys = [...(search ? ["q"] : []), ...filters.map((f) => f.key), ...clear];
  const active = keys.filter((k) => params.get(k));
  return (
    <div className="admin-toolbar" aria-busy={busy}>
      {search && (
        <div className="relative min-w-0 flex-[1_1_16rem]">
          <Search className="absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
          <input
            key={scope ?? params.get("tab") ?? ""}
            ref={input}
            className="admin-control w-full px-10!"
            type="search"
            aria-label={search}
            placeholder={search}
            maxLength={100}
            defaultValue={params.get("q") ?? ""}
            onChange={(e) => change({ q: e.target.value.trim() }, 380)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                change({ q: e.currentTarget.value.trim() });
              }
            }}
          />
          <button
            type="button"
            aria-label="مسح البحث"
            className="absolute end-0 top-0 grid h-full w-10 place-items-center"
            onClick={() => {
              if (input.current) input.current.value = "";
              change({ q: "" });
            }}
          >
            <X size={15} />
          </button>
        </div>
      )}
      <ResponsiveFilters values={Object.fromEntries(filters.map(f=>[f.key,params.get(f.key)??""]))}
        apply={patch=>change({...patch,...(input.current?{q:input.current.value.trim()}:{})})}>
        {(draft,update,compact)=><>{filters.map((f) => f.date ? compact&&<label key={f.key} className="grid gap-1 text-xs">{f.label}<input type="date" className="admin-control" value={draft[f.key]} onChange={event=>update({[f.key]:event.target.value})}/></label> : (
        <select
          className={compact?"admin-control":"admin-control max-w-52"}
          aria-label={f.label}
          key={f.key}
          value={draft[f.key]}
          onChange={(e) =>
            update({
              [f.key]: e.target.value,
              ...(f.reset ? { [f.reset]: "" } : {}),

            })
          }
        >
          <option value="">{f.label}</option>
          {Object.entries(f.values).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      ))}
</>}
      </ResponsiveFilters>
      {children}
      {active.length > 0 && (
        <button
          type="button"
          className="admin-link"
          onClick={() => {
            if (input.current) input.current.value = "";
            change(Object.fromEntries(keys.map((k) => [k, ""])));
          }}
        >
          مسح الفلاتر ({active.length})
        </button>
      )}
      {total !== undefined && (
        <>
          <span className="ms-auto text-xs font-bold tabular-nums" role="status">
            {busy ? "جارٍ التحميل…" : total == null ? "تعذر العد" : total + " نتيجة"}
          </span>
          <AdminPageSize size={size} onChange={(size) => change({ size })} />
        </>
      )}
    </div>
  );
}

export function AdminPagination({
  scope,
  total,
  defaultSize,
}: {
  scope?: string;
  total: number | null;
  defaultSize?: number;
}) {
  const { params, change, busy } = useListLocation(scope);
  const { page, size } = listWindow(Object.fromEntries(params), defaultSize);
  const pages = Math.max(1, Math.ceil((total ?? 0) / size));
  if (page === 1 && pages === 1) return null;
  return (
    <nav aria-label="صفحات النتائج" className="admin-pagination">
      <button
        className="admin-action"
        disabled={busy || page === 1}
        onClick={() => change({ page: String(page - 1) })}
      >
        <ChevronRight size={15} />
        السابق
      </button>
      <span>
        صفحة {page} من {pages}
      </span>
      <button
        className="admin-action"
        disabled={busy || page >= pages}
        onClick={() => change({ page: String(page + 1) })}
      >
        التالي
        <ChevronLeft size={15} />
      </button>
    </nav>
  );
}

export function AdminStatus({
  tone,
  children,
}: {
  tone: "success" | "pending" | "error" | "info" | "neutral";
  children: ReactNode;
}) {
  return (
    <span className="admin-status" data-tone={tone}>
      {children}
    </span>
  );
}

export function AdminRecords({
  scope,
  initialOpen,
  label,
  columns,
  rows,
  empty = "لا توجد نتائج مطابقة.",
  ...options
}: Options & { initialOpen?: string; label: string; columns: Column[]; rows: RecordRow[]; empty?: string }) {
  const { params, busy, change } = useListLocation(scope);
  const [hidden, hide] = useState<string[]>([]);
  const [open, setOpen] = useState<string | null>(initialOpen ?? null);
  const visible = columns.map((col, index) => ({ ...col, index })).filter((c) => !hidden.includes(c.label));
  return (
    <section className="admin-records" aria-label={label} aria-busy={busy}>
      <AdminToolbar scope={scope} {...options}>
        <details className="relative">
          <summary className="admin-action cursor-pointer">
            <Columns3 size={15} />
            الأعمدة
          </summary>
          <div className="absolute start-0 z-30 mt-1 grid max-h-60 w-48 overflow-auto rounded-xl border bg-white p-2 shadow-lg">
            {columns.map((c, i) => (
              <label className="flex gap-2 p-2" key={c.label}>
                <input
                  type="checkbox"
                  checked={!hidden.includes(c.label)}
                  disabled={!i}
                  onChange={() =>
                    hide(hidden.includes(c.label) ? hidden.filter((k) => k !== c.label) : [...hidden, c.label])
                  }
                />
                {c.label}
              </label>
            ))}
          </div>
        </details>
        {options.children}
      </AdminToolbar>
      {!rows.length ? (
        <p className="admin-empty" role="status">
          <Inbox size={20} />
          {empty}
        </p>
      ) : (
        <div className="admin-scroll" tabIndex={0} role="region" aria-label={label}>
          <table className="admin-grid">
            <thead>
              <tr>
                {visible.map((c) => {
                  const sorted = c.sort && params.get("sort") === c.sort;
                  const asc = params.get("dir") !== "desc",
                    Icon = sorted ? (asc ? ArrowUp : ArrowDown) : ArrowUpDown;
                  return (
                    <th
                      scope="col"
                      key={c.label}
                      aria-sort={sorted ? (asc ? "ascending" : "descending") : undefined}
                    >
                      {c.sort ? (
                        <button
                          className="inline-flex items-center gap-1"
                          onClick={() => change({ sort: c.sort!, dir: sorted && asc ? "desc" : "asc" })}
                        >
                          {c.label}
                          <Icon size={14} />
                        </button>
                      ) : (
                        c.label
                      )}
                    </th>
                  );
                })}
                <th scope="col" className="admin-actions">
                  الإجراءات
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  {visible.map((c) => (
                    <td key={c.label} className={c.numeric ? "tabular-nums" : undefined}>
                      {row.cells[c.index] ?? "—"}
                    </td>
                  ))}
                  <td className="admin-actions">
                    <Dialog open={open === row.id} onOpenChange={(value) => setOpen(value ? row.id : null)}>
                      <DialogTrigger asChild>
                        <button type="button" className="admin-action text-primary">
                          عرض التفاصيل
                        </button>
                      </DialogTrigger>
                      {open === row.id && (
                        <DialogContent size={options.detailSize ?? "lg"} dir="rtl" className="sm:max-w-2xl">
                          <DialogHeader>
                            <DialogTitle>{row.title}</DialogTitle>
                            <DialogDescription>{label}</DialogDescription>
                          </DialogHeader>
                          <div className="space-y-4">
                            <dl className="grid gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
                              {columns.map((c, i) => (
                                <div className="min-w-0" key={c.label}>
                                  <dt className="mb-1 text-xs text-muted-foreground">{c.label}</dt>
                                  <dd className="font-semibold">{row.cells[i] ?? "—"}</dd>
                                </div>
                              ))}
                            </dl>
                            {row.details}
                          </div>
                          <DialogFooter>
                            {row.actions}
                            <DialogClose className="admin-action">إغلاق</DialogClose>
                          </DialogFooter>
                        </DialogContent>
                      )}
                    </Dialog>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {options.total != null && (
        <AdminPagination scope={scope} total={options.total} defaultSize={options.defaultSize} />
      )}
    </section>
  );
}
