import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import supabase from "~/utils/supabase-client";
import type { Tables } from "~/types/database.types";

type Voter = Tables<"voters">;

type SortKey =
  | "id"
  | "name"
  | "voter_id"
  | "age"
  | "gender"
  | "ward"
  | "local_unit"
  | "booth";

type SortDir = "asc" | "desc";

type Distincts = {
  genders: string[];
  wards: number[];
  booths: string[];
  local_units: string[];
};

/** --- Helpers --- */
function uniq<T>(arr: T[]) {
  return Array.from(new Set(arr));
}

function toIntOrNull(v: unknown) {
  if (v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

function clampInt(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

function sanitizeSearch(q: string) {
  return q.replaceAll(",", " ").trim().slice(0, 80);
}

/** Normalize local unit to handle casing/spaces differences from DB */
function normLU(v: string) {
  return v.toLowerCase().replace(/\s+/g, " ").trim();
}

/**
 * Ward constraints (same approach as analytics).
 * Update the mapping as needed.
 */
const WARDS_BY_LOCAL_UNIT_RAW: Record<string, number[]> = {
  "mahabharat gaupalika": Array.from({ length: 8 }, (_, i) => i + 1),
  "chorideurali gaupalika": Array.from({ length: 9 }, (_, i) => i + 1),
  "roshi gaupalika": Array.from({ length: 9 }, (_, i) => i + 1),
  "temal gaupalika": Array.from({ length: 9 }, (_, i) => i + 1),
  "namobuddha nagarpalika": Array.from({ length: 12 }, (_, i) => i + 1),
  "khanikhola gaupalika": Array.from({ length: 7 }, (_, i) => i + 1),
  "dhulikhel nagarpalika": Array.from({ length: 5 }, (_, i) => i + 8),
  "panauti nagarpalika": Array.from({ length: 7 }, (_, i) => i + 4),
};

function allowedWardsForLocalUnit(localUnit: string) {
  const key = normLU(localUnit);
  return WARDS_BY_LOCAL_UNIT_RAW[key] ?? null;
}

function allowedWardsUnionForLocalUnits(localUnits: string[]) {
  if (!localUnits.length) return null;
  const out = new Set<number>();
  let any = false;
  for (const lu of localUnits) {
    const allowed = allowedWardsForLocalUnit(lu);
    if (!allowed) continue;
    any = true;
    for (const w of allowed) out.add(w);
  }
  return any ? out : null;
}

/** --- UI bits --- */
function StatPill({
  label,
  value,
  accent = false,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div
      className={[
        "rounded-2xl border shadow-sm px-4 py-3",
        accent
          ? "border-indigo-200 bg-gradient-to-br from-indigo-500 to-purple-600 text-white"
          : "border-gray-200 bg-white text-gray-900",
      ].join(" ")}
    >
      <div
        className={[
          "text-[10px] font-bold uppercase tracking-widest",
          accent ? "text-white/80" : "text-gray-500",
        ].join(" ")}
      >
        {label}
      </div>
      <div
        className={[
          "mt-0.5 text-lg font-bold",
          accent ? "text-white" : "text-gray-900",
        ].join(" ")}
      >
        {value}
      </div>
    </div>
  );
}

function MultiSelect({
  label,
  options,
  selected,
  onToggle,
  onClear,
  searchPlaceholder,
  maxListHeight = 220,
}: {
  label: string;
  options: string[];
  selected: string[];
  onToggle: (v: string) => void;
  onClear: () => void;
  searchPlaceholder?: string;
  maxListHeight?: number;
}) {
  const [q, setQ] = useState("");
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return options;
    return options.filter((o) => o.toLowerCase().includes(s));
  }, [options, q]);

  const summary =
    selected.length === 0
      ? "All"
      : selected.length === 1
        ? selected[0]
        : `${selected.length} selected`;

  return (
    <details className="group rounded-2xl border border-gray-200 bg-white">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3 py-2">
        <div className="min-w-0">
          <div className="text-xs font-medium text-gray-600">{label}</div>
          <div className="truncate text-sm text-gray-900">{summary}</div>
        </div>
        <div className="flex items-center gap-2">
          {selected.length ? (
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                onClear();
              }}
              className="rounded-xl border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-50"
            >
              Clear
            </button>
          ) : null}
          <span className="text-xs text-gray-500 group-open:rotate-180">▾</span>
        </div>
      </summary>

      <div className="border-t border-gray-200 p-3">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={searchPlaceholder ?? "Search…"}
          className="w-full rounded-2xl border border-gray-200 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-100"
        />

        <div
          className="mt-2 space-y-1 overflow-auto pr-1"
          style={{ maxHeight: maxListHeight }}
        >
          {filtered.length === 0 ? (
            <div className="py-6 text-center text-sm text-gray-500">
              No matches.
            </div>
          ) : (
            filtered.map((o) => {
              const active = selected.includes(o);
              return (
                <label
                  key={o}
                  className="flex cursor-pointer items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-gray-50"
                >
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={() => onToggle(o)}
                  />
                  <span className="text-sm text-gray-800">{o}</span>
                </label>
              );
            })
          )}
        </div>
      </div>
    </details>
  );
}

