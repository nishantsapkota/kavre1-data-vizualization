export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      voters: {
        Row: {
          age: number | null
          booth: string | null
          created_at: string
          gender: string | null
          id: number
          local_unit: string | null
          name: string | null
          parent_name: string | null
          search_text: string | null
          spouse: string
          voter_id: string | null
          ward: number | null
        }
        Insert: {
          age?: number | null
          booth?: string | null
          created_at?: string
          gender?: string | null
          id?: number
          local_unit?: string | null
          name?: string | null
          parent_name?: string | null
          search_text?: string | null
          spouse: string
          voter_id?: string | null
          ward?: number | null
        }
        Update: {
          age?: number | null
          booth?: string | null
          created_at?: string
          gender?: string | null
          id?: number
          local_unit?: string | null
          name?: string | null
          parent_name?: string | null
          search_text?: string | null
          spouse?: string
          voter_id?: string | null
          ward?: number | null
        }
        Relationships: []
      }
    }
    Views: {
      voter_cube: {
        Row: {
          age_bin: string | null
          age_sum: number | null
          booth: string | null
          cnt: number | null
          gender3: string | null
          known_age_cnt: number | null
          local_unit: string | null
          max_age: number | null
          min_age: number | null
          unknown_age_cnt: number | null
          unknown_gender_cnt: number | null
          ward: number | null
        }
        Relationships: []
      }
    }
    Functions: {
      show_limit: { Args: never; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
      voter_analytics_age_bins: {
        Args: {
          p_age_max?: number
          p_age_min?: number
          p_booth?: string
          p_gender?: string[]
          p_local_unit?: string
          p_q?: string
          p_ward?: number
        }
        Returns: {
          name: string
          value: number
        }[]
      }
      voter_analytics_booth: {
        Args: {
          p_age_max?: number
          p_age_min?: number
          p_booth?: string
          p_gender?: string[]
          p_local_unit?: string
          p_q?: string
          p_ward?: number
        }
        Returns: {
          name: string
          value: number
        }[]
      }
      voter_analytics_distincts: {
        Args: never
        Returns: {
          booths: string[]
          genders: string[]
          local_units: string[]
          wards: number[]
        }[]
      }
      voter_analytics_gender: {
        Args: {
          p_age_max?: number
          p_age_min?: number
          p_booth?: string
          p_gender?: string[]
          p_local_unit?: string
          p_q?: string
          p_ward?: number
        }
        Returns: {
          name: string
          value: number
        }[]
      }
      voter_analytics_kpis: {
        Args: {
          p_age_max?: number
          p_age_min?: number
          p_booth?: string
          p_gender?: string[]
          p_local_unit?: string
          p_q?: string
          p_ward?: number
        }
        Returns: {
          avg_age: number
          known_age: number
          max_age: number
          min_age: number
          total: number
        }[]
      }
      voter_analytics_local_unit: {
        Args: {
          p_age_max?: number
          p_age_min?: number
          p_booth?: string
          p_gender?: string[]
          p_local_unit?: string
          p_q?: string
          p_ward?: number
        }
        Returns: {
          name: string
          value: number
        }[]
      }
      voter_analytics_report: {
        Args: {
          age_max?: number
          age_min?: number
          booths?: string[]
          genders?: string[]
          known_age_only?: boolean
          local_units?: string[]
          q?: string
          wards?: number[]
        }
        Returns: Json
      }
      voter_analytics_report_fast: {
        Args: {
          p_age_bins?: string[]
          p_booths?: string[]
          p_genders?: string[]
          p_local_units?: string[]
          p_wards?: number[]
        }
        Returns: Json
      }
      voter_analytics_report_v2: {
        Args: {
          p_age_max?: number
          p_age_min?: number
          p_booths?: string[]
          p_genders?: string[]
          p_known_age_only?: boolean
          p_local_units?: string[]
          p_q?: string
          p_wards?: number[]
        }
        Returns: Json
      }
      voter_analytics_ward: {
        Args: {
          p_age_max?: number
          p_age_min?: number
          p_booth?: string
          p_gender?: string[]
          p_local_unit?: string
          p_q?: string
          p_ward?: number
        }
        Returns: {
          name: string
          value: number
        }[]
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
