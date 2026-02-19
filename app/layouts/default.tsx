import { Outlet } from "react-router";
import { Sidebar } from "./sidebar";

const SIDEBAR_W = 280; // must match Sidebar width (w-[280px])

export default function DefaultLayout() {
  return (
    <div className="min-h-screen bg-gray-50">
      {/* Fixed sidebar */}
      <div className="fixed left-0 top-0 h-screen" style={{ width: SIDEBAR_W }}>
        <Sidebar />
      </div>

      {/* Scrollable content area */}
      <main
        className="min-h-screen overflow-y-auto"
        style={{ paddingLeft: SIDEBAR_W }}
      >
        <div className="p-6">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
