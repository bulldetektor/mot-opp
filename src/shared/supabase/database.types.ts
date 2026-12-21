
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "events": {
                  Row: {
                    "cover_image_alt": string | null,"cover_image_path": string | null,"created_at": string,"description_json": NonNullable<Json>,"directions": string,"ends_at": string,"forum_id": string,"id": string,"invitation_sent_at": string | null,"is_historical": boolean,"manual_attendee_count": number | null,"map_url": string | null,"published_at": string | null,"reminder_sent_at": string | null,"sequence": number,"slug": string,"starts_at": string,"status": string,"title": string,"updated_at": string,"venue_address": string,"venue_city": string,"venue_name": string,"venue_postal_code": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cover_image_alt"?: string | null,"cover_image_path"?: string | null,"created_at"?: string,"description_json"?: NonNullable<Json>,"directions"?: string,"ends_at": string,"forum_id": string,"id"?: string,"invitation_sent_at"?: string | null,"is_historical"?: boolean,"manual_attendee_count"?: number | null,"map_url"?: string | null,"published_at"?: string | null,"reminder_sent_at"?: string | null,"sequence"?: number,"slug": string,"starts_at": string,"status"?: string,"title": string,"updated_at"?: string,"venue_address"?: string,"venue_city"?: string,"venue_name"?: string,"venue_postal_code"?: string
                  }
                  Update: {
                    "cover_image_alt"?: string | null,"cover_image_path"?: string | null,"created_at"?: string,"description_json"?: NonNullable<Json>,"directions"?: string,"ends_at"?: string,"forum_id"?: string,"id"?: string,"invitation_sent_at"?: string | null,"is_historical"?: boolean,"manual_attendee_count"?: number | null,"map_url"?: string | null,"published_at"?: string | null,"reminder_sent_at"?: string | null,"sequence"?: number,"slug"?: string,"starts_at"?: string,"status"?: string,"title"?: string,"updated_at"?: string,"venue_address"?: string,"venue_city"?: string,"venue_name"?: string,"venue_postal_code"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "events_forum_id_fkey"
      columns: ["forum_id"]
isOneToOne: false
      referencedRelation: "forums"
      referencedColumns: ["id"]
    }
                  ]
                },"forum_memberships": {
                  Row: {
                    "consent_at": string | null,"created_at": string,"forum_id": string,"profile_id": string,"role": string,"source": string,"status": string,"status_reason": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "consent_at"?: string | null,"created_at"?: string,"forum_id": string,"profile_id": string,"role"?: string,"source": string,"status": string,"status_reason"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "consent_at"?: string | null,"created_at"?: string,"forum_id"?: string,"profile_id"?: string,"role"?: string,"source"?: string,"status"?: string,"status_reason"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "forum_memberships_forum_id_fkey"
      columns: ["forum_id"]
isOneToOne: false
      referencedRelation: "forums"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "forum_memberships_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"forums": {
                  Row: {
                    "accent_color": string | null,"created_at": string,"description": string,"id": string,"is_active": boolean,"logo_path": string | null,"name": string,"reply_to": string | null,"sender_name": string,"slug": string,"theme": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accent_color"?: string | null,"created_at"?: string,"description"?: string,"id"?: string,"is_active"?: boolean,"logo_path"?: string | null,"name": string,"reply_to"?: string | null,"sender_name": string,"slug": string,"theme"?: string
                  }
                  Update: {
                    "accent_color"?: string | null,"created_at"?: string,"description"?: string,"id"?: string,"is_active"?: boolean,"logo_path"?: string | null,"name"?: string,"reply_to"?: string | null,"sender_name"?: string,"slug"?: string,"theme"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "company": string | null,"created_at": string,"email": string,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company"?: string | null,"created_at"?: string,"email": string,"id": string,"name"?: string
                  }
                  Update: {
                    "company"?: string | null,"created_at"?: string,"email"?: string,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"rsvps": {
                  Row: {
                    "event_id": string,"id": string,"is_anonymous": boolean,"profile_id": string | null,"responded_at": string,"response": string
                  }
                  ComputedFields: never
                  Insert: {
                    "event_id": string,"id"?: string,"is_anonymous"?: boolean,"profile_id"?: string | null,"responded_at"?: string,"response": string
                  }
                  Update: {
                    "event_id"?: string,"id"?: string,"is_anonymous"?: boolean,"profile_id"?: string | null,"responded_at"?: string,"response"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "rsvps_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rsvps_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "cover_forum_id":
{ Args: { "name": string }; Returns: string
                           },
"event_attendee_list":
{ Args: { "p_event_id": string }; Returns: {
              "company": string,"email": string,"is_anonymous": boolean,"name": string,"responded_at": string
            }[]
                           },
"event_attendees_public":
{ Args: { "p_event_id": string }; Returns: {
              "is_anonymous": boolean,"is_self": boolean,"name": string
            }[]
                           },
"event_rsvp_counts":
{ Args: { "p_event_ids": (string)[] }; Returns: {
              "event_id": string,"going": number
            }[]
                           },
"follow_forum":
{ Args: { "forum_slug": string,"member_source": string }; Returns: boolean
                           },
"is_forum_organizer":
{ Args: { "p_forum_id": string }; Returns: boolean
                           },
"rsvp":
{ Args: { "p_anonymous": boolean,"p_event_id": string,"p_going": boolean,"p_name"?: string }; Returns: string
                           },
"unfollow_forum":
{ Args: { "forum_slug": string }; Returns: boolean
                           },
"venue_address_parts":
{ Args: { "addr": string }; Returns: Record<string, unknown>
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

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
