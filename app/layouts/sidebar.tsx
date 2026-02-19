// Sidebar.tsx
import {
  useState,
  type ReactNode,
  type SVGProps,
  type ComponentType,
} from "react";
import { NavLink, useLocation } from "react-router"; // ✅ RR v7
import { House, Users } from "lucide-react";

export type IconType = ComponentType<SVGProps<SVGSVGElement>>;

export type NavItemType = {
  label: string;
  href: string;
  icon?: IconType; // ✅ pass icon component in your items
  badge?: number | ReactNode;
  items?: NavItemType[];
};

type Props = {
  items?: NavItemType[];
  footerItems?: NavItemType[];
  pathname?: string; // ✅ optional override; otherwise uses router location
  brand?: {
    title: string;
    subtitle?: string;
  };
};

function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

// ✅ fixes "/" matching everything
function isRouteActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(href + "/");
}

export function Sidebar({
  items = [
    { label: "Home", href: "/", icon: House },
    { label: "Voter List", href: "/voter_list", icon: Users },
  ],
  footerItems = [],
  pathname: pathnameProp,
  brand = { title: "App", subtitle: "Workspace" },
}: Props) {
  const location = useLocation();
  const pathname = pathnameProp ?? location.pathname; // ✅ always updates on navigation

  const [open, setOpen] = useState<Record<string, boolean>>({});

  const toggle = (key: string) =>
    setOpen((prev) => ({ ...prev, [key]: !prev[key] }));

  return (
    <aside className="flex h-screen w-[280px] flex-col border-r border-gray-200 bg-white">
      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-2 py-8">
        <ul className="space-y-1">
          {items.map((item) => {
            const hasChildren = !!item.items?.length;
            const isOpen = open[item.href];
            const isActive = isRouteActive(pathname, item.href);

            return (
              <li key={item.href}>
                {hasChildren ? (
                  <button
                    type="button"
                    onClick={() => toggle(item.href)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm",
                      isActive
                        ? "bg-gray-100 text-black"
                        : "text-gray-600 hover:bg-gray-50",
                    )}
                  >
                    {item.icon && <item.icon className="h-5 w-5" />}
                    <span>{item.label}</span>
                  </button>
                ) : (
                  <NavLink
                    to={item.href}
                    // ✅ NavLink gives you active state that updates automatically
                    className={({ isActive: rrActive }) =>
                      cn(
                        "flex items-center gap-3 rounded-xl px-3 py-2 text-sm",
                        rrActive
                          ? "bg-black text-white"
                          : "text-gray-600 hover:bg-gray-50",
                      )
                    }
                    // ✅ makes "/" only active on exact "/"
                    end={item.href === "/"}
                  >
                    {item.icon && <item.icon className="h-5 w-5" />}
                    <span>{item.label}</span>

                    {item.badge != null && (
                      <span className="ml-auto">
                        {typeof item.badge === "number" ? (
                          <span className="rounded-full bg-gray-200 px-2 py-0.5 text-xs text-gray-700">
                            {item.badge}
                          </span>
                        ) : (
                          item.badge
                        )}
                      </span>
                    )}
                  </NavLink>
                )}

                {hasChildren && isOpen && (
                  <ul className="ml-6 mt-1 space-y-1">
                    {item.items!.map((child) => (
                      <li key={child.href}>
                        <NavLink
                          to={child.href}
                          className={({ isActive }) =>
                            cn(
                              "flex items-center gap-2 rounded-lg px-3 py-2 text-sm",
                              isActive
                                ? "bg-gray-200 text-black"
                                : "text-gray-600 hover:bg-gray-50",
                            )
                          }
                          end
                        >
                          {child.icon && <child.icon className="h-4 w-4" />}
                          <span>{child.label}</span>

                          {child.badge != null && (
                            <span className="ml-auto">
                              {typeof child.badge === "number" ? (
                                <span className="rounded-full bg-gray-200 px-2 py-0.5 text-xs text-gray-700">
                                  {child.badge}
                                </span>
                              ) : (
                                child.badge
                              )}
                            </span>
                          )}
                        </NavLink>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Footer */}
      {footerItems.length > 0 && (
        <div className="border-t border-gray-200 p-2">
          {footerItems.map((item) => (
            <NavLink
              key={item.href}
              to={item.href}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2 text-sm",
                  isActive
                    ? "bg-gray-100 text-black"
                    : "text-gray-600 hover:bg-gray-50",
                )
              }
              end={item.href === "/"}
            >
              {item.icon && <item.icon className="h-5 w-5" />}
              <span>{item.label}</span>
            </NavLink>
          ))}
        </div>
      )}
    </aside>
  );
}