function MultiSelectWards({
  wards,
  selected,
  onToggle,
  onClear,
}: {
  wards: number[];
  selected: number[];
  onToggle: (v: number) => void;
  onClear: () => void;
}) {
  const summary =
    selected.length === 0
      ? "All"
      : selected.length === 1
        ? `Ward ${selected[0]}`
        : `${selected.length} selected`;

  return (
    <details className="group rounded-2xl border border-gray-200 bg-white">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3 py-2">
        <div className="min-w-0">
          <div className="text-xs font-medium text-gray-600">Wards</div>
          <div className="truncate text-sm text-gray-900">{summary}</div>
        </div>
        <div className="flex items-center gap-2">
          {selected.length ? (
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                onClear();
              }}
              className="rounded-xl border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-50"
            >
              Clear
            </button>
          ) : null}
          <span className="text-xs text-gray-500 group-open:rotate-180">▾</span>
        </div>
      </summary>

      <div className="border-t border-gray-200 p-3">
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {wards.map((w) => {
            const active = selected.includes(w);
            return (
              <button
                key={w}
                type="button"
                onClick={() => onToggle(w)}
                className={[
                  "rounded-2xl border px-2 py-2 text-sm font-medium transition",
                  active
                    ? "border-indigo-600 bg-indigo-600 text-white"
                    : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50",
                ].join(" ")}
              >
                {w}
              </button>
            );
          })}
        </div>
      </div>
    </details>
  );
}

