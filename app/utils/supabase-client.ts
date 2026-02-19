import { createClient } from "@supabase/supabase-js";
import type { Database } from "~/types/database.types";

const supabase = createClient<Database>(
  "https://umvttzknmzexazozdsar.supabase.co",
  "sb_publishable_OfrENwnrbCG0SIjcPdgjsA_smLN4kFX",
);

export default supabase;
