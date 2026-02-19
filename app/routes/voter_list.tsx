import type { Route } from "./+types/home";
import { Welcome } from "../welcome/welcome";
import supabase from "~/utils/supabase-client";
import { VotersTable } from "~/components/VotersTable";
import { useNavigation } from "react-router";
import { Loader2 } from "lucide-react";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "New React Router App" },
    { name: "description", content: "Welcome to React Router!" },
  ];
}

export async function loader({ params }: Route.LoaderArgs) {
  const { data, error } = await supabase.from("voters").select();

  if (error) {
    console.error("Error fetching voters:", error);
    return { voters: [] };
  }

  return { voters: data };
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const navigation = useNavigation();
  const isLoading =
    navigation.state === "loading" || navigation.state === "submitting";
  return (
    <div style={{ padding: 20 }}>
      {isLoading && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-white/60">
          <div className="inline-flex items-center gap-3 rounded-lg bg-white px-4 py-2 shadow">
            <Loader2 className="h-5 w-5 animate-spin text-gray-700" />
            <span className="text-sm font-medium text-gray-700">Loading…</span>
          </div>
        </div>
      )}
      <h1 style={{ fontSize: 20, fontWeight: 600, marginBottom: 12 }}>
        Voters
      </h1>
      <VotersTable voters={loaderData.voters} />
    </div>
  );
}
