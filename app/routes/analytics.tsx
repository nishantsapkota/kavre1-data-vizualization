import type { Route } from "./+types/analytics";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useSearchParams, useNavigation } from "react-router";
import { Loader2 } from "lucide-react";
import supabase from "~/utils/supabase-client";
import type { Tables } from "~/types/database.types";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type Voter = Pick<
  Tables<"voters">,
  "age" | "gender" | "ward" | "local_unit" | "booth"
>;

type KV = { name: string; value: number };

type KPI = {
  total: number;
  known_age: number;
  avg_age: number | null;
  min_age: number | null;
  max_age: number | null;
};

type Distincts = {
  genders: string[] | null;
  wards: number[] | null;
  booths: string[] | null;
  local_units: string[] | null;
};

type AnalyticsFilters = {
  q: string | null;
  genders: string[];
  wards: number[];
  local_units: string[];
  booths: string[];
  age_min: number | null;
  age_max: number | null;
  known_age_only: boolean;
};

type StackedRow = {
  name: string;
  Male: number;
  Female: number;
  Other: number;
};

type WardKey = `Ward ${number}`;
type LocalUnitWardRow = { name: string } & Partial<Record<WardKey, number>>;

type LoaderData = {
  error: string | null;
  filters: AnalyticsFilters;
  distincts: Distincts | null;

  kpis: KPI;
  genderTotals: KV[];
  wardTotals: KV[];
  localUnitTotals: KV[];
  boothTotals: KV[];
  ageBins: KV[];

  genderByWard: StackedRow[];
  genderByLocalUnit: StackedRow[];
  genderByLocalUnitWard: StackedRow[];

  wardKeys: number[];
  wardsByLocalUnit: LocalUnitWardRow[];

  quality: {
    unknownAge: number;
    unknownGender: number;
  };
};

