import {
  type RouteConfig,
  index,
  layout,
  route,
} from "@react-router/dev/routes";

export default [
  layout("layouts/default.tsx", [
    index("routes/analytics.tsx"),
    route("voter_list", "routes/voter_list.tsx"),
  ]),
] satisfies RouteConfig;