/** --- Main component: async pagination + meta first --- */
export function VotersTable() {
  // Filters (same as analytics, minus known-age)
  const [q, setQ] = useState("");
  const [selectedGenders, setSelectedGenders] = useState<string[]>([]);
  const [selectedLocalUnits, setSelectedLocalUnits] = useState<string[]>([]);
  const [selectedBooths, setSelectedBooths] = useState<string[]>([]);
  const [selectedWards, setSelectedWards] = useState<number[]>([]);
  const [ageMin, setAgeMin] = useState<number | null>(null);
  const [ageMax, setAgeMax] = useState<number | null>(null);

  // Sorting
  const [sortKey, setSortKey] = useState<SortKey>("id");
  const [sortDir, setSortDir] = useState<SortDir>("asc");

  // Pagination (async)
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(200);

  // Data
  const [distincts, setDistincts] = useState<Distincts | null>(null);

  const [rows, setRows] = useState<Voter[]>([]);
  const [isMetaLoading, setIsMetaLoading] = useState(false);
  const [isPageLoading, setIsPageLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Metadata
  const [total, setTotal] = useState(0);
  const [womenCount, setWomenCount] = useState(0);
  const [menCount, setMenCount] = useState(0);
  const [genzCount, setGenzCount] = useState(0);

  // request sequencing to avoid race conditions
  const metaReqId = useRef(0);
  const pageReqId = useRef(0);

  const constrainedWardOptions = useMemo(() => {
    const base = distincts?.wards ?? [];
    const allowed = allowedWardsUnionForLocalUnits(selectedLocalUnits);
    if (!allowed) return base;
    return base.filter((w) => allowed.has(w));
  }, [distincts, selectedLocalUnits]);

  // Auto-clear invalid wards when local unit selection changes
  useEffect(() => {
    const allowed = allowedWardsUnionForLocalUnits(selectedLocalUnits);
    if (!allowed) return;
    const valid = selectedWards.filter((w) => allowed.has(w));
    if (valid.length === selectedWards.length) return;
    setSelectedWards(valid);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedLocalUnits.join("|")]);

  function toggleSort(key: SortKey) {
    setPageIndex(0);
    if (sortKey !== key) {
      setSortKey(key);
      setSortDir("asc");
      return;
    }
    setSortDir((d) => (d === "asc" ? "desc" : "asc"));
  }

  function SortIcon({ k }: { k: SortKey }) {
    if (sortKey !== k) return <span className="opacity-40">↕</span>;
    return sortDir === "asc" ? <span>↑</span> : <span>↓</span>;
  }

  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const safePageIndex = Math.min(pageIndex, pageCount - 1);
  const showingFrom = total === 0 ? 0 : safePageIndex * pageSize + 1;
  const showingTo = Math.min(total, (safePageIndex + 1) * pageSize);

  const womenShare = total ? (womenCount / total) * 100 : 0;
  const menShare = total ? (menCount / total) * 100 : 0;
  const genzShare = total ? (genzCount / total) * 100 : 0;

  function clearAll() {
    setQ("");
    setSelectedGenders([]);
    setSelectedLocalUnits([]);
    setSelectedBooths([]);
    setSelectedWards([]);
    setAgeMin(null);
    setAgeMax(null);
    setSortKey("id");
    setSortDir("asc");
    setPageIndex(0);
  }

  function applyFilters<T extends ReturnType<typeof supabase.from>>(
    qb: any,
    opts?: { includeAge?: boolean; overrideAge?: { min: number; max: number } },
  ) {
    const includeAge = opts?.includeAge ?? true;
    const qSan = sanitizeSearch(q);

    if (qSan) {
      // Prefer using search_text if you populate it
      qb = qb.ilike("search_text", `%${qSan}%`);
    }

    if (selectedLocalUnits.length) qb = qb.in("local_unit", selectedLocalUnits);
    if (selectedBooths.length) qb = qb.in("booth", selectedBooths);
    if (selectedWards.length) qb = qb.in("ward", selectedWards);
    if (selectedGenders.length) qb = qb.in("gender", selectedGenders);

    if (opts?.overrideAge) {
      qb = qb.gte("age", opts.overrideAge.min).lte("age", opts.overrideAge.max);
      return qb;
    }

    if (includeAge) {
      const amin = ageMin == null ? null : clampInt(ageMin, 0, 150);
      const amax = ageMax == null ? null : clampInt(ageMax, 0, 150);
      if (amin != null) qb = qb.gte("age", amin);
      if (amax != null) qb = qb.lte("age", amax);
    }

    return qb;
  }

  // 1) Load distincts once (so all local_units show up, not just first 1000 rows)
  useEffect(() => {
    let alive = true;
    (async () => {
      const { data, error } = await supabase.rpc("voter_analytics_distincts");
      if (!alive) return;
      if (error) {
        setDistincts({ genders: [], wards: [], booths: [], local_units: [] });
        return;
      }
      const d = (data?.[0] ?? null) as any;
      setDistincts({
        genders: (d?.genders ?? [])
          .slice()
          .sort((a: string, b: string) => a.localeCompare(b)),
        wards: (d?.wards ?? []).slice().sort((a: number, b: number) => a - b),
        booths: (d?.booths ?? [])
          .slice()
          .sort((a: string, b: string) => a.localeCompare(b)),
        local_units: (d?.local_units ?? [])
          .slice()
          .sort((a: string, b: string) => a.localeCompare(b)),
      });
    })();
    return () => {
      alive = false;
    };
  }, []);

  // 2) META fetch (total + gender counts + genz count) whenever filters change
  useEffect(() => {
    setPageIndex(0); // reset paging on filter change
    const req = ++metaReqId.current;

    (async () => {
      setIsMetaLoading(true);
      setError(null);

      try {
        // total
        let qbTotal = supabase
          .from("voters")
          .select("id", { count: "exact", head: true });
        qbTotal = applyFilters(qbTotal);
        const totalRes = await qbTotal;
        if (req !== metaReqId.current) return;

        if (totalRes.error) throw totalRes.error;
        const t = totalRes.count ?? 0;
        setTotal(t);

        // women
        let qbWomen = supabase
          .from("voters")
          .select("id", { count: "exact", head: true })
          .eq("gender", "Female");
        qbWomen = applyFilters(qbWomen);
        const womenRes = await qbWomen;
        if (req !== metaReqId.current) return;
        if (womenRes.error) throw womenRes.error;
        setWomenCount(womenRes.count ?? 0);

        // men
        let qbMen = supabase
          .from("voters")
          .select("id", { count: "exact", head: true })
          .eq("gender", "Male");
        qbMen = applyFilters(qbMen);
        const menRes = await qbMen;
        if (req !== metaReqId.current) return;
        if (menRes.error) throw menRes.error;
        setMenCount(menRes.count ?? 0);

        // genz (18–29) WITH current filters (including age filters if user set them)
        let qbGenz = supabase
          .from("voters")
          .select("id", { count: "exact", head: true })
          .gte("age", 18)
          .lte("age", 29);
        qbGenz = applyFilters(qbGenz);
        const genzRes = await qbGenz;
        if (req !== metaReqId.current) return;
        if (genzRes.error) throw genzRes.error;
        setGenzCount(genzRes.count ?? 0);
      } catch (e: any) {
        if (req !== metaReqId.current) return;
        setError(e?.message ?? "Failed to load metadata");
        setTotal(0);
        setWomenCount(0);
        setMenCount(0);
        setGenzCount(0);
      } finally {
        if (req === metaReqId.current) setIsMetaLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    q,
    selectedGenders.join("|"),
    selectedLocalUnits.join("|"),
    selectedBooths.join("|"),
    selectedWards.join("|"),
    ageMin,
    ageMax,
  ]);

  // 3) PAGE fetch (async pagination) whenever page/sort changes, and after filters change (pageIndex reset)
  useEffect(() => {
    const req = ++pageReqId.current;

    (async () => {
      setIsPageLoading(true);
      setError(null);

      try {
        const start = safePageIndex * pageSize;
        const end = start + pageSize - 1;

        let qb = supabase
          .from("voters")
          .select(
            "id,name,voter_id,age,gender,ward,local_unit,booth,parent_name,spouse,search_text",
          );

        qb = applyFilters(qb);

        qb = qb.order(sortKey, {
          ascending: sortDir === "asc",
          nullsFirst: false,
        });

        qb = qb.range(start, end);

        const res = await qb;
        if (req !== pageReqId.current) return;
        if (res.error) throw res.error;

        setRows((res.data ?? []) as any);
      } catch (e: any) {
        if (req !== pageReqId.current) return;
        setError(e?.message ?? "Failed to load voters");
        setRows([]);
      } finally {
        if (req === pageReqId.current) setIsPageLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    safePageIndex,
    pageSize,
    sortKey,
    sortDir,
    q,
    selectedGenders.join("|"),
    selectedLocalUnits.join("|"),
    selectedBooths.join("|"),
    selectedWards.join("|"),
    ageMin,
    ageMax,
  ]);

  // if pageCount shrinks, clamp
  useEffect(() => {
    if (safePageIndex !== pageIndex) setPageIndex(safePageIndex);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageCount]);

  const isLoading = isMetaLoading || isPageLoading;

  const genderRatioText =
    total && !isMetaLoading
      ? `${womenShare.toFixed(1)}% women · ${menShare.toFixed(1)}% men`
      : "—";

  const genzRatioText =
    total && !isMetaLoading ? `${genzShare.toFixed(1)}% (18–29)` : "—";

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="mx-auto w-full px-4 py-6">
        {/* Header */}
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <button
            onClick={clearAll}
            disabled={isLoading}
            className="inline-flex items-center justify-center rounded-2xl border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-60"
          >
            Clear filters
          </button>
        </div>

        {error ? (
          <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        ) : null}

        {/* KPI Row */}
        <div className="mb-4 grid gap-3 md:grid-cols-4">
          <StatPill
            label="Total voters"
            value={isMetaLoading ? "…" : String(total)}
          />
          {/* <StatPill
            label="Showing"
            value={isMetaLoading ? "…" : `${showingFrom}–${showingTo}`}
          /> */}
          {/* <StatPill label="Gender ratio" value={genderRatioText} accent /> */}
          <StatPill label="Gen Z ratio" value={genzRatioText} accent />
        </div>

        {/* Horizontal filters above table */}
        <div className="mb-4 rounded-3xl border border-gray-200 bg-white p-4 shadow-sm">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex-1">
              <label className="text-xs font-medium text-gray-600">
                Search
              </label>
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Name, voter id, local unit, booth…"
                className="mt-1 w-full rounded-2xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-100"
              />
            </div>

            <div className="grid w-full gap-3 lg:w-auto lg:grid-cols-3">
              <div className="min-w-[260px]">
                <MultiSelect
                  label="Local units (multi)"
                  options={distincts?.local_units ?? []}
                  selected={selectedLocalUnits}
                  onToggle={(v) =>
                    setSelectedLocalUnits((cur) =>
                      cur.includes(v)
                        ? cur.filter((x) => x !== v)
                        : [...cur, v],
                    )
                  }
                  onClear={() => setSelectedLocalUnits([])}
                  searchPlaceholder="Search local units…"
                />
              </div>

              {/* <div className="min-w-[260px]">
                <MultiSelect
                  label="Booths (multi)"
                  options={distincts?.booths ?? []}
                  selected={selectedBooths}
                  onToggle={(v) =>
                    setSelectedBooths((cur) =>
                      cur.includes(v)
                        ? cur.filter((x) => x !== v)
                        : [...cur, v],
                    )
                  }
                  onClear={() => setSelectedBooths([])}
                  searchPlaceholder="Search booths…"
                />
              </div> */}

              <div className="min-w-[260px]">
                <MultiSelectWards
                  wards={constrainedWardOptions}
                  selected={selectedWards}
                  onToggle={(w) =>
                    setSelectedWards((cur) =>
                      cur.includes(w)
                        ? cur.filter((x) => x !== w)
                        : [...cur, w],
                    )
                  }
                  onClear={() => setSelectedWards([])}
                />
              </div>
            </div>
          </div>

          <div className="mt-3 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            {/* Gender chips */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="text-xs font-medium text-gray-600 mr-1">
                Gender (multi)
              </div>
              {(distincts?.genders?.length
                ? distincts.genders
                : ["Unknown"]
              ).map((g) => {
                const active = selectedGenders.includes(g);
                return (
                  <button
                    key={g}
                    type="button"
                    onClick={() =>
                      setSelectedGenders((cur) =>
                        cur.includes(g)
                          ? cur.filter((x) => x !== g)
                          : [...cur, g],
                      )
                    }
                    className={[
                      "rounded-full px-3 py-1 text-sm border transition",
                      active
                        ? "border-indigo-600 bg-indigo-600 text-white"
                        : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50",
                    ].join(" ")}
                  >
                    {g}
                  </button>
                );
              })}
            </div>

            {/* Age range */}
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex gap-2 items-center">
                <label className="text-xs font-medium text-gray-600">
                  Age min
                </label>
                <input
                  type="number"
                  value={ageMin ?? ""}
                  onChange={(e) => {
                    const n =
                      e.target.value === "" ? null : Number(e.target.value);
                    setAgeMin(n == null || !Number.isFinite(n) ? null : n);
                  }}
                  className="mt-1 w-28 rounded-2xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-100"
                />
              </div>
              <div className="flex gap-2 items-center">
                <label className="text-xs font-medium text-gray-600">
                  Age max
                </label>
                <input
                  type="number"
                  value={ageMax ?? ""}
                  onChange={(e) => {
                    const n =
                      e.target.value === "" ? null : Number(e.target.value);
                    setAgeMax(n == null || !Number.isFinite(n) ? null : n);
                  }}
                  className="mt-1 w-28 rounded-2xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-100"
                />
              </div>

              <select
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="h-[42px] rounded-2xl border border-gray-200 bg-white px-3 text-sm text-gray-700 outline-none focus:ring-2 focus:ring-indigo-100"
                aria-label="Rows per page"
              >
                {[200, 500, 1000].map((n) => (
                  <option key={n} value={n}>
                    {n} / page
                  </option>
                ))}
              </select>
            </div>
          </div>

          {selectedLocalUnits.length ? (
            <div className="mt-3 rounded-2xl bg-gradient-to-br from-indigo-50 to-purple-50 p-3 text-xs text-gray-700 border border-indigo-100">
              Ward options are limited by selected municipality/gaupalika.
            </div>
          ) : null}
        </div>

        {/* Table (full width) */}
        <div className="rounded-3xl border border-gray-200 bg-white shadow-sm overflow-hidden w-full">
          <div className="flex flex-col gap-2 border-b border-gray-200 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-sm text-gray-600">
              {isLoading ? (
                "Loading…"
              ) : (
                <>
                  Showing <b>{showingFrom}</b>–<b>{showingTo}</b> of{" "}
                  <b>{total}</b>
                </>
              )}
            </div>
            <div className="text-sm text-gray-600">
              Page <b>{safePageIndex + 1}</b> / <b>{pageCount}</b>
            </div>
          </div>

          <div className="overflow-auto">
            <table className="w-full min-w-[1050px] border-separate border-spacing-0">
              <thead>
                <tr className="sticky top-0 z-10">
                  {(
                    [
                      ["id", "ID"],
                      ["name", "Name"],
                      ["voter_id", "Voter ID"],
                      ["age", "Age"],
                      ["gender", "Gender"],
                      ["ward", "Ward"],
                      ["local_unit", "Local unit"],
                      ["booth", "Booth"],
                    ] as Array<[SortKey, string]>
                  ).map(([k, label]) => (
                    <th
                      key={k}
                      onClick={() => toggleSort(k)}
                      className="cursor-pointer select-none whitespace-nowrap border-b border-gray-200 bg-gray-50 px-4 py-3 text-left text-xs font-semibold text-gray-700"
                    >
                      <span className="inline-flex items-center gap-2">
                        {label} <SortIcon k={k} />
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {isPageLoading ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-10 text-center text-sm text-gray-500"
                    >
                      Loading voters…
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-10 text-center text-sm text-gray-500"
                    >
                      No voters found.
                    </td>
                  </tr>
                ) : (
                  rows.map((v, i) => (
                    <tr
                      key={v.id}
                      className={[
                        i % 2 ? "bg-gray-50/40" : "bg-white",
                        "hover:bg-indigo-50/40 transition",
                      ].join(" ")}
                    >
                      <td className="whitespace-nowrap border-b border-gray-100 px-4 py-3 text-sm text-gray-900">
                        {v.id}
                      </td>
                      <td className="whitespace-nowrap border-b border-gray-100 px-4 py-3 text-sm text-gray-900">
                        <div className="font-medium">{v.name ?? "—"}</div>
                        <div className="text-xs text-gray-500">
                          {v.parent_name ? `Parent: ${v.parent_name}` : ""}
                          {v.parent_name && v.spouse ? " · " : ""}
                          {v.spouse ? `Spouse: ${v.spouse}` : ""}
                        </div>
                      </td>
                      <td className="whitespace-nowrap border-b border-gray-100 px-4 py-3 text-sm text-gray-900">
                        {v.voter_id ?? "—"}
                      </td>
                      <td className="whitespace-nowrap border-b border-gray-100 px-4 py-3 text-sm text-gray-900">
                        {v.age ?? "—"}
                      </td>
                      <td className="whitespace-nowrap border-b border-gray-100 px-4 py-3 text-sm text-gray-900">
                        {v.gender ?? "—"}
                      </td>
                      <td className="whitespace-nowrap border-b border-gray-100 px-4 py-3 text-sm text-gray-900">
                        {v.ward ?? "—"}
                      </td>
                      <td className="whitespace-nowrap border-b border-gray-100 px-4 py-3 text-sm text-gray-900">
                        {v.local_unit ?? "—"}
                      </td>
                      <td className="whitespace-nowrap border-b border-gray-100 px-4 py-3 text-sm text-gray-900">
                        {v.booth ?? "—"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pager */}
          <div className="flex flex-col gap-2 border-t border-gray-200 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-sm text-gray-600">
              Page <b>{safePageIndex + 1}</b> / <b>{pageCount}</b>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setPageIndex(0)}
                disabled={safePageIndex === 0 || isLoading}
                className="rounded-2xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-60"
              >
                « First
              </button>
              <button
                type="button"
                onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
                disabled={safePageIndex === 0 || isLoading}
                className="rounded-2xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-60"
              >
                ‹ Prev
              </button>
              <button
                type="button"
                onClick={() =>
                  setPageIndex((p) => Math.min(pageCount - 1, p + 1))
                }
                disabled={safePageIndex >= pageCount - 1 || isLoading}
                className="rounded-2xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-60"
              >
                Next ›
              </button>
              <button
                type="button"
                onClick={() => setPageIndex(pageCount - 1)}
                disabled={safePageIndex >= pageCount - 1 || isLoading}
                className="rounded-2xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-60"
              >
                Last »
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
