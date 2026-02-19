import { useMemo, useState, type CSSProperties } from "react";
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
  | "booth"
  | "created_at";

type SortDir = "asc" | "desc";

function safeStr(v: unknown) {
  return v == null ? "" : String(v);
}

function compare(a: unknown, b: unknown) {
  // Nulls last
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;

  // Number compare
  if (typeof a === "number" && typeof b === "number") return a - b;

  // Date-ish compare (created_at is ISO)
  const as = String(a);
  const bs = String(b);
  return as.localeCompare(bs, undefined, {
    numeric: true,
    sensitivity: "base",
  });
}

export function VotersTable({
  voters,
  isLoading = false,
}: {
  voters: Voter[];
  isLoading?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("created_at");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(20);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return voters;

    return voters.filter((v) => {
      const hay = [
        v.id,
        v.name,
        v.voter_id,
        v.local_unit,
        v.booth,
        v.gender,
        v.parent_name,
        v.spouse,
        v.ward,
        v.age,
      ]
        .map(safeStr)
        .join(" ")
        .toLowerCase();

      return hay.includes(q);
    });
  }, [voters, query]);

  const sorted = useMemo(() => {
    const dir = sortDir === "asc" ? 1 : -1;
    const copy = [...filtered];

    copy.sort(
      (x, y) => compare((x as any)[sortKey], (y as any)[sortKey]) * dir,
    );
    return copy;
  }, [filtered, sortKey, sortDir]);

  const total = sorted.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const safePageIndex = Math.min(pageIndex, pageCount - 1);

  const pageRows = useMemo(() => {
    const start = safePageIndex * pageSize;
    return sorted.slice(start, start + pageSize);
  }, [sorted, safePageIndex, pageSize]);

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

  const showingFrom = total === 0 ? 0 : safePageIndex * pageSize + 1;
  const showingTo = Math.min(total, (safePageIndex + 1) * pageSize);

  return (
    <div style={styles.wrap}>
      {/* Top controls */}
      <div style={styles.controls}>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPageIndex(0);
            }}
            placeholder="Search name, voter ID, local unit, booth…"
            style={styles.input}
          />
          <select
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPageIndex(0);
            }}
            style={styles.select}
            aria-label="Rows per page"
          >
            {[10, 20, 50, 100].map((n) => (
              <option key={n} value={n}>
                {n} / page
              </option>
            ))}
          </select>
        </div>

        <div style={styles.meta}>
          {isLoading ? "Loading…" : `${total} result${total === 1 ? "" : "s"}`}
        </div>
      </div>

      {/* Table */}
      <div style={styles.tableOuter}>
        <table style={styles.table}>
          <thead>
            <tr>
              <th style={styles.th} onClick={() => toggleSort("id")}>
                <span style={styles.thInner}>
                  ID <SortIcon k="id" />
                </span>
              </th>
              <th style={styles.th} onClick={() => toggleSort("name")}>
                <span style={styles.thInner}>
                  Name <SortIcon k="name" />
                </span>
              </th>
              <th style={styles.th} onClick={() => toggleSort("voter_id")}>
                <span style={styles.thInner}>
                  Voter ID <SortIcon k="voter_id" />
                </span>
              </th>
              <th style={styles.th} onClick={() => toggleSort("age")}>
                <span style={styles.thInner}>
                  Age <SortIcon k="age" />
                </span>
              </th>
              <th style={styles.th} onClick={() => toggleSort("gender")}>
                <span style={styles.thInner}>
                  Gender <SortIcon k="gender" />
                </span>
              </th>
              <th style={styles.th} onClick={() => toggleSort("ward")}>
                <span style={styles.thInner}>
                  Ward <SortIcon k="ward" />
                </span>
              </th>
              <th style={styles.th} onClick={() => toggleSort("local_unit")}>
                <span style={styles.thInner}>
                  Local unit <SortIcon k="local_unit" />
                </span>
              </th>
              <th style={styles.th} onClick={() => toggleSort("booth")}>
                <span style={styles.thInner}>
                  Booth <SortIcon k="booth" />
                </span>
              </th>
            </tr>
          </thead>

          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={7} style={styles.emptyCell}>
                  Loading voters…
                </td>
              </tr>
            ) : pageRows.length === 0 ? (
              <tr>
                <td colSpan={7} style={styles.emptyCell}>
                  No voters found.
                </td>
              </tr>
            ) : (
              pageRows.map((v, i) => (
                <tr key={v.id} style={i % 2 ? styles.rowAlt : undefined}>
                  <td style={styles.td}>{v.id ?? "—"}</td>
                  <td style={styles.td}>{v.name ?? "—"}</td>
                  <td style={styles.td}>{v.voter_id ?? "—"}</td>
                  <td style={styles.td}>{v.age ?? "—"}</td>
                  <td style={styles.td}>{v.gender ?? "—"}</td>
                  <td style={styles.td}>{v.ward ?? "—"}</td>
                  <td style={styles.td}>{v.local_unit ?? "—"}</td>
                  <td style={styles.td}>{v.booth ?? "—"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Bottom pagination */}
      <div style={styles.footer}>
        <div style={styles.range}>
          Showing <b>{showingFrom}</b>–<b>{showingTo}</b> of <b>{total}</b>
        </div>

        <div style={styles.pager}>
          <button
            type="button"
            style={styles.btn}
            onClick={() => setPageIndex(0)}
            disabled={safePageIndex === 0 || isLoading}
          >
            « First
          </button>
          <button
            type="button"
            style={styles.btn}
            onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
            disabled={safePageIndex === 0 || isLoading}
          >
            ‹ Prev
          </button>

          <span style={styles.pageInfo}>
            Page <b>{safePageIndex + 1}</b> / <b>{pageCount}</b>
          </span>

          <button
            type="button"
            style={styles.btn}
            onClick={() => setPageIndex((p) => Math.min(pageCount - 1, p + 1))}
            disabled={safePageIndex >= pageCount - 1 || isLoading}
          >
            Next ›
          </button>
          <button
            type="button"
            style={styles.btn}
            onClick={() => setPageIndex(pageCount - 1)}
            disabled={safePageIndex >= pageCount - 1 || isLoading}
          >
            Last »
          </button>
        </div>
      </div>
    </div>
  );
}

const styles: Record<string, CSSProperties> = {
  wrap: {
    display: "flex",
    flexDirection: "column",
    gap: 12,
    padding: 16,
    border: "1px solid #e5e7eb",
    borderRadius: 14,
    background: "#fff",
  },
  controls: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    flexWrap: "wrap",
  },
  input: {
    width: 360,
    maxWidth: "100%",
    padding: "10px 12px",
    borderRadius: 10,
    border: "1px solid #d1d5db",
    outline: "none",
  },
  select: {
    padding: "10px 12px",
    borderRadius: 10,
    border: "1px solid #d1d5db",
    background: "#fff",
  },
  meta: { fontSize: 14, color: "#4b5563" },

  tableOuter: {
    overflow: "auto",
    border: "1px solid #e5e7eb",
    borderRadius: 12,
  },
  table: {
    width: "100%",
    borderCollapse: "separate",
    borderSpacing: 0,
    minWidth: 900,
  },
  th: {
    position: "sticky",
    top: 0,
    background: "#f9fafb",
    padding: "12px 12px",
    fontSize: 13,
    textAlign: "left",
    borderBottom: "1px solid #e5e7eb",
    cursor: "pointer",
    userSelect: "none",
    whiteSpace: "nowrap",
  },
  thInner: { display: "inline-flex", gap: 8, alignItems: "center" },
  td: {
    padding: "12px 12px",
    borderBottom: "1px solid #f3f4f6",
    fontSize: 14,
    whiteSpace: "nowrap",
  },
  rowAlt: { background: "#fcfcfd" },
  emptyCell: {
    padding: 22,
    textAlign: "center",
    color: "#6b7280",
    fontSize: 14,
  },

  footer: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    flexWrap: "wrap",
  },
  range: { fontSize: 14, color: "#374151" },
  pager: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" },
  pageInfo: { fontSize: 14, color: "#374151", padding: "0 6px" },
  btn: {
    padding: "8px 10px",
    borderRadius: 10,
    border: "1px solid #d1d5db",
    background: "#fff",
    cursor: "pointer",
    fontSize: 13,
  },
};