function toIntOrNull(v: string | null) {
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

function uniq<T>(arr: T[]) {
  return Array.from(new Set(arr));
}

function clampInt(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

function safeLabel(v: unknown) {
  return v == null ? "—" : String(v);
}

/** Normalize local unit to handle casing/spaces differences from DB */
function normLU(v: string) {
  return v.toLowerCase().replace(/\s+/g, " ").trim();
}

const WARDS_BY_LOCAL_UNIT_RAW: Record<string, number[]> = {
  "mahabharat gaupalika": Array.from({ length: 8 }, (_, i) => i + 1), // 1..8
  "chorideurali gaupalika": Array.from({ length: 9 }, (_, i) => i + 1), // 1..9
  "roshi gaupalika": Array.from({ length: 9 }, (_, i) => i + 1), // 1..9
  "temal gaupalika": Array.from({ length: 9 }, (_, i) => i + 1), // 1..9
  // DB has ward 12, so allow 1..12 here
  "namobuddha nagarpalika": Array.from({ length: 12 }, (_, i) => i + 1), // 1..12
  "khanikhola gaupalika": Array.from({ length: 7 }, (_, i) => i + 1), // 1..7
  "dhulikhel nagarpalika": Array.from({ length: 5 }, (_, i) => i + 8), // 8..12
  "panauti nagarpalika": Array.from({ length: 7 }, (_, i) => i + 4), // 4..10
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

function normalizeGender(raw: string | null): "Male" | "Female" | "Other" {
  const s = (raw ?? "").trim().toLowerCase();
  if (!s) return "Other";
  if (["m", "male", "पुरुष", "male ", "पुरुष "].includes(s)) return "Male";
  if (["f", "female", "महिला", "female ", "महिला "].includes(s))
    return "Female";
  return "Other";
}

function csvEscape(v: unknown) {
  const s = v == null ? "" : String(v);
  if (/[",\n]/.test(s)) return `"${s.replaceAll('"', '""')}"`;
  return s;
}

function downloadTextFile(filename: string, text: string, mime: string) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function mapToKV<K extends string | number>(
  m: Map<K, number>,
  label?: (k: K) => string,
) {
  return Array.from(m.entries()).map(([k, v]) => ({
    name: label ? label(k) : String(k),
    value: v,
  }));
}

const AGE_BINS: Array<{ key: string; min: number; max: number | null }> = [
  { key: "18–24", min: 18, max: 24 },
  { key: "25–34", min: 25, max: 34 },
  { key: "35–44", min: 35, max: 44 },
  { key: "45–54", min: 45, max: 54 },
  { key: "55–64", min: 55, max: 64 },
  { key: "65+", min: 65, max: null },
];

function ageBinKey(age: number | null) {
  if (age == null) return "Unknown";
  if (!Number.isFinite(age) || age < 0) return "Invalid";
  for (const b of AGE_BINS) {
    const upperOk = b.max == null ? true : age <= b.max;
    if (age >= b.min && upperOk) return b.key;
  }
  if (age < 18) return "<18";
  return "Unknown";
}

function buildStackedRows<K extends string | number>(
  totals: Map<K, Map<"Male" | "Female" | "Other", number>>,
  label: (k: K) => string,
): StackedRow[] {
  const rows: StackedRow[] = [];
  for (const [k, inner] of totals.entries()) {
    rows.push({
      name: label(k),
      Male: inner.get("Male") ?? 0,
      Female: inner.get("Female") ?? 0,
      Other: inner.get("Other") ?? 0,
    });
  }
  return rows;
}

function addInner(
  outer: Map<string, Map<"Male" | "Female" | "Other", number>>,
  key: string,
  gender: "Male" | "Female" | "Other",
  by: number,
) {
  const inner = outer.get(key) ?? new Map();
  inner.set(gender, (inner.get(gender) ?? 0) + by);
  outer.set(key, inner);
}

function sanitizeSearch(q: string) {
  return q.replaceAll(",", " ").trim().slice(0, 80);
}

export async function loader({
  request,
}: Route.LoaderArgs): Promise<LoaderData> {
  const url = new URL(request.url);
  const sp = url.searchParams;

  const q = sp.get("q")?.trim() || null;
  const genders = uniq(sp.getAll("gender").filter(Boolean));

  let wards = uniq(
    sp
      .getAll("ward")
      .map((x) => toIntOrNull(x))
      .filter((x): x is number => x != null),
  );

  const local_units = uniq(sp.getAll("local_unit").filter(Boolean));
  const booths = uniq(sp.getAll("booth").filter(Boolean));
  const age_min = toIntOrNull(sp.get("age_min"));
  const age_max = toIntOrNull(sp.get("age_max"));
  const known_age_only = sp.get("known_age_only") === "1";

  // Enforce ward constraints when local units are selected
  const allowedWardUnion = allowedWardsUnionForLocalUnits(local_units);
  if (allowedWardUnion && wards.length) {
    wards = wards.filter((w) => allowedWardUnion.has(w));
  }

  const filters: AnalyticsFilters = {
    q,
    genders,
    wards,
    local_units,
    booths,
    age_min,
    age_max,
    known_age_only,
  };

  // distincts (small)
  const distinctRes = await supabase.rpc("voter_analytics_distincts");
  const distincts = (distinctRes.data?.[0] ?? null) as Distincts | null;

  // FAST report (from materialized view)
  // Use `as any` until you regenerate supabase types.
  const { data: report, error: reportError } = await (supabase as any).rpc(
    "voter_analytics_report_fast",
    {
      p_genders: filters.genders.length ? filters.genders : undefined,
      p_wards: filters.wards.length ? filters.wards : undefined,
      p_booths: filters.booths.length ? filters.booths : undefined,
      p_local_units: filters.local_units.length
        ? filters.local_units
        : undefined,
      p_age_bins: undefined,
    },
  );

  if (reportError || !report) {
    return {
      error:
        reportError?.message ||
        (distinctRes.error ? distinctRes.error.message : null) ||
        "Failed to load analytics report",
      filters,
      distincts,

      kpis: {
        total: 0,
        known_age: 0,
        avg_age: null,
        min_age: null,
        max_age: null,
      },
      genderTotals: [],
      wardTotals: [],
      localUnitTotals: [],
      boothTotals: [],
      ageBins: [],
      genderByWard: [],
      genderByLocalUnit: [],
      genderByLocalUnitWard: [],
      wardKeys: [],
      wardsByLocalUnit: [],
      quality: { unknownAge: 0, unknownGender: 0 },
    };
  }

  const r: any = report;

  return {
    error: (distinctRes.error ? distinctRes.error.message : null) || null,
    filters,
    distincts,

    kpis: r.kpis,
    genderTotals: r.genderTotals ?? [],
    wardTotals: r.wardTotals ?? [],
    localUnitTotals: r.localUnitTotals ?? [],
    boothTotals: r.boothTotals ?? [],
    ageBins: r.ageBins ?? [],

    genderByWard: r.genderByWard ?? [],
    genderByLocalUnit: r.genderByLocalUnit ?? [],
    genderByLocalUnitWard: r.genderByLocalUnitWard ?? [],

    wardKeys: r.wardKeys ?? [],
    wardsByLocalUnit: r.wardsByLocalUnit ?? [],

    quality: r.quality ?? { unknownAge: 0, unknownGender: 0 },
  };
}

function StatCard({
  label,
  value,
  sub,
  isGenZ,
}: {
  label: string;
  value: string;
  sub?: string;
  isGenZ?: boolean;
}) {
  return (
    <div
      className={`relative flex flex-col justify-between overflow-hidden rounded-xl p-4 transition-all duration-200 border ${
        isGenZ
          ? "border-indigo-400/30 bg-linear-to-br from-indigo-500 to-purple-600 shadow-sm"
          : "border-gray-100 bg-white shadow-sm"
      }`}
    >
      {/* Soft Glow overlay for GenZ */}
      {isGenZ && (
        <div className="absolute top-0 right-0 w-16 h-16 bg-white/10 blur-xl rounded-full -mr-6 -mt-6" />
      )}

      <div>
        <div
          className={`text-[10px] font-bold uppercase tracking-widest ${isGenZ ? "text-indigo-100" : "text-gray-400"}`}
        >
          {label}
        </div>
        <div
          className={`mt-0.5 text-xl font-bold ${isGenZ ? "text-white" : "text-gray-900"}`}
        >
          {value}
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between">
        {sub ? (
          <span
            className={`text-xs font-medium ${isGenZ ? "text-white/80" : "text-gray-500"}`}
          >
            {sub}
          </span>
        ) : (
          <div />
        )}

        {isGenZ && (
          <span className="inline-flex items-center rounded-md bg-white/15 px-1.5 py-0.5 text-[9px] font-bold text-white backdrop-blur-sm border border-white/20">
            18-29 YRS
          </span>
        )}
      </div>
    </div>
  );
}

function ChartCard({
  title,
  subtitle,
  children,
  actions,
  className,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={`rounded-2xl border border-gray-200 bg-white p-4 shadow-sm ${className}`}
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <div className="text-sm font-semibold text-gray-900">{title}</div>
          {subtitle ? (
            <div className="text-xs text-gray-500">{subtitle}</div>
          ) : null}
        </div>
        {actions}
      </div>
      <div className="h-[600px]">{children}</div>
    </div>
  );
}

function FilterSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="text-sm font-semibold text-gray-900">{title}</div>
      <div className="mt-3 space-y-3">{children}</div>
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
    <details className="group rounded-xl border border-gray-200 bg-white">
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
              className="rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-50"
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
          className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-gray-200"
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
                  className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-gray-50"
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
    <details className="group rounded-xl border border-gray-200 bg-white">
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
              className="rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-50"
            >
              Clear
            </button>
          ) : null}
          <span className="text-xs text-gray-500 group-open:rotate-180">▾</span>
        </div>
      </summary>
      <div className="border-t border-gray-200 p-3">
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {wards.map((w) => {
            const active = selected.includes(w);
            return (
              <button
                key={w}
                type="button"
                onClick={() => onToggle(w)}
                className={[
                  "rounded-xl border px-2 py-2 text-sm font-medium transition",
                  active
                    ? "border-gray-900 bg-gray-900 text-white"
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

export default function Analytics({ loaderData }: Route.ComponentProps) {
  const data = loaderData as LoaderData;
  const [sp, setSp] = useSearchParams();
  const reportRef = useRef<HTMLDivElement | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);
  const navigation = useNavigation();
  const isLoading =
    navigation.state === "loading" || navigation.state === "submitting";

  const pieColors = [
    "#2563EB",
    "#7C3AED",
    "#16A34A",
    "#F59E0B",
    "#EF4444",
    "#06B6D4",
  ];
  const barColors = [
    "#2563EB",
    "#7C3AED",
    "#16A34A",
    "#F59E0B",
    "#EF4444",
    "#06B6D4",
    "#DB2777",
    "#0EA5E9",
  ];

  const distinctGenderOptions = useMemo(
    () => data.distincts?.genders ?? [],
    [data.distincts],
  );
  const distinctWardOptions = useMemo(
    () => (data.distincts?.wards ?? []).slice().sort((a, b) => a - b),
    [data.distincts],
  );
  const distinctLocalUnitOptions = useMemo(
    () => data.distincts?.local_units ?? [],
    [data.distincts],
  );
  const distinctBoothOptions = useMemo(
    () => data.distincts?.booths ?? [],
    [data.distincts],
  );

  const selectedGenders = sp.getAll("gender");
  const selectedLocalUnits = sp.getAll("local_unit");
  const selectedWards = sp
    .getAll("ward")
    .map((x) => toIntOrNull(x))
    .filter((x): x is number => x != null);
  const selectedBooths = sp.getAll("booth");

  const constrainedWardOptions = useMemo(() => {
    const allowed = allowedWardsUnionForLocalUnits(selectedLocalUnits);
    const base = distinctWardOptions;
    if (!allowed) return base;
    return base.filter((w) => allowed.has(w));
  }, [distinctWardOptions, selectedLocalUnits]);

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(sp);
    if (!value) next.delete(key);
    else next.set(key, value);
    setSp(next);
  };

  const setMulti = (key: string, values: string[]) => {
    const next = new URLSearchParams(sp);
    next.delete(key);
    for (const v of values) next.append(key, v);
    setSp(next);
  };

  const toggleMulti = (key: string, value: string) => {
    const next = new URLSearchParams(sp);
    const cur = next.getAll(key);
    next.delete(key);
    const exists = cur.includes(value);
    const updated = exists ? cur.filter((x) => x !== value) : [...cur, value];
    for (const v of updated) next.append(key, v);
    setSp(next);
  };

  const clearKey = (key: string) => {
    const next = new URLSearchParams(sp);
    next.delete(key);
    setSp(next);
  };

  const clearAll = () => setSp(new URLSearchParams());

  const knownAgeOnly = sp.get("known_age_only") === "1";

  // Auto-clear invalid wards when local unit selection changes
  useEffect(() => {
    const allowed = allowedWardsUnionForLocalUnits(selectedLocalUnits);
    if (!allowed) return;
    const valid = selectedWards.filter((w) => allowed.has(w));
    if (valid.length === selectedWards.length) return;
    setMulti(
      "ward",
      valid.map((w) => String(w)),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedLocalUnits.join("|")]);

  const total = data.kpis.total;
  const women =
    data.genderTotals.find((g) => normalizeGender(g.name) === "Female")
      ?.value ?? 0;
  const men =
    data.genderTotals.find((g) => normalizeGender(g.name) === "Male")?.value ??
    0;
  const womenShare = total ? (women / total) * 100 : 0;
  const menShare = total ? (men / total) * 100 : 0;
  const unknownAgeShare = total ? (data.quality.unknownAge / total) * 100 : 0;

  // find genz share age 18 to 29
  const genzs = data.ageBins.find((a) => a.name === "18–24")?.value ?? 0;
  const genzShare = total ? (genzs / total) * 100 : 0;

  const insights = useMemo(() => {
    const notes: Array<{ title: string; value: string; sub?: string }> = [];
    notes.push({
      title: "Gender ratio",
      value: total
        ? `${womenShare.toFixed(1)}% women · ${menShare.toFixed(1)}% men`
        : "—",
      sub: "Useful for planning inclusive voter outreach and candidate messaging.",
    });
    notes.push({
      title: "Age data completeness",
      value: total ? `${(100 - unknownAgeShare).toFixed(1)}% known age` : "—",
      sub: "Unknown ages reduce accuracy of age-based voter education planning.",
    });
    return notes;
  }, [menShare, total, unknownAgeShare, womenShare]);

  const genderPieData = useMemo(() => {
    // Keep only top 6 slices to avoid legend overflow.
    const top = data.genderTotals.slice(0, 6);
    const rest = data.genderTotals
      .slice(6)
      .reduce((acc, x) => acc + x.value, 0);
    return rest ? [...top, { name: "Other", value: rest }] : top;
  }, [data.genderTotals]);

  const sortedAgeBins = useMemo(() => {
    const order = [
      "<18",
      "18–24",
      "25–34",
      "35–44",
      "45–54",
      "55–64",
      "65+",
      "Unknown",
      "Invalid",
    ];
    const idx = new Map(order.map((k, i) => [k, i]));
    return [...data.ageBins].slice().sort((a, b) => {
      const ia = idx.has(a.name) ? (idx.get(a.name) as number) : 999;
      const ib = idx.has(b.name) ? (idx.get(b.name) as number) : 999;
      return ia - ib;
    });
  }, [data.ageBins]);

  async function downloadCsv() {
    const rows: Array<Record<string, string | number>> = [];

    rows.push({ section: "kpis", metric: "total", value: data.kpis.total });
    rows.push({
      section: "kpis",
      metric: "known_age",
      value: data.kpis.known_age,
    });
    rows.push({
      section: "kpis",
      metric: "avg_age",
      value: data.kpis.avg_age ?? "",
    });
    rows.push({
      section: "kpis",
      metric: "min_age",
      value: data.kpis.min_age ?? "",
    });
    rows.push({
      section: "kpis",
      metric: "max_age",
      value: data.kpis.max_age ?? "",
    });

    for (const g of data.genderTotals)
      rows.push({ section: "gender_totals", name: g.name, value: g.value });
    for (const a of sortedAgeBins)
      rows.push({ section: "age_bins", name: a.name, value: a.value });
    for (const w of data.wardTotals)
      rows.push({ section: "ward_totals", name: w.name, value: w.value });
    for (const lu of data.localUnitTotals)
      rows.push({
        section: "local_unit_totals",
        name: lu.name,
        value: lu.value,
      });
    for (const b of data.boothTotals)
      rows.push({ section: "booth_totals", name: b.name, value: b.value });
    for (const r of data.genderByWard)
      rows.push({
        section: "gender_by_ward",
        name: r.name,
        male: r.Male,
        female: r.Female,
        other: r.Other,
      });
    for (const r of data.genderByLocalUnit)
      rows.push({
        section: "gender_by_local_unit",
        name: r.name,
        male: r.Male,
        female: r.Female,
        other: r.Other,
      });

    const headers = uniq(rows.flatMap((r) => Object.keys(r)));
    const csv = [
      headers.join(","),
      ...rows.map((r) =>
        headers.map((h) => csvEscape((r as any)[h])).join(","),
      ),
    ].join("\n");
    downloadTextFile(
      "voter-analytics-report.csv",
      csv,
      "text/csv;charset=utf-8",
    );
  }

  async function downloadPdf() {
    if (!reportRef.current || exportingPdf) return;
    setExportingPdf(true);
    try {
      const [{ toPng }, { jsPDF }] = await Promise.all([
        import("html-to-image"),
        import("jspdf"),
      ]);

      const node = reportRef.current;
      const dataUrl = await toPng(node, {
        pixelRatio: 2,
        backgroundColor: "#ffffff",
        cacheBust: true,
      });

      const pdf = new jsPDF({ unit: "pt", format: "a4" });
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();

      const imgProps = pdf.getImageProperties(dataUrl);
      const imgHeight = (imgProps.height * pageWidth) / imgProps.width;

      let y = 0;
      while (y < imgHeight) {
        pdf.addImage(dataUrl, "PNG", 0, -y, pageWidth, imgHeight);
        y += pageHeight;
        if (y < imgHeight) pdf.addPage();
      }

      pdf.save("voter-analytics-report.pdf");
    } finally {
      setExportingPdf(false);
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {isLoading && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-white/60">
          <div className="inline-flex items-center gap-3 rounded-lg bg-white px-4 py-2 shadow">
            <Loader2 className="h-5 w-5 animate-spin text-gray-700" />
            <span className="text-sm font-medium text-gray-700">Loading…</span>
          </div>
        </div>
      )}
      <div>
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">
              Kavre 1 Voter Analytics
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {/* <button
              onClick={downloadPdf}
              disabled={exportingPdf}
              className="inline-flex items-center justify-center rounded-xl bg-gray-900 px-3 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-60"
            >
              {exportingPdf ? "Generating PDF…" : "Download PDF report"}
            </button> */}
            <button
              onClick={clearAll}
              className="inline-flex items-center justify-center rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
            >
              Clear filters
            </button>
          </div>
        </div>

        {data.error ? (
          <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {data.error}
          </div>
        ) : null}

        <div className="grid gap-4 lg:grid-cols-12">
          {/* Filters */}
          <div className="lg:col-span-4 lg:sticky lg:top-6 lg:self-start">
            <FilterSection title="Filters">
              {/* <div>
                <label className="text-xs font-medium text-gray-600">
                  Search
                </label>
                <input
                  value={sp.get("q") ?? ""}
                  onChange={(e) => setParam("q", e.target.value)}
                  placeholder="Name, voter id, local unit, booth…"
                  className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-gray-200"
                />
              </div> */}

              <MultiSelect
                label="Local units (multi)"
                options={distinctLocalUnitOptions}
                selected={selectedLocalUnits}
                onToggle={(v) => toggleMulti("local_unit", v)}
                onClear={() => clearKey("local_unit")}
                searchPlaceholder="Search local units…"
              />

              <MultiSelectWards
                wards={constrainedWardOptions}
                selected={selectedWards}
                onToggle={(w) => {
                  const v = String(w);
                  toggleMulti("ward", v);
                }}
                onClear={() => clearKey("ward")}
              />
              {selectedLocalUnits.length ? (
                <div className="rounded-xl bg-gray-50 p-3 text-xs text-gray-600">
                  Ward options are limited by selected municipality/gaupalika.
                </div>
              ) : null}

              {/* <MultiSelect
                  label="Booths (multi)"
                  options={distinctBoothOptions}
                  selected={selectedBooths}
                  onToggle={(v) => toggleMulti("booth", v)}
                  onClear={() => clearKey("booth")}
                  searchPlaceholder="Search booths…"
                /> */}
              {/* 
              <div>
                <div className="text-xs font-medium text-gray-600">
                  Gender (multi)
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(distinctGenderOptions.length
                    ? distinctGenderOptions
                    : ["Unknown"]
                  ).map((g) => {
                    const active = selectedGenders.includes(g);
                    return (
                      <button
                        key={g}
                        type="button"
                        onClick={() => toggleMulti("gender", g)}
                        className={[
                          "rounded-full px-3 py-1 text-sm border transition",
                          active
                            ? "border-gray-900 bg-gray-900 text-white"
                            : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50",
                        ].join(" ")}
                      >
                        {g}
                      </button>
                    );
                  })}
                </div>
              </div> */}

              {/* <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-gray-600">
                    Age min
                  </label>
                  <input
                    type="number"
                    value={sp.get("age_min") ?? ""}
                    onChange={(e) => setParam("age_min", e.target.value)}
                    className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-gray-200"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-gray-600">
                    Age max
                  </label>
                  <input
                    type="number"
                    value={sp.get("age_max") ?? ""}
                    onChange={(e) => setParam("age_max", e.target.value)}
                    className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-gray-200"
                  />
                </div>
              </div> */}

              {/* <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={knownAgeOnly}
                  onChange={(e) =>
                    setParam("known_age_only", e.target.checked ? "1" : "")
                  }
                />
                Known age only
              </label> */}

              <div className="rounded-xl bg-gray-50 p-3 text-xs text-gray-600">
                Tip: click bars in charts to quickly add/remove wards and local
                units.
              </div>
            </FilterSection>
          </div>

          {/* Main */}
          <div className="lg:col-span-8 space-y-4">
            {/* KPI cards */}
            <div className="grid gap-4 md:grid-cols-4">
              <StatCard
                label="Total voters"
                value={safeLabel(data.kpis.total)}
              />
              <StatCard
                label="Avg age"
                value={
                  data.kpis.avg_age != null ? data.kpis.avg_age.toFixed(1) : "—"
                }
              />
              <StatCard
                label="Women share"
                value={total ? `${womenShare.toFixed(1)}%` : "—"}
              />
              <StatCard
                label="Gen Z share"
                value={total ? `${genzShare.toFixed(1)}%` : "—"}
                isGenZ={true}
              />
            </div>

            {/* Charts */}
            <div className="grid gap-4 lg:grid-cols-2">
              <ChartCard
                title="Gender distribution"
                subtitle="Click a slice to toggle gender filter"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={genderPieData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={55}
                      outerRadius={95}
                      onClick={(d: any) => {
                        const name = String(d?.name ?? "");
                        if (name) toggleMulti("gender", name);
                      }}
                    >
                      {genderPieData.map((_, i) => (
                        <Cell
                          key={i}
                          fill={pieColors[i % pieColors.length]}
                          stroke="#fff"
                          strokeWidth={2}
                        />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ borderRadius: 12 }} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </ChartCard>

              <ChartCard
                title="Age distribution"
                subtitle="Binned ranges (known + unknown)"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={sortedAgeBins}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis
                      dataKey="name"
                      interval={0}
                      angle={-18}
                      textAnchor="end"
                      height={60}
                    />
                    <YAxis />
                    <Tooltip contentStyle={{ borderRadius: 12 }} />
                    <Bar dataKey="value" radius={[10, 10, 0, 0]}>
                      {sortedAgeBins.map((_, i) => (
                        <Cell key={i} fill={barColors[i % barColors.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>
            </div>

            {/* Report preview (used for PDF capture) */}
            <div className="hidden rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="text-sm font-semibold text-gray-900">
                    Report generation
                  </div>
                  <div className="text-xs text-gray-500">
                    PDF includes KPIs + charts for the current selection.
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={downloadCsv}
                    className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
                  >
                    Download CSV
                  </button>
                  <button
                    onClick={downloadPdf}
                    disabled={exportingPdf}
                    className="rounded-xl bg-gray-900 px-3 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-60"
                  >
                    {exportingPdf ? "Generating PDF…" : "Download PDF"}
                  </button>
                </div>
              </div>

              <div
                ref={reportRef}
                className="mt-4 rounded-2xl border border-gray-200 bg-white p-4"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="text-base font-semibold text-gray-900">
                      Voter Education Report
                    </div>
                    <div className="text-xs text-gray-500">
                      Generated from current filters (local units, wards,
                      booths, gender, age).
                    </div>
                  </div>
                  <div className="text-right text-xs text-gray-500">
                    {new Date().toLocaleString()}
                  </div>
                </div>

                <div className="mt-3 grid gap-3 md:grid-cols-4">
                  <StatCard
                    label="Total voters"
                    value={safeLabel(data.kpis.total)}
                  />
                  <StatCard
                    label="Avg age"
                    value={
                      data.kpis.avg_age != null
                        ? data.kpis.avg_age.toFixed(1)
                        : "—"
                    }
                  />
                  <StatCard
                    label="Women share"
                    value={total ? `${womenShare.toFixed(1)}%` : "—"}
                  />
                  <StatCard
                    label="Gen Z"
                    value={total ? `${unknownAgeShare.toFixed(1)}%` : "—"}
                  />
                </div>

                <div className="mt-4 grid gap-4 lg:grid-cols-2">
                  <ChartCard title="Gender distribution">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={genderPieData}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={55}
                          outerRadius={95}
                        >
                          {genderPieData.map((_, i) => (
                            <Cell
                              key={i}
                              fill={pieColors[i % pieColors.length]}
                              stroke="#fff"
                              strokeWidth={2}
                            />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={{ borderRadius: 12 }} />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  </ChartCard>

                  <ChartCard title="Age distribution">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={sortedAgeBins}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis
                          dataKey="name"
                          interval={0}
                          angle={-18}
                          textAnchor="end"
                          height={60}
                        />
                        <YAxis />
                        <Tooltip contentStyle={{ borderRadius: 12 }} />
                        <Bar dataKey="value" radius={[10, 10, 0, 0]}>
                          {sortedAgeBins.map((_, i) => (
                            <Cell
                              key={i}
                              fill={barColors[i % barColors.length]}
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </ChartCard>

                  <div className="lg:col-span-2">
                    <ChartCard title="Male/Female distribution by ward">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data.genderByWard}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis
                            dataKey="name"
                            interval={0}
                            angle={-18}
                            textAnchor="end"
                            height={60}
                          />
                          <YAxis />
                          <Tooltip contentStyle={{ borderRadius: 12 }} />
                          <Legend />
                          <Bar dataKey="Male" stackId="a" fill="#2563EB" />
                          <Bar dataKey="Female" stackId="a" fill="#DB2777" />
                          <Bar dataKey="Other" stackId="a" fill="#6B7280" />
                        </BarChart>
                      </ResponsiveContainer>
                    </ChartCard>
                  </div>

                  <div className="lg:col-span-2">
                    <ChartCard title="Male/Female distribution by local unit">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data.genderByLocalUnit}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis
                            dataKey="name"
                            interval={0}
                            angle={-18}
                            textAnchor="end"
                            height={70}
                          />
                          <YAxis />
                          <Tooltip contentStyle={{ borderRadius: 12 }} />
                          <Legend />
                          <Bar dataKey="Male" stackId="a" fill="#2563EB" />
                          <Bar dataKey="Female" stackId="a" fill="#DB2777" />
                          <Bar dataKey="Other" stackId="a" fill="#6B7280" />
                        </BarChart>
                      </ResponsiveContainer>
                    </ChartCard>
                  </div>

                  <div className="lg:col-span-2">
                    <ChartCard title="Ward distribution grouped by municipality/gaupalika">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data.wardsByLocalUnit}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis
                            dataKey="name"
                            interval={0}
                            angle={-18}
                            textAnchor="end"
                            height={70}
                          />
                          <YAxis />
                          <Tooltip contentStyle={{ borderRadius: 12 }} />
                          <Legend />
                          {data.wardKeys.map((w, i) => (
                            <Bar
                              key={w}
                              dataKey={`Ward ${w}`}
                              stackId="wards"
                              fill={barColors[i % barColors.length]}
                            />
                          ))}
                        </BarChart>
                      </ResponsiveContainer>
                    </ChartCard>
                  </div>
                </div>

                <div></div>

                <div className="mt-4 rounded-xl bg-gray-50 p-3 text-xs text-gray-600">
                  Data quality: {data.quality.unknownAge} voters have unknown
                  age; {data.quality.unknownGender} voters have unknown gender.
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-4">
        <div className="flex gap-4 flex-wrap">
          <ChartCard
            title="Voters per Gaupalika/Nagarpalika"
            className="flex-1"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.localUnitTotals}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis
                  dataKey="name"
                  interval={0}
                  angle={-18}
                  textAnchor="end"
                  height={70}
                />
                <YAxis />
                <Tooltip contentStyle={{ borderRadius: 12 }} />
                <Bar
                  dataKey="value"
                  radius={[10, 10, 0, 0]}
                  onClick={(d: any) => {
                    const label = String(d?.payload?.name ?? "");
                    if (label) toggleMulti("local_unit", label);
                  }}
                >
                  {data.localUnitTotals.map((_, i) => (
                    <Cell key={i} fill={barColors[i % barColors.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
          <ChartCard title="Voters per Ward" className="flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.wardTotals}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis
                  dataKey="name"
                  interval={0}
                  angle={-18}
                  textAnchor="end"
                  height={60}
                />
                <YAxis />
                <Tooltip contentStyle={{ borderRadius: 12 }} />
                <Bar
                  dataKey="value"
                  radius={[10, 10, 0, 0]}
                  onClick={(d: any) => {
                    const label = String(d?.payload?.name ?? "");
                    const wardNum = label.replace(/\D+/g, "");
                    if (wardNum) toggleMulti("ward", wardNum);
                  }}
                >
                  {data.wardTotals.map((_, i) => (
                    <Cell key={i} fill={barColors[i % barColors.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        <div className="lg:col-span-2">
          <ChartCard
            title="Ward distribution grouped by municipality/gaupalika"
            subtitle="Stacked ward totals for each local unit (helps compare ward size across municipalities)."
            className="flex-1"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.wardsByLocalUnit}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis
                  dataKey="name"
                  interval={0}
                  angle={-18}
                  textAnchor="end"
                  height={70}
                />
                <YAxis />
                <Tooltip contentStyle={{ borderRadius: 12 }} />
                <Legend />
                {data.wardKeys.map((w, i) => (
                  <Bar
                    key={w}
                    dataKey={`Ward ${w}`}
                    stackId="wards"
                    fill={barColors[i % barColors.length]}
                    onClick={() => toggleMulti("ward", String(w))}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        <div className="flex flex-wrap gap-4">
          <ChartCard
            title="Male/Female distribution by local unit"
            subtitle="Stacked counts (Male/Female/Other)."
            className="flex-1"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.genderByLocalUnit}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis
                  dataKey="name"
                  interval={0}
                  angle={-18}
                  textAnchor="end"
                  height={70}
                />
                <YAxis />
                <Tooltip contentStyle={{ borderRadius: 12 }} />
                <Legend />
                <Bar dataKey="Male" stackId="a" fill="#2563EB" />
                <Bar dataKey="Female" stackId="a" fill="#DB2777" />
                <Bar dataKey="Other" stackId="a" fill="#6B7280" />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
          <ChartCard
            title="Male/Female distribution by ward"
            subtitle="Stacked counts (Male/Female/Other)."
            className="flex-1"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.genderByWard}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis
                  dataKey="name"
                  interval={0}
                  angle={-18}
                  textAnchor="end"
                  height={60}
                />
                <YAxis />
                <Tooltip contentStyle={{ borderRadius: 12 }} />
                <Legend />
                <Bar dataKey="Male" stackId="a" fill="#2563EB" />
                <Bar dataKey="Female" stackId="a" fill="#DB2777" />
                <Bar dataKey="Other" stackId="a" fill="#6B7280" />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        <div className="lg:col-span-2">
          <ChartCard
            title="Male/Female distribution for each ward within each municipality/gaupalika"
            subtitle="Each bar is a (local unit · ward) combination. Tip: select a few local units to make this easier to read."
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.genderByLocalUnitWard} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis type="number" />
                <YAxis type="category" dataKey="name" width={160} />
                <Tooltip contentStyle={{ borderRadius: 12 }} />
                <Legend />
                <Bar dataKey="Male" stackId="a" fill="#2563EB" />
                <Bar dataKey="Female" stackId="a" fill="#DB2777" />
                <Bar dataKey="Other" stackId="a" fill="#6B7280" />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>
      </div>
    </div>
  );
}
