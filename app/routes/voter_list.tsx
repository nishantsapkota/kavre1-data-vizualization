import type { Route } from "./+types/home";
import { Welcome } from "../welcome/welcome";
import supabase from "~/utils/supabase-client";
import { VotersTable } from "~/components/VotersTable";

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
  return (
    <div style={{ padding: 20 }}>
      <h1 style={{ fontSize: 20, fontWeight: 600, marginBottom: 12 }}>
        Voters
      </h1>
      <VotersTable voters={loaderData.voters} />
    </div>
  );
}
