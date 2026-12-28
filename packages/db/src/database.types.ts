
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "absence_alerts": {
                  Row: {
                    "church_id": string,"community_id": string,"created_at": string,"created_for_date": string,"for_person_id": string,"id": string,"membership_id": string,"status": string,"weeks_absent": number
                  }
                  ComputedFields: never
                  Insert: {
                    "church_id": string,"community_id": string,"created_at"?: string,"created_for_date": string,"for_person_id": string,"id"?: string,"membership_id": string,"status"?: string,"weeks_absent": number
                  }
                  Update: {
                    "church_id"?: string,"community_id"?: string,"created_at"?: string,"created_for_date"?: string,"for_person_id"?: string,"id"?: string,"membership_id"?: string,"status"?: string,"weeks_absent"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "absence_alerts_community_id_church_id_membership_id_fkey"
      columns: ["community_id","church_id","membership_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["community_id","church_id","id"]
    },{
      foreignKeyName: "absence_alerts_community_id_for_person_id_fkey"
      columns: ["community_id","for_person_id"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"absence_notices": {
                  Row: {
                    "archived_at": string | null,"church_id": string,"community_id": string,"created_at": string,"ends_on": string,"id": string,"kind": string,"membership_id": string,"person_id": string,"starts_on": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"church_id": string,"community_id": string,"created_at"?: string,"ends_on": string,"id"?: string,"kind": string,"membership_id": string,"person_id": string,"starts_on": string
                  }
                  Update: {
                    "archived_at"?: string | null,"church_id"?: string,"community_id"?: string,"created_at"?: string,"ends_on"?: string,"id"?: string,"kind"?: string,"membership_id"?: string,"person_id"?: string,"starts_on"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "absence_notices_community_id_church_id_membership_id_fkey"
      columns: ["community_id","church_id","membership_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["community_id","church_id","id"]
    },{
      foreignKeyName: "absence_notices_community_id_person_id_fkey"
      columns: ["community_id","person_id"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"admin_notification_reads": {
                  Row: {
                    "church_id": string,"community_id": string,"id": string,"item_id": string,"kind": string,"person_id": string,"read_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "church_id": string,"community_id": string,"id"?: string,"item_id": string,"kind": string,"person_id": string,"read_at"?: string
                  }
                  Update: {
                    "church_id"?: string,"community_id"?: string,"id"?: string,"item_id"?: string,"kind"?: string,"person_id"?: string,"read_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "admin_notification_reads_community_id_person_id_fkey"
      columns: ["community_id","person_id"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"attendance_sync_receipts": {
                  Row: {
                    "attendance_id": string,"church_id": string,"community_id": string,"created_at": string,"id": string,"person_id": string,"recorded_by": string,"service_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attendance_id": string,"church_id": string,"community_id": string,"created_at"?: string,"id": string,"person_id": string,"recorded_by": string,"service_id": string
                  }
                  Update: {
                    "attendance_id"?: string,"church_id"?: string,"community_id"?: string,"created_at"?: string,"id"?: string,"person_id"?: string,"recorded_by"?: string,"service_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "attendance_sync_receipts_community_id_church_id_attendance_fkey"
      columns: ["community_id","church_id","attendance_id"]
isOneToOne: false
      referencedRelation: "attendances"
      referencedColumns: ["community_id","church_id","id"]
    },{
      foreignKeyName: "attendance_sync_receipts_community_id_church_id_service_id_fkey"
      columns: ["community_id","church_id","service_id"]
isOneToOne: false
      referencedRelation: "services"
      referencedColumns: ["community_id","church_id","id"]
    },{
      foreignKeyName: "attendance_sync_receipts_community_id_person_id_fkey"
      columns: ["community_id","person_id"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    },{
      foreignKeyName: "attendance_sync_receipts_community_id_recorded_by_fkey"
      columns: ["community_id","recorded_by"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"attendances": {
                  Row: {
                    "archived_at": string | null,"church_id": string,"client_id": string | null,"community_id": string,"correction_reason": string | null,"created_at": string,"id": string,"is_visitor": boolean,"method": string,"person_id": string,"recorded_at": string,"recorded_by": string | null,"service_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"church_id": string,"client_id"?: string | null,"community_id": string,"correction_reason"?: string | null,"created_at"?: string,"id"?: string,"is_visitor": boolean,"method": string,"person_id": string,"recorded_at"?: string,"recorded_by"?: string | null,"service_id": string
                  }
                  Update: {
                    "archived_at"?: string | null,"church_id"?: string,"client_id"?: string | null,"community_id"?: string,"correction_reason"?: string | null,"created_at"?: string,"id"?: string,"is_visitor"?: boolean,"method"?: string,"person_id"?: string,"recorded_at"?: string,"recorded_by"?: string | null,"service_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "attendances_community_id_church_id_service_id_fkey"
      columns: ["community_id","church_id","service_id"]
isOneToOne: false
      referencedRelation: "services"
      referencedColumns: ["community_id","church_id","id"]
    },{
      foreignKeyName: "attendances_community_id_person_id_fkey"
      columns: ["community_id","person_id"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    },{
      foreignKeyName: "attendances_community_id_recorded_by_fkey"
      columns: ["community_id","recorded_by"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"audit_log": {
                  Row: {
                    "action": string,"actor_db_role": string,"actor_person_id": string | null,"actor_user_id": string | null,"after": Json | null,"at": string,"before": Json | null,"church_id": string | null,"community_id": string,"id": string,"masked": boolean,"row_id": string,"table_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_db_role": string,"actor_person_id"?: string | null,"actor_user_id"?: string | null,"after"?: Json | null,"at"?: string,"before"?: Json | null,"church_id"?: string | null,"community_id": string,"id"?: string,"masked"?: boolean,"row_id": string,"table_name": string
                  }
                  Update: {
                    "action"?: string,"actor_db_role"?: string,"actor_person_id"?: string | null,"actor_user_id"?: string | null,"after"?: Json | null,"at"?: string,"before"?: Json | null,"church_id"?: string | null,"community_id"?: string,"id"?: string,"masked"?: boolean,"row_id"?: string,"table_name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"badge_awards": {
                  Row: {
                    "archived_at": string | null,"awarded_at": string,"awarded_by": string | null,"badge_rule_id": string,"church_id": string,"community_id": string,"id": string,"person_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"awarded_at"?: string,"awarded_by"?: string | null,"badge_rule_id": string,"church_id": string,"community_id": string,"id"?: string,"person_id": string
                  }
                  Update: {
                    "archived_at"?: string | null,"awarded_at"?: string,"awarded_by"?: string | null,"badge_rule_id"?: string,"church_id"?: string,"community_id"?: string,"id"?: string,"person_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "badge_awards_community_id_awarded_by_fkey"
      columns: ["community_id","awarded_by"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    },{
      foreignKeyName: "badge_awards_community_id_church_id_badge_rule_id_fkey"
      columns: ["community_id","church_id","badge_rule_id"]
isOneToOne: false
      referencedRelation: "badge_rules"
      referencedColumns: ["community_id","church_id","id"]
    },{
      foreignKeyName: "badge_awards_community_id_person_id_fkey"
      columns: ["community_id","person_id"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"badge_rules": {
                  Row: {
                    "archived_at": string | null,"church_id": string,"community_id": string,"condition_type": string | null,"created_at": string,"icon": string,"id": string,"manual": boolean,"message": string | null,"name": string,"threshold": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"church_id": string,"community_id": string,"condition_type"?: string | null,"created_at"?: string,"icon": string,"id"?: string,"manual"?: boolean,"message"?: string | null,"name": string,"threshold"?: number | null
                  }
                  Update: {
                    "archived_at"?: string | null,"church_id"?: string,"community_id"?: string,"condition_type"?: string | null,"created_at"?: string,"icon"?: string,"id"?: string,"manual"?: boolean,"message"?: string | null,"name"?: string,"threshold"?: number | null
                  }
                  Relationships: [
                    
                  ]
                },"church_public_codes": {
                  Row: {
                    "church_id": string,"code": string,"community_id": string,"created_at": string,"created_by_person_id": string,"id": string,"revoked_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "church_id": string,"code": string,"community_id": string,"created_at"?: string,"created_by_person_id": string,"id"?: string,"revoked_at"?: string | null
                  }
                  Update: {
                    "church_id"?: string,"code"?: string,"community_id"?: string,"created_at"?: string,"created_by_person_id"?: string,"id"?: string,"revoked_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "church_public_codes_community_id_created_by_person_id_fkey"
      columns: ["community_id","created_by_person_id"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"church_settings": {
                  Row: {
                    "absence_threshold": number,"church_id": string,"community_id": string,"created_at": string,"dept_join_policy": string,"id": string,"membership_requirements": NonNullable<Json>,"notes_retention_years": number,"streak": NonNullable<Json>,"youth_autonomy_age": number
                  }
                  ComputedFields: never
                  Insert: {
                    "absence_threshold"?: number,"church_id": string,"community_id": string,"created_at"?: string,"dept_join_policy"?: string,"id"?: string,"membership_requirements"?: NonNullable<Json>,"notes_retention_years"?: number,"streak"?: NonNullable<Json>,"youth_autonomy_age"?: number
                  }
                  Update: {
                    "absence_threshold"?: number,"church_id"?: string,"community_id"?: string,"created_at"?: string,"dept_join_policy"?: string,"id"?: string,"membership_requirements"?: NonNullable<Json>,"notes_retention_years"?: number,"streak"?: NonNullable<Json>,"youth_autonomy_age"?: number
                  }
                  Relationships: [
                    
                  ]
                },"church_trusted_contacts": {
                  Row: {
                    "added_by": string,"archived_at": string | null,"archived_by": string | null,"church_id": string,"community_id": string,"created_at": string,"id": string,"membership_id": string,"note": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_by": string,"archived_at"?: string | null,"archived_by"?: string | null,"church_id": string,"community_id": string,"created_at"?: string,"id"?: string,"membership_id": string,"note": string
                  }
                  Update: {
                    "added_by"?: string,"archived_at"?: string | null,"archived_by"?: string | null,"church_id"?: string,"community_id"?: string,"created_at"?: string,"id"?: string,"membership_id"?: string,"note"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "church_trusted_contacts_community_id_church_id_membership__fkey"
      columns: ["community_id","church_id","membership_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["community_id","church_id","id"]
    }
                  ]
                },"daily_verses": {
                  Row: {
                    "day_of_year": number,"locale": string,"reference": string,"text": string
                  }
                  ComputedFields: never
                  Insert: {
                    "day_of_year": number,"locale": string,"reference": string,"text": string
                  }
                  Update: {
                    "day_of_year"?: number,"locale"?: string,"reference"?: string,"text"?: string
                  }
                  Relationships: [
                    
                  ]
                },"data_exports": {
                  Row: {
                    "church_id": string,"community_id": string,"exported_at": string,"exported_by": string,"filters": NonNullable<Json>,"id": string,"kind": string,"row_count": number
                  }
                  ComputedFields: never
                  Insert: {
                    "church_id": string,"community_id": string,"exported_at"?: string,"exported_by": string,"filters": NonNullable<Json>,"id"?: string,"kind": string,"row_count": number
                  }
                  Update: {
                    "church_id"?: string,"community_id"?: string,"exported_at"?: string,"exported_by"?: string,"filters"?: NonNullable<Json>,"id"?: string,"kind"?: string,"row_count"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "data_exports_community_id_exported_by_fkey"
      columns: ["community_id","exported_by"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"departments": {
                  Row: {
                    "archived_at": string | null,"church_id": string,"community_id": string,"created_at": string,"description": string | null,"icon": string | null,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"church_id": string,"community_id": string,"created_at"?: string,"description"?: string | null,"icon"?: string | null,"id"?: string,"name": string
                  }
                  Update: {
                    "archived_at"?: string | null,"church_id"?: string,"community_id"?: string,"created_at"?: string,"description"?: string | null,"icon"?: string | null,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"donation_categories": {
                  Row: {
                    "archived_at": string | null,"church_id": string,"community_id": string,"created_at": string,"id": string,"name": string,"position": number
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"church_id": string,"community_id": string,"created_at"?: string,"id"?: string,"name": string,"position"?: number
                  }
                  Update: {
                    "archived_at"?: string | null,"church_id"?: string,"community_id"?: string,"created_at"?: string,"id"?: string,"name"?: string,"position"?: number
                  }
                  Relationships: [
                    
                  ]
                },"donations": {
                  Row: {
                    "amount_cents": number,"archived_at": string | null,"category_id": string,"church_id": string,"community_id": string,"created_at": string,"currency": string,"donated_on": string,"id": string,"payment_method_id": string,"person_id": string | null,"recorded_by": string,"service_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents": number,"archived_at"?: string | null,"category_id": string,"church_id": string,"community_id": string,"created_at"?: string,"currency": string,"donated_on": string,"id"?: string,"payment_method_id": string,"person_id"?: string | null,"recorded_by": string,"service_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "amount_cents"?: number,"archived_at"?: string | null,"category_id"?: string,"church_id"?: string,"community_id"?: string,"created_at"?: string,"currency"?: string,"donated_on"?: string,"id"?: string,"payment_method_id"?: string,"person_id"?: string | null,"recorded_by"?: string,"service_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "donations_community_id_church_id_category_id_fkey"
      columns: ["community_id","church_id","category_id"]
isOneToOne: false
      referencedRelation: "donation_categories"
      referencedColumns: ["community_id","church_id","id"]
    },{
      foreignKeyName: "donations_community_id_church_id_payment_method_id_fkey"
      columns: ["community_id","church_id","payment_method_id"]
isOneToOne: false
      referencedRelation: "payment_methods"
      referencedColumns: ["community_id","church_id","id"]
    },{
      foreignKeyName: "donations_community_id_church_id_service_id_fkey"
      columns: ["community_id","church_id","service_id"]
isOneToOne: false
      referencedRelation: "services"
      referencedColumns: ["community_id","church_id","id"]
    },{
      foreignKeyName: "donations_community_id_person_id_fkey"
      columns: ["community_id","person_id"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    },{
      foreignKeyName: "donations_community_id_recorded_by_fkey"
      columns: ["community_id","recorded_by"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"emergency_replacements": {
                  Row: {
                    "applied_at": string | null,"applied_by": string | null,"cancel_reason": string | null,"cancelled_at": string | null,"cancelled_by": string | null,"church_id": string,"community_id": string,"confirmed_at": string | null,"confirmed_by": string | null,"confirmed_channel": string | null,"confirmed_contact_id": string | null,"created_at": string,"effective_after": string,"id": string,"incoming_person_id": string,"new_role_id": string | null,"outgoing_role_id": string,"reason": string,"requested_at": string,"requested_by": string,"role": string
                  }
                  ComputedFields: never
                  Insert: {
                    "applied_at"?: string | null,"applied_by"?: string | null,"cancel_reason"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"church_id": string,"community_id": string,"confirmed_at"?: string | null,"confirmed_by"?: string | null,"confirmed_channel"?: string | null,"confirmed_contact_id"?: string | null,"created_at"?: string,"effective_after": string,"id"?: string,"incoming_person_id": string,"new_role_id"?: string | null,"outgoing_role_id": string,"reason": string,"requested_at"?: string,"requested_by": string,"role": string
                  }
                  Update: {
                    "applied_at"?: string | null,"applied_by"?: string | null,"cancel_reason"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"church_id"?: string,"community_id"?: string,"confirmed_at"?: string | null,"confirmed_by"?: string | null,"confirmed_channel"?: string | null,"confirmed_contact_id"?: string | null,"created_at"?: string,"effective_after"?: string,"id"?: string,"incoming_person_id"?: string,"new_role_id"?: string | null,"outgoing_role_id"?: string,"reason"?: string,"requested_at"?: string,"requested_by"?: string,"role"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "emergency_replacements_community_id_incoming_person_id_fkey"
      columns: ["community_id","incoming_person_id"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    },{
      foreignKeyName: "emergency_replacements_confirmed_contact_id_fkey"
      columns: ["confirmed_contact_id"]
isOneToOne: false
      referencedRelation: "church_trusted_contacts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "emergency_replacements_new_role_id_fkey"
      columns: ["new_role_id"]
isOneToOne: false
      referencedRelation: "member_roles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "emergency_replacements_outgoing_role_id_fkey"
      columns: ["outgoing_role_id"]
isOneToOne: false
      referencedRelation: "member_roles"
      referencedColumns: ["id"]
    }
                  ]
                },"feedback": {
                  Row: {
                    "archived_at": string | null,"church_id": string,"community_id": string,"created_at": string,"id": string,"message": string,"page": string,"person_id": string,"severity": string | null,"status": string,"triaged_at": string | null,"triaged_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"church_id": string,"community_id": string,"created_at"?: string,"id"?: string,"message": string,"page": string,"person_id": string,"severity"?: string | null,"status"?: string,"triaged_at"?: string | null,"triaged_by"?: string | null
                  }
                  Update: {
                    "archived_at"?: string | null,"church_id"?: string,"community_id"?: string,"created_at"?: string,"id"?: string,"message"?: string,"page"?: string,"person_id"?: string,"severity"?: string | null,"status"?: string,"triaged_at"?: string | null,"triaged_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "feedback_community_id_person_id_fkey"
      columns: ["community_id","person_id"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    },{
      foreignKeyName: "feedback_community_id_triaged_by_fkey"
      columns: ["community_id","triaged_by"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"group_members": {
                  Row: {
                    "church_id": string,"community_id": string,"created_at": string,"decided_at": string | null,"decided_by_person_id": string | null,"group_id": string,"group_type": string,"id": string,"membership_id": string,"requested_at": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "church_id": string,"community_id": string,"created_at"?: string,"decided_at"?: string | null,"decided_by_person_id"?: string | null,"group_id": string,"group_type": string,"id"?: string,"membership_id": string,"requested_at"?: string,"status"?: string
                  }
                  Update: {
                    "church_id"?: string,"community_id"?: string,"created_at"?: string,"decided_at"?: string | null,"decided_by_person_id"?: string | null,"group_id"?: string,"group_type"?: string,"id"?: string,"membership_id"?: string,"requested_at"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "group_members_community_id_church_id_membership_id_fkey"
      columns: ["community_id","church_id","membership_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["community_id","church_id","id"]
    },{
      foreignKeyName: "group_members_community_id_decided_by_person_id_fkey"
      columns: ["community_id","decided_by_person_id"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"household_members": {
                  Row: {
                    "archived_at": string | null,"church_id": string,"community_id": string,"created_at": string,"household_id": string,"id": string,"parental_consent_at": string | null,"person_id": string,"relation": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"church_id": string,"community_id": string,"created_at"?: string,"household_id": string,"id"?: string,"parental_consent_at"?: string | null,"person_id": string,"relation": string
                  }
                  Update: {
                    "archived_at"?: string | null,"church_id"?: string,"community_id"?: string,"created_at"?: string,"household_id"?: string,"id"?: string,"parental_consent_at"?: string | null,"person_id"?: string,"relation"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "household_members_community_id_church_id_household_id_fkey"
      columns: ["community_id","church_id","household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["community_id","church_id","id"]
    },{
      foreignKeyName: "household_members_community_id_person_id_fkey"
      columns: ["community_id","person_id"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"households": {
                  Row: {
                    "archived_at": string | null,"church_id": string,"community_id": string,"created_at": string,"id": string,"responsible_person_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"church_id": string,"community_id": string,"created_at"?: string,"id"?: string,"responsible_person_id": string
                  }
                  Update: {
                    "archived_at"?: string | null,"church_id"?: string,"community_id"?: string,"created_at"?: string,"id"?: string,"responsible_person_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "households_community_id_responsible_person_id_fkey"
      columns: ["community_id","responsible_person_id"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"inventory_items": {
                  Row: {
                    "archived_at": string | null,"category": string | null,"church_id": string,"community_id": string,"created_at": string,"id": string,"location": string | null,"name": string,"quantity": number
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"category"?: string | null,"church_id": string,"community_id": string,"created_at"?: string,"id"?: string,"location"?: string | null,"name": string,"quantity"?: number
                  }
                  Update: {
                    "archived_at"?: string | null,"category"?: string | null,"church_id"?: string,"community_id"?: string,"created_at"?: string,"id"?: string,"location"?: string | null,"name"?: string,"quantity"?: number
                  }
                  Relationships: [
                    
                  ]
                },"inventory_movements": {
                  Row: {
                    "church_id": string,"community_id": string,"id": string,"item_id": string,"quantity_change": number,"reason": string | null,"recorded_at": string,"recorded_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "church_id": string,"community_id": string,"id"?: string,"item_id": string,"quantity_change": number,"reason"?: string | null,"recorded_at"?: string,"recorded_by"?: string | null
                  }
                  Update: {
                    "church_id"?: string,"community_id"?: string,"id"?: string,"item_id"?: string,"quantity_change"?: number,"reason"?: string | null,"recorded_at"?: string,"recorded_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "inventory_movements_community_id_church_id_item_id_fkey"
      columns: ["community_id","church_id","item_id"]
isOneToOne: false
      referencedRelation: "inventory_items"
      referencedColumns: ["community_id","church_id","id"]
    },{
      foreignKeyName: "inventory_movements_community_id_recorded_by_fkey"
      columns: ["community_id","recorded_by"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"invitations": {
                  Row: {
                    "church_id": string,"community_id": string,"created_at": string,"email": string,"expires_at": string,"first_name": string,"id": string,"invited_by_person_id": string | null,"last_name": string,"revoked_at": string | null,"role": Database["public"]['Enums']["app_role"],"scope_id": string | null,"scope_type": string,"token_hash": string,"used_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "church_id": string,"community_id": string,"created_at"?: string,"email": string,"expires_at": string,"first_name": string,"id"?: string,"invited_by_person_id"?: string | null,"last_name": string,"revoked_at"?: string | null,"role": Database["public"]['Enums']["app_role"],"scope_id"?: string | null,"scope_type"?: string,"token_hash": string,"used_at"?: string | null
                  }
                  Update: {
                    "church_id"?: string,"community_id"?: string,"created_at"?: string,"email"?: string,"expires_at"?: string,"first_name"?: string,"id"?: string,"invited_by_person_id"?: string | null,"last_name"?: string,"revoked_at"?: string | null,"role"?: Database["public"]['Enums']["app_role"],"scope_id"?: string | null,"scope_type"?: string,"token_hash"?: string,"used_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "invitations_community_id_invited_by_person_id_fkey"
      columns: ["community_id","invited_by_person_id"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"live_platforms": {
                  Row: {
                    "archived_at": string | null,"church_id": string,"community_id": string,"created_at": string,"id": string,"name": string,"position": number,"url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"church_id": string,"community_id": string,"created_at"?: string,"id"?: string,"name": string,"position"?: number,"url": string
                  }
                  Update: {
                    "archived_at"?: string | null,"church_id"?: string,"community_id"?: string,"created_at"?: string,"id"?: string,"name"?: string,"position"?: number,"url"?: string
                  }
                  Relationships: [
                    
                  ]
                },"live_sessions": {
                  Row: {
                    "church_id": string,"community_id": string,"ended_at": string | null,"ended_by": string | null,"id": string,"platform_ids": (string)[],"started_at": string,"started_by": string
                  }
                  ComputedFields: never
                  Insert: {
                    "church_id": string,"community_id": string,"ended_at"?: string | null,"ended_by"?: string | null,"id"?: string,"platform_ids": (string)[],"started_at"?: string,"started_by": string
                  }
                  Update: {
                    "church_id"?: string,"community_id"?: string,"ended_at"?: string | null,"ended_by"?: string | null,"id"?: string,"platform_ids"?: (string)[],"started_at"?: string,"started_by"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "live_sessions_community_id_ended_by_fkey"
      columns: ["community_id","ended_by"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    },{
      foreignKeyName: "live_sessions_community_id_started_by_fkey"
      columns: ["community_id","started_by"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"lockout_alerts": {
                  Row: {
                    "community_id": string,"email_hash": string,"id": string,"sent_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "community_id": string,"email_hash": string,"id"?: string,"sent_at"?: string
                  }
                  Update: {
                    "community_id"?: string,"email_hash"?: string,"id"?: string,"sent_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"login_attempts": {
                  Row: {
                    "cleared_at": string | null,"email_hash": string,"failed_at": string,"id": string,"kind": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cleared_at"?: string | null,"email_hash": string,"failed_at"?: string,"id"?: string,"kind": string
                  }
                  Update: {
                    "cleared_at"?: string | null,"email_hash"?: string,"failed_at"?: string,"id"?: string,"kind"?: string
                  }
                  Relationships: [
                    
                  ]
                },"member_cards": {
                  Row: {
                    "church_id": string,"community_id": string,"created_at": string,"id": string,"kind": string,"membership_id": string,"revoked_at": string | null,"token_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "church_id": string,"community_id": string,"created_at"?: string,"id"?: string,"kind"?: string,"membership_id": string,"revoked_at"?: string | null,"token_hash": string
                  }
                  Update: {
                    "church_id"?: string,"community_id"?: string,"created_at"?: string,"id"?: string,"kind"?: string,"membership_id"?: string,"revoked_at"?: string | null,"token_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "member_cards_community_id_church_id_membership_id_fkey"
      columns: ["community_id","church_id","membership_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["community_id","church_id","id"]
    }
                  ]
                },"member_invitations": {
                  Row: {
                    "approved_at": string | null,"approved_by_person_id": string | null,"church_id": string,"community_id": string,"created_at": string,"email": string,"expires_at": string,"id": string,"invited_by_person_id": string,"membership_id": string | null,"requires_approval": boolean,"revoked_at": string | null,"token_hash": string,"used_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string | null,"approved_by_person_id"?: string | null,"church_id": string,"community_id": string,"created_at"?: string,"email": string,"expires_at"?: string,"id"?: string,"invited_by_person_id": string,"membership_id"?: string | null,"requires_approval"?: boolean,"revoked_at"?: string | null,"token_hash": string,"used_at"?: string | null
                  }
                  Update: {
                    "approved_at"?: string | null,"approved_by_person_id"?: string | null,"church_id"?: string,"community_id"?: string,"created_at"?: string,"email"?: string,"expires_at"?: string,"id"?: string,"invited_by_person_id"?: string,"membership_id"?: string | null,"requires_approval"?: boolean,"revoked_at"?: string | null,"token_hash"?: string,"used_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "member_invitations_community_id_approved_by_person_id_fkey"
      columns: ["community_id","approved_by_person_id"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    },{
      foreignKeyName: "member_invitations_community_id_church_id_membership_id_fkey"
      columns: ["community_id","church_id","membership_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["community_id","church_id","id"]
    },{
      foreignKeyName: "member_invitations_community_id_invited_by_person_id_fkey"
      columns: ["community_id","invited_by_person_id"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"member_roles": {
                  Row: {
                    "archived_at": string | null,"church_id": string,"community_id": string,"created_at": string,"granted_at": string,"id": string,"is_lead": boolean,"membership_id": string,"role": Database["public"]['Enums']["app_role"],"scope_id": string | null,"scope_type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"church_id": string,"community_id": string,"created_at"?: string,"granted_at"?: string,"id"?: string,"is_lead"?: boolean,"membership_id": string,"role": Database["public"]['Enums']["app_role"],"scope_id"?: string | null,"scope_type"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"church_id"?: string,"community_id"?: string,"created_at"?: string,"granted_at"?: string,"id"?: string,"is_lead"?: boolean,"membership_id"?: string,"role"?: Database["public"]['Enums']["app_role"],"scope_id"?: string | null,"scope_type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "member_roles_community_id_church_id_membership_id_fkey"
      columns: ["community_id","church_id","membership_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["community_id","church_id","id"]
    }
                  ]
                },"membership_status_history": {
                  Row: {
                    "changed_at": string,"changed_by_person_id": string | null,"church_id": string,"community_id": string,"id": string,"membership_id": string,"new_status": Database["public"]['Enums']["membership_status"],"old_status": Database["public"]['Enums']["membership_status"] | null,"reason": string
                  }
                  ComputedFields: never
                  Insert: {
                    "changed_at"?: string,"changed_by_person_id"?: string | null,"church_id": string,"community_id": string,"id"?: string,"membership_id": string,"new_status": Database["public"]['Enums']["membership_status"],"old_status"?: Database["public"]['Enums']["membership_status"] | null,"reason"?: string
                  }
                  Update: {
                    "changed_at"?: string,"changed_by_person_id"?: string | null,"church_id"?: string,"community_id"?: string,"id"?: string,"membership_id"?: string,"new_status"?: Database["public"]['Enums']["membership_status"],"old_status"?: Database["public"]['Enums']["membership_status"] | null,"reason"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "membership_status_history_community_id_changed_by_person_i_fkey"
      columns: ["community_id","changed_by_person_id"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    },{
      foreignKeyName: "membership_status_history_community_id_church_id_membershi_fkey"
      columns: ["community_id","church_id","membership_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["community_id","church_id","id"]
    }
                  ]
                },"membership_steps": {
                  Row: {
                    "archived_at": string | null,"church_id": string,"community_id": string,"completed_on": string,"created_at": string,"id": string,"membership_id": string,"recorded_by_person_id": string | null,"step_key": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"church_id": string,"community_id": string,"completed_on"?: string,"created_at"?: string,"id"?: string,"membership_id": string,"recorded_by_person_id"?: string | null,"step_key": string
                  }
                  Update: {
                    "archived_at"?: string | null,"church_id"?: string,"community_id"?: string,"completed_on"?: string,"created_at"?: string,"id"?: string,"membership_id"?: string,"recorded_by_person_id"?: string | null,"step_key"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "membership_steps_community_id_church_id_membership_id_fkey"
      columns: ["community_id","church_id","membership_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["community_id","church_id","id"]
    },{
      foreignKeyName: "membership_steps_community_id_recorded_by_person_id_fkey"
      columns: ["community_id","recorded_by_person_id"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"memberships": {
                  Row: {
                    "archived_at": string | null,"church_id": string,"community_id": string,"consent_at": string | null,"consent_by_person_id": string | null,"consent_version": string | null,"created_at": string,"email_announcements": boolean,"email_announcements_changed_at": string | null,"heard_from": string | null,"id": string,"is_home_church": boolean,"joined_at": string,"person_id": string,"status": Database["public"]['Enums']["membership_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"church_id": string,"community_id": string,"consent_at"?: string | null,"consent_by_person_id"?: string | null,"consent_version"?: string | null,"created_at"?: string,"email_announcements"?: boolean,"email_announcements_changed_at"?: string | null,"heard_from"?: string | null,"id"?: string,"is_home_church"?: boolean,"joined_at"?: string,"person_id": string,"status": Database["public"]['Enums']["membership_status"]
                  }
                  Update: {
                    "archived_at"?: string | null,"church_id"?: string,"community_id"?: string,"consent_at"?: string | null,"consent_by_person_id"?: string | null,"consent_version"?: string | null,"created_at"?: string,"email_announcements"?: boolean,"email_announcements_changed_at"?: string | null,"heard_from"?: string | null,"id"?: string,"is_home_church"?: boolean,"joined_at"?: string,"person_id"?: string,"status"?: Database["public"]['Enums']["membership_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "memberships_community_id_person_id_fkey"
      columns: ["community_id","person_id"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    },{
      foreignKeyName: "memberships_consent_by_fkey"
      columns: ["community_id","consent_by_person_id"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"message_recipients": {
                  Row: {
                    "church_id": string,"community_id": string,"created_at": string,"email_attempts": number,"email_claimed_at": string | null,"email_sent_at": string | null,"email_status": string,"id": string,"message_id": string,"person_id": string,"push_status": string,"read_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "church_id": string,"community_id": string,"created_at"?: string,"email_attempts"?: number,"email_claimed_at"?: string | null,"email_sent_at"?: string | null,"email_status"?: string,"id"?: string,"message_id": string,"person_id": string,"push_status"?: string,"read_at"?: string | null
                  }
                  Update: {
                    "church_id"?: string,"community_id"?: string,"created_at"?: string,"email_attempts"?: number,"email_claimed_at"?: string | null,"email_sent_at"?: string | null,"email_status"?: string,"id"?: string,"message_id"?: string,"person_id"?: string,"push_status"?: string,"read_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "message_recipients_community_id_church_id_message_id_fkey"
      columns: ["community_id","church_id","message_id"]
isOneToOne: false
      referencedRelation: "messages"
      referencedColumns: ["community_id","church_id","id"]
    },{
      foreignKeyName: "message_recipients_community_id_person_id_fkey"
      columns: ["community_id","person_id"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"messages": {
                  Row: {
                    "archived_at": string | null,"audience": NonNullable<Json>,"author_person_id": string,"body": string,"channels": (string)[],"church_id": string,"community_id": string,"created_at": string,"edited_at": string | null,"id": string,"sent_at": string | null,"show_on_home": boolean,"status": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"audience": NonNullable<Json>,"author_person_id": string,"body": string,"channels"?: (string)[],"church_id": string,"community_id": string,"created_at"?: string,"edited_at"?: string | null,"id"?: string,"sent_at"?: string | null,"show_on_home"?: boolean,"status"?: string,"title": string
                  }
                  Update: {
                    "archived_at"?: string | null,"audience"?: NonNullable<Json>,"author_person_id"?: string,"body"?: string,"channels"?: (string)[],"church_id"?: string,"community_id"?: string,"created_at"?: string,"edited_at"?: string | null,"id"?: string,"sent_at"?: string | null,"show_on_home"?: boolean,"status"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "messages_community_id_author_person_id_fkey"
      columns: ["community_id","author_person_id"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"mfa_recovery_codes": {
                  Row: {
                    "code_hash": string,"created_at": string,"id": string,"replaced_at": string | null,"used_at": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code_hash": string,"created_at"?: string,"id"?: string,"replaced_at"?: string | null,"used_at"?: string | null,"user_id": string
                  }
                  Update: {
                    "code_hash"?: string,"created_at"?: string,"id"?: string,"replaced_at"?: string | null,"used_at"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"monthly_reports": {
                  Row: {
                    "church_id": string,"closed_at": string | null,"community_id": string,"created_at": string,"figures": NonNullable<Json>,"id": string,"month": string
                  }
                  ComputedFields: never
                  Insert: {
                    "church_id": string,"closed_at"?: string | null,"community_id": string,"created_at"?: string,"figures"?: NonNullable<Json>,"id"?: string,"month": string
                  }
                  Update: {
                    "church_id"?: string,"closed_at"?: string | null,"community_id"?: string,"created_at"?: string,"figures"?: NonNullable<Json>,"id"?: string,"month"?: string
                  }
                  Relationships: [
                    
                  ]
                },"notification_preferences": {
                  Row: {
                    "alerts": boolean,"announcements": boolean,"church_id": string,"community_id": string,"groups": boolean,"id": string,"live": boolean,"live_during_quiet": boolean,"person_id": string,"quiet_end": string,"quiet_hours": boolean,"quiet_start": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "alerts"?: boolean,"announcements"?: boolean,"church_id": string,"community_id": string,"groups"?: boolean,"id"?: string,"live"?: boolean,"live_during_quiet"?: boolean,"person_id": string,"quiet_end"?: string,"quiet_hours"?: boolean,"quiet_start"?: string,"updated_at"?: string
                  }
                  Update: {
                    "alerts"?: boolean,"announcements"?: boolean,"church_id"?: string,"community_id"?: string,"groups"?: boolean,"id"?: string,"live"?: boolean,"live_during_quiet"?: boolean,"person_id"?: string,"quiet_end"?: string,"quiet_hours"?: boolean,"quiet_start"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_preferences_community_id_person_id_fkey"
      columns: ["community_id","person_id"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "absence_alert_id": string | null,"access_grant_id": string | null,"birthday_membership_id": string | null,"birthday_on": string | null,"church_id": string,"community_id": string,"created_at": string,"id": string,"kind": string,"live_session_id": string | null,"member_role_id": string | null,"message_id": string | null,"notice_action": string | null,"person_id": string,"read_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "absence_alert_id"?: string | null,"access_grant_id"?: string | null,"birthday_membership_id"?: string | null,"birthday_on"?: string | null,"church_id": string,"community_id": string,"created_at"?: string,"id"?: string,"kind": string,"live_session_id"?: string | null,"member_role_id"?: string | null,"message_id"?: string | null,"notice_action"?: string | null,"person_id": string,"read_at"?: string | null
                  }
                  Update: {
                    "absence_alert_id"?: string | null,"access_grant_id"?: string | null,"birthday_membership_id"?: string | null,"birthday_on"?: string | null,"church_id"?: string,"community_id"?: string,"created_at"?: string,"id"?: string,"kind"?: string,"live_session_id"?: string | null,"member_role_id"?: string | null,"message_id"?: string | null,"notice_action"?: string | null,"person_id"?: string,"read_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_access_grant_id_fkey"
      columns: ["access_grant_id"]
isOneToOne: false
      referencedRelation: "sensitive_access_grants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_birthday_fkey"
      columns: ["community_id","church_id","birthday_membership_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["community_id","church_id","id"]
    },{
      foreignKeyName: "notifications_community_id_church_id_absence_alert_id_fkey"
      columns: ["community_id","church_id","absence_alert_id"]
isOneToOne: false
      referencedRelation: "absence_alerts"
      referencedColumns: ["community_id","church_id","id"]
    },{
      foreignKeyName: "notifications_community_id_person_id_fkey"
      columns: ["community_id","person_id"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    },{
      foreignKeyName: "notifications_live_fkey"
      columns: ["community_id","church_id","live_session_id"]
isOneToOne: false
      referencedRelation: "live_sessions"
      referencedColumns: ["community_id","church_id","id"]
    },{
      foreignKeyName: "notifications_member_role_id_fkey"
      columns: ["member_role_id"]
isOneToOne: false
      referencedRelation: "member_roles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_message_fkey"
      columns: ["community_id","church_id","message_id"]
isOneToOne: false
      referencedRelation: "messages"
      referencedColumns: ["community_id","church_id","id"]
    }
                  ]
                },"pastoral_notes": {
                  Row: {
                    "author_person_id": string,"body": string,"church_id": string,"community_id": string,"created_at": string,"erase_after": string | null,"id": string,"legal_hold": boolean,"membership_id": string,"restricted": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "author_person_id": string,"body": string,"church_id": string,"community_id": string,"created_at"?: string,"erase_after"?: string | null,"id"?: string,"legal_hold"?: boolean,"membership_id": string,"restricted"?: boolean
                  }
                  Update: {
                    "author_person_id"?: string,"body"?: string,"church_id"?: string,"community_id"?: string,"created_at"?: string,"erase_after"?: string | null,"id"?: string,"legal_hold"?: boolean,"membership_id"?: string,"restricted"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "pastoral_notes_community_id_author_person_id_fkey"
      columns: ["community_id","author_person_id"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    },{
      foreignKeyName: "pastoral_notes_community_id_church_id_membership_id_fkey"
      columns: ["community_id","church_id","membership_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["community_id","church_id","id"]
    }
                  ]
                },"pastoral_visit_addenda": {
                  Row: {
                    "author_person_id": string,"body": string,"church_id": string,"community_id": string,"created_at": string,"id": string,"visit_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_person_id": string,"body": string,"church_id": string,"community_id": string,"created_at"?: string,"id"?: string,"visit_id": string
                  }
                  Update: {
                    "author_person_id"?: string,"body"?: string,"church_id"?: string,"community_id"?: string,"created_at"?: string,"id"?: string,"visit_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "pastoral_visit_addenda_community_id_author_person_id_fkey"
      columns: ["community_id","author_person_id"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    },{
      foreignKeyName: "pastoral_visit_addenda_visit_id_fkey"
      columns: ["visit_id"]
isOneToOne: false
      referencedRelation: "pastoral_visits"
      referencedColumns: ["id"]
    }
                  ]
                },"pastoral_visits": {
                  Row: {
                    "author_person_id": string,"church_id": string,"community_id": string,"created_at": string,"follow_up": string,"happened_on": string,"id": string,"kind": string,"membership_id": string,"summary": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_person_id": string,"church_id": string,"community_id": string,"created_at"?: string,"follow_up"?: string,"happened_on": string,"id"?: string,"kind": string,"membership_id": string,"summary": string
                  }
                  Update: {
                    "author_person_id"?: string,"church_id"?: string,"community_id"?: string,"created_at"?: string,"follow_up"?: string,"happened_on"?: string,"id"?: string,"kind"?: string,"membership_id"?: string,"summary"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "pastoral_visits_community_id_author_person_id_fkey"
      columns: ["community_id","author_person_id"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    },{
      foreignKeyName: "pastoral_visits_community_id_church_id_membership_id_fkey"
      columns: ["community_id","church_id","membership_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["community_id","church_id","id"]
    }
                  ]
                },"payment_methods": {
                  Row: {
                    "archived_at": string | null,"church_id": string,"community_id": string,"created_at": string,"id": string,"name": string,"position": number
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"church_id": string,"community_id": string,"created_at"?: string,"id"?: string,"name": string,"position"?: number
                  }
                  Update: {
                    "archived_at"?: string | null,"church_id"?: string,"community_id"?: string,"created_at"?: string,"id"?: string,"name"?: string,"position"?: number
                  }
                  Relationships: [
                    
                  ]
                },"persons": {
                  Row: {
                    "anonymized_at": string | null,"birth_date": string | null,"birthday_visibility": string,"community_id": string,"created_at": string,"email": string | null,"first_name": string,"id": string,"last_name": string,"locale": string,"phone": string | null,"sex": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "anonymized_at"?: string | null,"birth_date"?: string | null,"birthday_visibility"?: string,"community_id": string,"created_at"?: string,"email"?: string | null,"first_name": string,"id"?: string,"last_name": string,"locale"?: string,"phone"?: string | null,"sex"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "anonymized_at"?: string | null,"birth_date"?: string | null,"birthday_visibility"?: string,"community_id"?: string,"created_at"?: string,"email"?: string | null,"first_name"?: string,"id"?: string,"last_name"?: string,"locale"?: string,"phone"?: string | null,"sex"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"push_deliveries": {
                  Row: {
                    "attempts": number,"church_id": string,"claimed_at": string | null,"community_id": string,"created_at": string,"finished_at": string | null,"id": string,"not_before": string | null,"notification_id": string,"person_id": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"church_id": string,"claimed_at"?: string | null,"community_id": string,"created_at"?: string,"finished_at"?: string | null,"id"?: string,"not_before"?: string | null,"notification_id": string,"person_id": string,"status"?: string
                  }
                  Update: {
                    "attempts"?: number,"church_id"?: string,"claimed_at"?: string | null,"community_id"?: string,"created_at"?: string,"finished_at"?: string | null,"id"?: string,"not_before"?: string | null,"notification_id"?: string,"person_id"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_deliveries_community_id_person_id_fkey"
      columns: ["community_id","person_id"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    },{
      foreignKeyName: "push_deliveries_notification_id_fkey"
      columns: ["notification_id"]
isOneToOne: true
      referencedRelation: "notifications"
      referencedColumns: ["id"]
    }
                  ]
                },"push_subscriptions": {
                  Row: {
                    "auth": string,"church_id": string,"community_id": string,"created_at": string,"endpoint": string,"id": string,"p256dh": string,"person_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth": string,"church_id": string,"community_id": string,"created_at"?: string,"endpoint": string,"id"?: string,"p256dh": string,"person_id": string
                  }
                  Update: {
                    "auth"?: string,"church_id"?: string,"community_id"?: string,"created_at"?: string,"endpoint"?: string,"id"?: string,"p256dh"?: string,"person_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_subscriptions_community_id_person_id_fkey"
      columns: ["community_id","person_id"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"registration_requests": {
                  Row: {
                    "birth_date": string | null,"children": NonNullable<Json>,"church_id": string,"code_id": string,"community_id": string,"consent_version": string,"created_at": string,"decided_at": string | null,"decided_by_person_id": string | null,"decision": string | null,"email": string | null,"first_name": string,"heard_from": string | null,"id": string,"last_name": string,"membership_id": string | null,"phone": string | null,"sex": string | null,"status": Database["public"]['Enums']["membership_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "birth_date"?: string | null,"children"?: NonNullable<Json>,"church_id": string,"code_id": string,"community_id": string,"consent_version": string,"created_at"?: string,"decided_at"?: string | null,"decided_by_person_id"?: string | null,"decision"?: string | null,"email"?: string | null,"first_name": string,"heard_from"?: string | null,"id"?: string,"last_name": string,"membership_id"?: string | null,"phone"?: string | null,"sex"?: string | null,"status": Database["public"]['Enums']["membership_status"]
                  }
                  Update: {
                    "birth_date"?: string | null,"children"?: NonNullable<Json>,"church_id"?: string,"code_id"?: string,"community_id"?: string,"consent_version"?: string,"created_at"?: string,"decided_at"?: string | null,"decided_by_person_id"?: string | null,"decision"?: string | null,"email"?: string | null,"first_name"?: string,"heard_from"?: string | null,"id"?: string,"last_name"?: string,"membership_id"?: string | null,"phone"?: string | null,"sex"?: string | null,"status"?: Database["public"]['Enums']["membership_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "registration_requests_code_id_fkey"
      columns: ["code_id"]
isOneToOne: false
      referencedRelation: "church_public_codes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "registration_requests_community_id_church_id_membership_id_fkey"
      columns: ["community_id","church_id","membership_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["community_id","church_id","id"]
    },{
      foreignKeyName: "registration_requests_community_id_decided_by_person_id_fkey"
      columns: ["community_id","decided_by_person_id"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"role_proposals": {
                  Row: {
                    "church_id": string,"community_id": string,"created_at": string,"decided_at": string | null,"decided_by_person_id": string | null,"id": string,"membership_id": string,"proposed_by_person_id": string,"role": Database["public"]['Enums']["app_role"],"scope_id": string | null,"scope_type": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "church_id": string,"community_id": string,"created_at"?: string,"decided_at"?: string | null,"decided_by_person_id"?: string | null,"id"?: string,"membership_id": string,"proposed_by_person_id": string,"role": Database["public"]['Enums']["app_role"],"scope_id"?: string | null,"scope_type"?: string,"status"?: string
                  }
                  Update: {
                    "church_id"?: string,"community_id"?: string,"created_at"?: string,"decided_at"?: string | null,"decided_by_person_id"?: string | null,"id"?: string,"membership_id"?: string,"proposed_by_person_id"?: string,"role"?: Database["public"]['Enums']["app_role"],"scope_id"?: string | null,"scope_type"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "role_proposals_community_id_church_id_membership_id_fkey"
      columns: ["community_id","church_id","membership_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["community_id","church_id","id"]
    },{
      foreignKeyName: "role_proposals_community_id_decided_by_person_id_fkey"
      columns: ["community_id","decided_by_person_id"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    },{
      foreignKeyName: "role_proposals_community_id_proposed_by_person_id_fkey"
      columns: ["community_id","proposed_by_person_id"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"saved_items": {
                  Row: {
                    "church_id": string,"community_id": string,"created_at": string,"id": string,"kind": string,"message_id": string | null,"person_id": string,"service_id": string | null,"verse_day": number | null,"verse_locale": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "church_id": string,"community_id": string,"created_at"?: string,"id"?: string,"kind": string,"message_id"?: string | null,"person_id": string,"service_id"?: string | null,"verse_day"?: number | null,"verse_locale"?: string | null
                  }
                  Update: {
                    "church_id"?: string,"community_id"?: string,"created_at"?: string,"id"?: string,"kind"?: string,"message_id"?: string | null,"person_id"?: string,"service_id"?: string | null,"verse_day"?: number | null,"verse_locale"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "saved_items_community_id_person_id_fkey"
      columns: ["community_id","person_id"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    },{
      foreignKeyName: "saved_items_message_id_fkey"
      columns: ["message_id"]
isOneToOne: false
      referencedRelation: "messages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "saved_items_service_id_fkey"
      columns: ["service_id"]
isOneToOne: false
      referencedRelation: "services"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "saved_items_verse_locale_verse_day_fkey"
      columns: ["verse_locale","verse_day"]
isOneToOne: false
      referencedRelation: "daily_verses"
      referencedColumns: ["locale","day_of_year"]
    }
                  ]
                },"sensitive_access_grants": {
                  Row: {
                    "church_id": string,"community_id": string,"created_at": string,"expires_at": string | null,"granted_at": string,"granted_by": string,"grantee_membership_id": string,"id": string,"reason": string,"revoked_at": string | null,"revoked_by": string | null,"scope": string
                  }
                  ComputedFields: never
                  Insert: {
                    "church_id": string,"community_id": string,"created_at"?: string,"expires_at"?: string | null,"granted_at"?: string,"granted_by": string,"grantee_membership_id": string,"id"?: string,"reason": string,"revoked_at"?: string | null,"revoked_by"?: string | null,"scope": string
                  }
                  Update: {
                    "church_id"?: string,"community_id"?: string,"created_at"?: string,"expires_at"?: string | null,"granted_at"?: string,"granted_by"?: string,"grantee_membership_id"?: string,"id"?: string,"reason"?: string,"revoked_at"?: string | null,"revoked_by"?: string | null,"scope"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sensitive_access_grants_community_id_church_id_grantee_mem_fkey"
      columns: ["community_id","church_id","grantee_membership_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["community_id","church_id","id"]
    },{
      foreignKeyName: "sensitive_access_grants_community_id_granted_by_fkey"
      columns: ["community_id","granted_by"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    },{
      foreignKeyName: "sensitive_access_grants_community_id_revoked_by_fkey"
      columns: ["community_id","revoked_by"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"service_schedules": {
                  Row: {
                    "archived_at": string | null,"audience": string,"audience_id": string | null,"church_id": string,"community_id": string,"created_at": string,"duration_minutes": number,"id": string,"local_start": string,"location": string,"recurrence_rule": string | null,"service_type_id": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"audience": string,"audience_id"?: string | null,"church_id": string,"community_id": string,"created_at"?: string,"duration_minutes": number,"id"?: string,"local_start": string,"location": string,"recurrence_rule"?: string | null,"service_type_id": string,"title": string
                  }
                  Update: {
                    "archived_at"?: string | null,"audience"?: string,"audience_id"?: string | null,"church_id"?: string,"community_id"?: string,"created_at"?: string,"duration_minutes"?: number,"id"?: string,"local_start"?: string,"location"?: string,"recurrence_rule"?: string | null,"service_type_id"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "service_schedules_community_id_church_id_service_type_id_fkey"
      columns: ["community_id","church_id","service_type_id"]
isOneToOne: false
      referencedRelation: "service_types"
      referencedColumns: ["community_id","church_id","id"]
    }
                  ]
                },"service_types": {
                  Row: {
                    "archived_at": string | null,"church_id": string,"community_id": string,"created_at": string,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"church_id": string,"community_id": string,"created_at"?: string,"id"?: string,"name": string
                  }
                  Update: {
                    "archived_at"?: string | null,"church_id"?: string,"community_id"?: string,"created_at"?: string,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"services": {
                  Row: {
                    "archived_at": string | null,"audience": string,"audience_id": string | null,"church_id": string,"community_id": string,"created_at": string,"ends_at": string,"id": string,"location": string,"occurrence_at": string,"recurrence_rule": string | null,"schedule_id": string,"service_type_id": string,"starts_at": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"audience": string,"audience_id"?: string | null,"church_id": string,"community_id": string,"created_at"?: string,"ends_at": string,"id"?: string,"location": string,"occurrence_at": string,"recurrence_rule"?: string | null,"schedule_id": string,"service_type_id": string,"starts_at": string,"title": string
                  }
                  Update: {
                    "archived_at"?: string | null,"audience"?: string,"audience_id"?: string | null,"church_id"?: string,"community_id"?: string,"created_at"?: string,"ends_at"?: string,"id"?: string,"location"?: string,"occurrence_at"?: string,"recurrence_rule"?: string | null,"schedule_id"?: string,"service_type_id"?: string,"starts_at"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "services_community_id_church_id_schedule_id_fkey"
      columns: ["community_id","church_id","schedule_id"]
isOneToOne: false
      referencedRelation: "service_schedules"
      referencedColumns: ["community_id","church_id","id"]
    },{
      foreignKeyName: "services_community_id_church_id_service_type_id_fkey"
      columns: ["community_id","church_id","service_type_id"]
isOneToOne: false
      referencedRelation: "service_types"
      referencedColumns: ["community_id","church_id","id"]
    }
                  ]
                },"streak_pauses": {
                  Row: {
                    "archived_at": string | null,"church_id": string,"community_id": string,"created_at": string,"ends_on": string,"id": string,"person_id": string,"starts_on": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"church_id": string,"community_id": string,"created_at"?: string,"ends_on": string,"id"?: string,"person_id": string,"starts_on": string
                  }
                  Update: {
                    "archived_at"?: string | null,"church_id"?: string,"community_id"?: string,"created_at"?: string,"ends_on"?: string,"id"?: string,"person_id"?: string,"starts_on"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "streak_pauses_community_id_person_id_fkey"
      columns: ["community_id","person_id"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"territories": {
                  Row: {
                    "archived_at": string | null,"community_id": string,"created_at": string,"id": string,"level": string,"name": string,"parent_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"community_id": string,"created_at"?: string,"id"?: string,"level": string,"name": string,"parent_id"?: string | null
                  }
                  Update: {
                    "archived_at"?: string | null,"community_id"?: string,"created_at"?: string,"id"?: string,"level"?: string,"name"?: string,"parent_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "territories_community_id_parent_id_fkey"
      columns: ["community_id","parent_id"]
isOneToOne: false
      referencedRelation: "territories"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"transfers": {
                  Row: {
                    "church_id": string,"community_id": string,"decided_at": string | null,"id": string,"person_id": string,"requested_at": string,"status": string,"to_church_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "church_id": string,"community_id": string,"decided_at"?: string | null,"id"?: string,"person_id": string,"requested_at"?: string,"status"?: string,"to_church_id": string
                  }
                  Update: {
                    "church_id"?: string,"community_id"?: string,"decided_at"?: string | null,"id"?: string,"person_id"?: string,"requested_at"?: string,"status"?: string,"to_church_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "transfers_community_id_person_id_fkey"
      columns: ["community_id","person_id"]
isOneToOne: false
      referencedRelation: "persons"
      referencedColumns: ["community_id","id"]
    }
                  ]
                },"tribe_links": {
                  Row: {
                    "church_id": string,"community_id": string,"created_at": string,"id": string,"tribe_id": string,"updated_at": string,"whatsapp_url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "church_id": string,"community_id": string,"created_at"?: string,"id"?: string,"tribe_id": string,"updated_at"?: string,"whatsapp_url": string
                  }
                  Update: {
                    "church_id"?: string,"community_id"?: string,"created_at"?: string,"id"?: string,"tribe_id"?: string,"updated_at"?: string,"whatsapp_url"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tribe_links_community_id_church_id_tribe_id_fkey"
      columns: ["community_id","church_id","tribe_id"]
isOneToOne: false
      referencedRelation: "tribes"
      referencedColumns: ["community_id","church_id","id"]
    }
                  ]
                },"tribes": {
                  Row: {
                    "archived_at": string | null,"church_id": string,"community_id": string,"created_at": string,"description": string | null,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"church_id": string,"community_id": string,"created_at"?: string,"description"?: string | null,"id"?: string,"name": string
                  }
                  Update: {
                    "archived_at"?: string | null,"church_id"?: string,"community_id"?: string,"created_at"?: string,"description"?: string | null,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "absence_candidates":
{ Args: { "p_as_of": string,"p_church": string }; Returns: {
              "created_for_date": string,"membership_id": string,"weeks_absent": number
            }[]
                           },
"absence_is_excused":
{ Args: { "p_day": string,"p_membership": string }; Returns: boolean
                           },
"absence_job_is_due":
{ Args: { "p_as_of": string,"p_timezone": string }; Returns: boolean
                           },
"absence_recipients":
{ Args: { "p_membership": string }; Returns: {
              "person_id": string
            }[]
                           },
"absent_members":
{ Args: { "p_as_of"?: string,"p_church": string }; Returns: {
              "created_for_date": string,"membership_id": string,"weeks_absent": number
            }[]
                           },
"accept_invitation":
{ Args: { "p_token_hash": string }; Returns: string
                           },
"account_for_membership_email":
{ Args: { "p_church": string,"p_email": string,"p_membership": string }; Returns: string
                           },
"active_membership":
{ Args: { "p_membership": string }; Returns: {
              "archived_at": string | null,
"church_id": string,
"community_id": string,
"consent_at": string | null,
"consent_by_person_id": string | null,
"consent_version": string | null,
"created_at": string,
"email_announcements": boolean,
"email_announcements_changed_at": string | null,
"heard_from": string | null,
"id": string,
"is_home_church": boolean,
"joined_at": string,
"person_id": string,
"status": Database["public"]['Enums']["membership_status"]
            }
                          SetofOptions: {
        from: "*"
        to: "memberships"
        isOneToOne: true
        isSetofReturn: false
      } },
"add_pastoral_visit_addendum":
{ Args: { "p_body": string,"p_visit": string }; Returns: string
                           },
"add_training_member":
{ Args: { "p_church": string,"p_person": string,"p_role": Database["public"]['Enums']["app_role"] }; Returns: string
                           },
"add_trusted_contact":
{ Args: { "p_added_by": string,"p_church": string,"p_note": string,"p_person": string }; Returns: string
                           },
"admin_add_household_child":
{ Args: { "p_child_membership": string,"p_church": string,"p_consent": boolean,"p_responsible_membership": string }; Returns: undefined
                           },
"admin_archive_household":
{ Args: { "p_church": string,"p_responsible_membership": string }; Returns: undefined
                           },
"admin_church_ids":
{ Args: { "p_community": string }; Returns: string[]
                           },
"admin_churches":
{ Args: { "p_community": string }; Returns: {
              "id": string,"is_super_admin": boolean,"name": string,"timezone": string
            }[]
                           },
"admin_context":
{ Args: { "p_active_church"?: string,"p_community": string }; Returns: Json
                           },
"admin_create_household":
{ Args: { "p_church": string,"p_membership": string }; Returns: string
                           },
"admin_dashboard":
{ Args: { "p_as_of"?: string,"p_church": string,"p_period"?: string,"p_service_type"?: string,"p_tribe"?: string }; Returns: Json
                           },
"admin_household_person":
{ Args: { "p_church": string,"p_membership": string }; Returns: {
              "anonymized_at": string | null,
"birth_date": string | null,
"birthday_visibility": string,
"community_id": string,
"created_at": string,
"email": string | null,
"first_name": string,
"id": string,
"last_name": string,
"locale": string,
"phone": string | null,
"sex": string | null,
"user_id": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "persons"
        isOneToOne: true
        isSetofReturn: false
      } },
"admin_member_file":
{ Args: { "p_church": string,"p_membership": string }; Returns: Json
                           },
"admin_notifications":
{ Args: { "p_church": string }; Returns: Json
                           },
"admin_people_activity":
{ Args: { "p_church": string }; Returns: {
              "follow_up": string,"last_seen_at": string,"membership_id": string
            }[]
                           },
"admin_person_household":
{ Args: { "p_church": string,"p_membership": string }; Returns: Json
                           },
"admin_remove_household_member":
{ Args: { "p_church": string,"p_member": string }; Returns: undefined
                           },
"admin_update_person":
{ Args: { "p_birth_date"?: string,"p_church": string,"p_email": string,"p_first_name": string,"p_last_name": string,"p_membership": string,"p_phone": string,"p_private"?: boolean,"p_sex"?: string }; Returns: undefined
                           },
"apply_emergency_replacement":
{ Args: { "p_applied_by": string,"p_request": string }; Returns: Json
                           },
"archive_donation":
{ Args: { "p_id": string }; Returns: undefined
                           },
"archive_donation_option":
{ Args: { "p_church": string,"p_id": string,"p_kind": string }; Returns: undefined
                           },
"archive_group":
{ Args: { "p_group": string,"p_type": string }; Returns: undefined
                           },
"archive_live_platform":
{ Args: { "p_id": string }; Returns: undefined
                           },
"archive_membership":
{ Args: { "p_membership": string }; Returns: undefined
                           },
"archive_service":
{ Args: { "p_id": string,"p_series"?: boolean }; Returns: undefined
                           },
"archive_service_type":
{ Args: { "p_id": string }; Returns: undefined
                           },
"archive_trusted_contact":
{ Args: { "p_archived_by": string,"p_contact": string }; Returns: undefined
                           },
"archived_services":
{ Args: { "p_church": string }; Returns: {
              "archived_at": string,"id": string,"kind": string,"starts_at": string,"title": string
            }[]
                           },
"assign_tribe":
{ Args: { "p_membership": string,"p_tribe": string }; Returns: undefined
                           },
"attach_invited_user":
{ Args: { "p_community": string,"p_invitation": string,"p_user": string }; Returns: undefined
                           },
"attach_requested_user":
{ Args: { "p_community": string,"p_request": string,"p_user": string }; Returns: undefined
                           },
"attendance_services":
{ Args: { "p_church": string }; Returns: {
              "id": string,"is_open": boolean,"starts_at": string,"title": string
            }[]
                           },
"attendance_summary":
{ Args: { "p_church": string,"p_service": string }; Returns: Json
                           },
"attendance_visits":
{ Args: { "p_church": string,"p_membership": string }; Returns: {
              "church_name": string,"person_id": string,"visited_on": string
            }[]
                           },
"auth_user_id_by_email":
{ Args: { "p_email": string }; Returns: string
                           },
"authorize_group_change":
{ Args: { "p_church": string }; Returns: undefined
                           },
"authorize_role_change":
{ Args: { "p_church": string,"p_role": Database["public"]['Enums']["app_role"] }; Returns: undefined
                           },
"can_access_pastoral_visits":
{ Args: { "p_membership": string }; Returns: boolean
                           },
"can_follow_absence":
{ Args: { "p_membership": string }; Returns: boolean
                           },
"can_join_department":
{ Args: { "p_policy": string,"p_status": Database["public"]['Enums']["membership_status"] }; Returns: boolean
                           },
"can_manage_absence_notice":
{ Args: { "p_membership": string }; Returns: boolean
                           },
"can_manage_attendance":
{ Args: { "p_church": string,"p_person": string }; Returns: boolean
                           },
"can_manage_live":
{ Args: { "p_church": string }; Returns: boolean
                           },
"can_manage_services":
{ Args: { "p_church": string }; Returns: boolean
                           },
"can_read_audit_row":
{ Args: { "p_church": string,"p_community": string,"p_row": string,"p_table": string }; Returns: boolean
                           },
"can_read_donations":
{ Args: { "p_church": string }; Returns: boolean
                           },
"can_read_household":
{ Args: { "p_household": string }; Returns: boolean
                           },
"can_read_live":
{ Args: { "p_church": string }; Returns: boolean
                           },
"can_read_pastoral_note":
{ Args: { "p_author": string,"p_membership": string,"p_restricted": boolean }; Returns: boolean
                           },
"can_read_service":
{ Args: { "p_audience": string,"p_church": string,"p_group": string }; Returns: boolean
                           },
"can_record_membership_step":
{ Args: { "p_membership": string }; Returns: boolean
                           },
"can_write_pastoral_note":
{ Args: { "p_membership": string }; Returns: boolean
                           },
"cancel_absence_notice":
{ Args: { "p_notice": string }; Returns: boolean
                           },
"cancel_emergency_replacement":
{ Args: { "p_cancelled_by": string,"p_reason": string,"p_request": string }; Returns: undefined
                           },
"check_role_scope":
{ Args: { "p_role": Database["public"]['Enums']["app_role"],"p_scope_id": string,"p_scope_type": string }; Returns: undefined
                           },
"checkin_household":
{ Args: { "p_church": string,"p_membership": string,"p_service": string }; Returns: {
              "already_recorded": boolean,"first_name": string,"last_name": string,"person_id": string
            }[]
                           },
"checkin_services":
{ Args: { "p_church": string }; Returns: {
              "id": string,"starts_at": string,"title": string
            }[]
                           },
"church_entry_slug":
{ Args: { "p_church": string }; Returns: string
                           },
"church_id_by_slug":
{ Args: { "p_community": string,"p_slug": string }; Returns: string
                           },
"church_modules":
{ Args: { "p_church": string }; Returns: {
              "enabled": boolean,"module_key": string
            }[]
                           },
"church_onboarding":
{ Args: { "p_church": string }; Returns: Json
                           },
"church_public_page":
{ Args: { "p_code": string,"p_community": string }; Returns: {
              "agenda": boolean,"church_id": string,"city": string,"name": string,"slug": string,"timezone": string
            }[]
                           },
"church_public_services":
{ Args: { "p_code": string,"p_community": string }; Returns: {
              "ends_at": string,"location": string,"starts_at": string,"title": string
            }[]
                           },
"claim_lockout_alert":
{ Args: { "p_community": string,"p_email": string }; Returns: boolean
                           },
"claim_message_emails":
{ Args: { "p_limit"?: number,"p_message": string }; Returns: {
              "body": string,"church_name": string,"community_id": string,"default_locale": string,"email": string,"first_name": string,"recipient_id": string,"title": string,"unsubscribe_token": string
            }[]
                           },
"claim_phone_person":
{ Args: { "p_church": string,"p_phone": string,"p_user": string }; Returns: string
                           },
"claim_push_deliveries":
{ Args: { "p_limit"?: number,"p_now"?: string }; Returns: {
              "birthday_on": string,"church_name": string,"community_id": string,"first_name": string,"kind": string,"last_name": string,"live_platforms": (string)[],"locale": string,"message_id": string,"message_title": string,"notice_action": string,"notice_role": string,"notice_scope": string,"notice_subject": string,"notification_id": string,"subscriptions": Json,"weeks_absent": number
            }[]
                           },
"clear_login_failures":
{ Args: { "p_email": string,"p_kind": string }; Returns: undefined
                           },
"close_absence_alert":
{ Args: { "p_membership": string }; Returns: number
                           },
"confirm_emergency_replacement":
{ Args: { "p_channel": string,"p_confirmed_by": string,"p_contact": string,"p_request": string }; Returns: undefined
                           },
"confirm_scanned_attendance":
{ Args: { "p_community": string,"p_scanned_at": string,"p_service": string,"p_slug": string,"p_user": string }; Returns: string
                           },
"confirm_scanned_family":
{ Args: { "p_children"?: (string)[],"p_community": string,"p_scanned_at": string,"p_service": string,"p_slug": string,"p_user": string }; Returns: string
                           },
"consume_recovery_code":
{ Args: { "p_code_hash": string,"p_user": string }; Returns: boolean
                           },
"correct_attendance":
{ Args: { "p_church": string,"p_person": string,"p_present": boolean,"p_reason": string,"p_service": string }; Returns: string
                           },
"correct_donation":
{ Args: { "p_amount_cents": number,"p_category": string,"p_donated_on": string,"p_id": string,"p_method": string }; Returns: undefined
                           },
"create_absence_notice":
{ Args: { "p_ends_on": string,"p_kind": string,"p_membership": string,"p_starts_on": string }; Returns: string
                           },
"create_community_with_first_church":
{ Args: { "p_church_name": string,"p_church_slug": string,"p_city": string,"p_community_name": string,"p_community_slug": string,"p_country": string,"p_currency": string,"p_enabled_modules": (string)[],"p_host": string,"p_locale": string,"p_primary_color": string,"p_theme": Json,"p_timezone": string }; Returns: Json
                           },
"create_first_invitation":
{ Args: { "p_church": string,"p_email": string,"p_first_name": string,"p_last_name": string,"p_token_hash": string }; Returns: string
                           },
"create_group":
{ Args: { "p_church": string,"p_description"?: string,"p_name": string,"p_type": string }; Returns: string
                           },
"create_invitation":
{ Args: { "p_church": string,"p_email": string,"p_first_name": string,"p_last_name": string,"p_role": Database["public"]['Enums']["app_role"],"p_token_hash": string }; Returns: string
                           },
"create_member_invitation":
{ Args: { "p_church": string,"p_email": string,"p_hash": string,"p_requires_approval": boolean }; Returns: string
                           },
"create_pastoral_note":
{ Args: { "p_body": string,"p_membership": string }; Returns: string
                           },
"create_pastoral_visit":
{ Args: { "p_follow_up"?: string,"p_happened_on": string,"p_kind": string,"p_membership": string,"p_summary": string }; Returns: string
                           },
"create_welcome_membership":
{ Args: { "p_church": string,"p_consent_version": string,"p_first_name": string,"p_last_name": string,"p_sex": string }; Returns: string
                           },
"current_live_session":
{ Args: { "p_church": string }; Returns: {
              "id": string,"platform_ids": (string)[],"started_at": string
            }[]
                           },
"current_person_id":
{ Args: { "p_community": string }; Returns: string
                           },
"dashboard_kpis":
{ Args: { "p_as_of"?: string,"p_church": string,"p_period"?: string,"p_service_type"?: string,"p_tribe"?: string }; Returns: {
              "avg_last_4": number,"currency": string,"donation_categories": number,"donations_cents": number,"last_children": number,"last_present": number,"last_service_at": string,"last_service_title": string,"last_visitors": number,"newcomers": number,"period_avg": number,"period_from": string,"period_to": string,"previous_avg": number,"previous_newcomers": number,"to_call": number,"to_follow": number
            }[]
                           },
"dashboard_monthly":
{ Args: { "p_as_of"?: string,"p_church": string,"p_tribe"?: string }; Returns: {
              "currency": string,"donations_cents": number,"last_year_donations_cents": number,"last_year_newcomers": number,"month": string,"newcomers": number
            }[]
                           },
"dashboard_todo":
{ Args: { "p_as_of"?: string,"p_church": string }; Returns: {
              "expired_invitations": number,"to_call": number,"to_welcome": number,"total": number
            }[]
                           },
"dashboard_tribes":
{ Args: { "p_as_of"?: string,"p_church": string,"p_service_type"?: string }; Returns: {
              "members": number,"present": number,"tribe_id": string,"tribe_name": string
            }[]
                           },
"dashboard_weekly_presence":
{ Args: { "p_as_of"?: string,"p_church": string,"p_service_type"?: string,"p_tribe"?: string }; Returns: {
              "average": number,"last_year_average": number,"services": number,"week_end": string
            }[]
                           },
"decide_department_request":
{ Args: { "p_accept": boolean,"p_request": string }; Returns: undefined
                           },
"decide_role_proposal":
{ Args: { "p_confirm": boolean,"p_proposal": string }; Returns: string
                           },
"delete_my_account":
{ Args: { "p_community": string,"p_confirmation": string }; Returns: undefined
                           },
"delete_person_loi25":
{ Args: { "p_confirmation": string,"p_membership": string }; Returns: undefined
                           },
"designate_first_principal_pastor":
{ Args: { "p_church": string,"p_person": string }; Returns: string
                           },
"donation_register":
{ Args: { "p_church": string,"p_from": string,"p_to": string }; Returns: {
              "amount_cents": number,"category_id": string,"category_name": string,"currency": string,"donated_on": string,"donor_name": string,"id": string,"is_named": boolean,"method_id": string,"method_name": string,"recorded_at": string,"service_title": string
            }[]
                           },
"donation_totals":
{ Args: { "p_church": string,"p_from": string,"p_to": string }; Returns: {
              "category_id": string,"category_name": string,"currency": string,"donations": number,"named_cents": number,"offerings_cents": number,"total_cents": number
            }[]
                           },
"donor_directory":
{ Args: { "p_church": string,"p_query": string }; Returns: {
              "first_name": string,"last_name": string,"person_id": string
            }[]
                           },
"edit_sent_message":
{ Args: { "p_body": string,"p_message": string,"p_title": string }; Returns: undefined
                           },
"email_unsubscribe_token":
{ Args: { "p_membership": string }; Returns: string
                           },
"emergency_overview":
{ Args: { "p_church": string }; Returns: Json
                           },
"emergency_replacement_recipients":
{ Args: { "p_request": string }; Returns: {
              "email": string,"first_name": string,"kind": string
            }[]
                           },
"emergency_request_summary":
{ Args: { "p_request": string }; Returns: Json
                           },
"end_live":
{ Args: { "p_church": string }; Returns: boolean
                           },
"erase_expired_restricted_notes":
{ Args: { "p_as_of"?: string }; Returns: number
                           },
"export_attendances":
{ Args: { "p_church": string,"p_from": string,"p_to": string }; Returns: {
              "first_name": string,"is_visitor": boolean,"last_name": string,"method": string,"service_title": string,"starts_at": string,"status": Database["public"]['Enums']["membership_status"]
            }[]
                           },
"export_donations":
{ Args: { "p_church": string,"p_from": string,"p_to": string }; Returns: {
              "amount_cents": number,"category_name": string,"currency": string,"donated_on": string,"donor_name": string,"is_named": boolean,"method_name": string,"service_title": string
            }[]
                           },
"fidele_agenda":
{ Args: { "p_community": string,"p_from": string,"p_to": string }; Returns: Json
                           },
"fidele_eglise":
{ Args: { "p_community": string }; Returns: Json
                           },
"fidele_home":
{ Args: { "p_at"?: string,"p_community": string }; Returns: Json
                           },
"fidele_moi":
{ Args: { "p_community": string }; Returns: Json
                           },
"fidele_version":
{ Args: { "p_community": string }; Returns: string
                           },
"finish_message_emails":
{ Args: { "p_failed": (string)[],"p_sent": (string)[] }; Returns: undefined
                           },
"finish_push_deliveries":
{ Args: { "p_expired_endpoints": (string)[],"p_failed": (string)[],"p_sent": (string)[] }; Returns: undefined
                           },
"follow_up_list":
{ Args: { "p_church": string }; Returns: {
              "first_name": string,"last_contact_on": string,"last_name": string,"membership_id": string,"reason": string,"since": string,"state": string,"tribe_name": string,"weeks_absent": number
            }[]
                           },
"generate_absence_alerts":
{ Args: { "p_as_of"?: string,"p_church": string }; Returns: number
                           },
"generate_birthday_reminders":
{ Args: { "p_now"?: string }; Returns: number
                           },
"generate_service_occurrences":
{ Args: { "p_schedule"?: string }; Returns: number
                           },
"get_community_theme":
{ Args: { "p_host": string }; Returns: {
              "cell": string,"default_locale": string,"id": string,"logo_path": string,"name": string,"primary_color": string,"slug": string,"theme": Json
            }[]
                           },
"grant_role":
{ Args: { "p_membership": string,"p_role": Database["public"]['Enums']["app_role"],"p_scope_id"?: string,"p_scope_type"?: string }; Returns: string
                           },
"grant_sensitive_access":
{ Args: { "p_church": string,"p_expires_at"?: string,"p_membership": string,"p_reason": string,"p_scope": string }; Returns: string
                           },
"has_aal2":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"has_module":
{ Args: { "p_church": string,"p_key": string }; Returns: boolean
                           },
"has_role":
{ Args: { "p_church": string,"p_roles": (Database["public"]['Enums']["app_role"])[],"p_scope_id"?: string }; Returns: boolean
                           },
"has_sensitive_access":
{ Args: { "p_church": string,"p_scope": string }; Returns: boolean
                           },
"in_scope":
{ Args: { "p_membership": string }; Returns: boolean
                           },
"insert_attendance":
{ Args: { "p_client"?: string,"p_method": string,"p_person": string,"p_recorder": string,"p_service": string }; Returns: string
                           },
"invitation_by_token":
{ Args: { "p_token_hash": string }; Returns: {
              "church_id": string,"community_id": string,"email": string,"expires_at": string,"first_name": string,"id": string,"last_name": string,"role": Database["public"]['Enums']["app_role"]
            }[]
                           },
"is_church_member":
{ Args: { "p_church": string }; Returns: boolean
                           },
"is_household_responsible_for":
{ Args: { "p_person": string }; Returns: boolean
                           },
"is_known_requirements":
{ Args: { "p_value": Json }; Returns: boolean
                           },
"is_message_author":
{ Args: { "p_message": string }; Returns: boolean
                           },
"is_message_recipient":
{ Args: { "p_message": string }; Returns: boolean
                           },
"is_principal_pastor":
{ Args: { "p_church": string }; Returns: boolean
                           },
"is_sensitive_role":
{ Args: { "p_role": Database["public"]['Enums']["app_role"] }; Returns: boolean
                           },
"is_training_church":
{ Args: { "p_church": string }; Returns: boolean
                           },
"issue_member_card":
{ Args: { "p_membership": string }; Returns: string
                           },
"leap_day_of_year":
{ Args: { "p_date": string }; Returns: number
                           },
"leave_department":
{ Args: { "p_department": string }; Returns: undefined
                           },
"lockout_notification_recipients":
{ Args: { "p_community": string,"p_email": string }; Returns: {
              "email": string,"first_name": string
            }[]
                           },
"login_email_for_phone":
{ Args: { "p_community": string,"p_phone": string }; Returns: string
                           },
"login_locked_until":
{ Args: { "p_email": string,"p_kind": string }; Returns: string
                           },
"login_lockout_rule":
{ Args: Record<PropertyKey, never>; Returns: {
              "lock_duration": string,"max_failures": number,"window_duration": string
            }[]
                           },
"mark_absence_notification_read":
{ Args: { "p_notification": string }; Returns: boolean
                           },
"mark_admin_notification_read":
{ Args: { "p_church": string,"p_id": string,"p_kind": string }; Returns: undefined
                           },
"mark_all_admin_notifications_read":
{ Args: { "p_church": string }; Returns: number
                           },
"mark_all_notifications_read":
{ Args: { "p_community": string }; Returns: number
                           },
"mark_message_read":
{ Args: { "p_message": string }; Returns: undefined
                           },
"mark_notification_read":
{ Args: { "p_notification": string }; Returns: undefined
                           },
"member_invitation_activation":
{ Args: { "p_community": string,"p_invitation": string }; Returns: {
              "email": string
            }[]
                           },
"member_invitation_entry":
{ Args: { "p_community": string,"p_hash": string }; Returns: {
              "email": string,"slug": string
            }[]
                           },
"membership_path":
{ Args: { "p_membership": string }; Returns: {
              "completed_on": string,"done": boolean,"required": boolean,"step_key": string
            }[]
                           },
"membership_status_counts":
{ Args: { "p_church": string }; Returns: {
              "status": Database["public"]['Enums']["membership_status"],"total": number
            }[]
                           },
"membership_step_keys":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"message_audience_count":
{ Args: { "p_audience": Json,"p_church": string }; Returns: {
              "by_app": number,"by_email": number,"total": number
            }[]
                           },
"module_keys":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"my_absence_churches":
{ Args: { "p_community": string }; Returns: {
              "church_id": string,"membership_id": string,"name": string,"timezone": string
            }[]
                           },
"my_absence_notifications":
{ Args: { "p_church": string }; Returns: {
              "created_for_date": string,"first_name": string,"id": string,"last_name": string,"membership_id": string,"read_at": string,"status": string,"weeks_absent": number
            }[]
                           },
"my_account_deletion_blockers":
{ Args: { "p_community": string }; Returns: {
              "has_children": boolean,"has_role": boolean
            }[]
                           },
"my_app_member_card":
{ Args: { "p_church": string }; Returns: string
                           },
"my_church_groups":
{ Args: { "p_community": string }; Returns: Json
                           },
"my_data_export":
{ Args: { "p_community": string }; Returns: Json
                           },
"my_email_preferences":
{ Args: { "p_community": string }; Returns: {
              "church_id": string,"church_name": string,"email_announcements": boolean,"has_email": boolean
            }[]
                           },
"my_home_church":
{ Args: { "p_community": string }; Returns: {
              "church_id": string,"church_name": string,"membership_id": string,"person_id": string,"timezone": string
            }[]
                           },
"my_journey":
{ Args: { "p_as_of"?: string,"p_church": string }; Returns: {
              "completed_steps": (string)[],"departments": number,"has_tribe": boolean,"last_week_ends": (string)[],"last_weeks": (string)[],"month_presences": number,"month_saved_verses": number,"month_start": string,"month_sundays": number,"requirements": Json,"status": Database["public"]['Enums']["membership_status"]
            }[]
                           },
"my_member_card":
{ Args: { "p_church": string }; Returns: {
              "church_name": string,"first_name": string,"joined_at": string,"last_name": string,"status": Database["public"]['Enums']["membership_status"],"timezone": string,"tribe_name": string
            }[]
                           },
"my_messages":
{ Args: { "p_community": string,"p_home_only"?: boolean,"p_message"?: string }; Returns: {
              "body": string,"church_id": string,"id": string,"read_at": string,"sent_at": string,"show_on_home": boolean,"target_name": string,"target_type": string,"title": string
            }[]
                           },
"my_notification_preferences":
{ Args: { "p_church": string }; Returns: {
              "alerts": boolean,"announcements": boolean,"devices": number,"groups": boolean,"live": boolean,"live_during_quiet": boolean,"quiet_end": string,"quiet_hours": boolean,"quiet_start": string
            }[]
                           },
"my_notifications":
{ Args: { "p_community": string }; Returns: {
              "birthday_on": string,"created_at": string,"first_name": string,"id": string,"kind": string,"last_name": string,"live_platforms": (string)[],"live_session_id": string,"membership_id": string,"message_id": string,"message_title": string,"notice_action": string,"notice_role": string,"notice_scope": string,"notice_subject": string,"read_at": string,"weeks_absent": number
            }[]
                           },
"my_password_state":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"my_profile":
{ Args: { "p_church": string }; Returns: {
              "birth_date": string,"churches": Json,"departments": (string)[],"email": string,"first_name": string,"last_name": string,"phone": string,"sex": string,"tribe": string
            }[]
                           },
"my_saved_items":
{ Args: { "p_church": string }; Returns: {
              "at": string,"detail": string,"id": string,"kind": string,"message_id": string,"saved_at": string,"service_id": string,"title": string,"verse_day": number
            }[]
                           },
"my_sensitive_reads":
{ Args: { "p_church": string }; Returns: {
              "day": string,"kind": string,"reads": number
            }[]
                           },
"my_sent_messages":
{ Args: { "p_church": string }; Returns: {
              "audience": Json,"body": string,"edited_at": string,"emails_failed": number,"emails_pending": number,"emails_sent": number,"id": string,"recipients": number,"sent_at": string,"show_on_home": boolean,"title": string
            }[]
                           },
"my_session_is_active":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"my_sessions":
{ Args: Record<PropertyKey, never>; Returns: {
              "created_at": string,"id": string,"is_current": boolean,"last_active_at": string,"user_agent": string
            }[]
                           },
"my_streak":
{ Args: { "p_as_of"?: string,"p_church": string }; Returns: {
              "current_weeks": number,"excused_keeps": boolean,"last_week_ends": (string)[],"last_weeks": (string)[],"lit": boolean,"max_pause_weeks": number,"other_churches": boolean,"pause_until": string,"record_from": string,"record_to": string,"record_weeks": number,"scope": string,"today": string,"welcome_back": boolean
            }[]
                           },
"normalize_full_name":
{ Args: { "p_text": string }; Returns: string
                           },
"normalize_phone":
{ Args: { "p_country": string,"p_phone": string }; Returns: string
                           },
"officialize_member":
{ Args: { "p_membership": string }; Returns: undefined
                           },
"offline_attendance_directory":
{ Args: { "p_church": string,"p_service": string }; Returns: {
              "first_name": string,"household_ids": (string)[],"last_name": string,"person_id": string,"present": boolean
            }[]
                           },
"open_training_church":
{ Args: { "p_community": string }; Returns: string
                           },
"pastoral_in_tribe":
{ Args: { "p_membership": string }; Returns: boolean
                           },
"pastoral_is_responsible":
{ Args: { "p_church": string }; Returns: boolean
                           },
"pastoral_note_legal_holds":
{ Args: { "p_membership": string }; Returns: {
              "note_id": string
            }[]
                           },
"pastoral_note_permissions":
{ Args: { "p_membership": string }; Returns: {
              "can_read": boolean,"can_write": boolean
            }[]
                           },
"pause_my_streak":
{ Args: { "p_church": string,"p_until": string }; Returns: string
                           },
"person_by_email_for_church":
{ Args: { "p_church": string,"p_email": string }; Returns: {
              "first_name": string,"id": string,"last_name": string,"user_id": string
            }[]
                           },
"person_in_scope":
{ Args: { "p_person": string }; Returns: boolean
                           },
"phone_account_for_church":
{ Args: { "p_church": string,"p_phone": string }; Returns: {
              "phone": string,"user_id": string
            }[]
                           },
"promote_adults":
{ Args: { "p_as_of"?: string }; Returns: number
                           },
"promote_newcomers":
{ Args: { "p_as_of"?: string }; Returns: number
                           },
"propose_role":
{ Args: { "p_membership": string,"p_role": Database["public"]['Enums']["app_role"],"p_scope_id"?: string,"p_scope_type"?: string }; Returns: string
                           },
"quiet_hours_end":
{ Args: { "p_end": string,"p_now": string,"p_start": string,"p_timezone": string }; Returns: string
                           },
"read_pastoral_notes":
{ Args: { "p_membership": string }; Returns: {
              "author_person_id": string,"body": string,"created_at": string,"id": string,"restricted": boolean
            }[]
                           },
"read_pastoral_visits":
{ Args: { "p_membership": string }; Returns: {
              "addenda": Json,"author_person_id": string,"follow_up": string,"happened_on": string,"id": string,"kind": string,"summary": string
            }[]
                           },
"record_attendance":
{ Args: { "p_client"?: string,"p_method"?: string,"p_person": string,"p_service": string }; Returns: string
                           },
"record_checkin_family":
{ Args: { "p_church": string,"p_membership": string,"p_people": (string)[],"p_service": string }; Returns: number
                           },
"record_donation":
{ Args: { "p_amount_cents": number,"p_category": string,"p_church": string,"p_donated_on": string,"p_method": string,"p_person"?: string,"p_service"?: string }; Returns: string
                           },
"record_member_card_attendance":
{ Args: { "p_church": string,"p_service": string,"p_token": string }; Returns: string
                           },
"record_membership_step":
{ Args: { "p_done": boolean,"p_membership": string,"p_step": string }; Returns: undefined
                           },
"record_offerings":
{ Args: { "p_church": string,"p_items": Json,"p_method": string,"p_service": string }; Returns: number
                           },
"record_proven_attendance":
{ Args: { "p_actor": string,"p_person": string,"p_scanned_at": string,"p_service": string }; Returns: string
                           },
"register_login_failure":
{ Args: { "p_email": string,"p_kind": string }; Returns: boolean
                           },
"register_newcomer":
{ Args: { "p_birth_date": string,"p_children"?: Json,"p_church": string,"p_consent_version": string,"p_email": string,"p_first_name": string,"p_heard_from": string,"p_last_name": string,"p_phone": string,"p_sex": string,"p_status": Database["public"]['Enums']["membership_status"],"p_user": string }; Returns: string
                           },
"register_newcomer_with_attendance":
{ Args: { "p_birth_date": string,"p_children"?: Json,"p_church": string,"p_consent_version": string,"p_email": string,"p_first_name": string,"p_heard_from": string,"p_last_name": string,"p_phone": string,"p_scanned_at"?: string,"p_service"?: string,"p_sex": string,"p_status": Database["public"]['Enums']["membership_status"],"p_user": string }; Returns: {
              "attendance_recorded": boolean,"membership_id": string
            }[]
                           },
"remove_department_member":
{ Args: { "p_department": string,"p_membership": string }; Returns: undefined
                           },
"remove_push_subscription":
{ Args: { "p_endpoint"?: string,"p_id"?: string }; Returns: boolean
                           },
"rename_group":
{ Args: { "p_group": string,"p_name": string,"p_type": string }; Returns: undefined
                           },
"request_department":
{ Args: { "p_department": string }; Returns: string
                           },
"request_emergency_replacement":
{ Args: { "p_church": string,"p_incoming_person": string,"p_outgoing_person": string,"p_reason": string,"p_requested_by": string,"p_role": string }; Returns: string
                           },
"restore_group":
{ Args: { "p_group": string,"p_type": string }; Returns: undefined
                           },
"restore_membership":
{ Args: { "p_membership": string }; Returns: undefined
                           },
"restore_service":
{ Args: { "p_id": string }; Returns: undefined
                           },
"restore_service_type":
{ Args: { "p_id": string }; Returns: undefined
                           },
"resume_my_streak":
{ Args: { "p_church": string }; Returns: undefined
                           },
"review_member_invitation":
{ Args: { "p_approve": boolean,"p_invitation": string }; Returns: undefined
                           },
"review_registration_request":
{ Args: { "p_approve": boolean,"p_request": string }; Returns: {
              "deja": boolean,"email": string,"membership_id": string
            }[]
                           },
"revoke_invitation":
{ Args: { "p_invitation": string }; Returns: undefined
                           },
"revoke_my_device":
{ Args: { "p_session": string }; Returns: undefined
                           },
"revoke_my_session":
{ Args: { "p_session": string }; Returns: undefined
                           },
"revoke_role":
{ Args: { "p_role_id": string }; Returns: undefined
                           },
"revoke_sensitive_access":
{ Args: { "p_grant": string }; Returns: boolean
                           },
"role_change_recipients":
{ Args: { "p_church": string,"p_person": string }; Returns: {
              "email": string,"first_name": string,"kind": string
            }[]
                           },
"rotate_church_public_code":
{ Args: { "p_church": string,"p_code": string }; Returns: undefined
                           },
"run_due_absence_jobs":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"save_donation_option":
{ Args: { "p_church": string,"p_id"?: string,"p_kind": string,"p_name": string,"p_position"?: number }; Returns: string
                           },
"save_item":
{ Args: { "p_church": string,"p_kind": string,"p_message"?: string,"p_service"?: string,"p_verse_day"?: number }; Returns: string
                           },
"save_live_platform":
{ Args: { "p_church": string,"p_id"?: string,"p_name": string,"p_position": number,"p_url": string }; Returns: string
                           },
"save_push_subscription":
{ Args: { "p_auth": string,"p_church": string,"p_endpoint": string,"p_p256dh": string }; Returns: string
                           },
"save_service":
{ Args: { "p_audience": string,"p_audience_id": string,"p_church": string,"p_duration": number,"p_id"?: string,"p_local_start": string,"p_location": string,"p_recurrence": string,"p_title": string,"p_type": string }; Returns: string
                           },
"save_service_type":
{ Args: { "p_church": string,"p_id"?: string,"p_name": string }; Returns: string
                           },
"scanned_children":
{ Args: { "p_community": string,"p_service": string,"p_slug": string,"p_user": string }; Returns: {
              "already_recorded": boolean,"first_name": string,"last_name": string,"person_id": string
            }[]
                           },
"scanned_service":
{ Args: { "p_community": string,"p_service": string,"p_slug": string,"p_user": string }; Returns: {
              "already_recorded": boolean,"church_name": string,"is_visitor": boolean,"service_title": string,"starts_at": string,"timezone": string
            }[]
                           },
"send_message":
{ Args: { "p_audience": Json,"p_body": string,"p_church": string,"p_id": string,"p_show_on_home": boolean,"p_title": string }; Returns: number
                           },
"sensitive_access_candidates":
{ Args: { "p_church": string }; Returns: {
              "first_name": string,"is_admin": boolean,"last_name": string,"membership_id": string,"mfa_ready": boolean
            }[]
                           },
"sensitive_access_overview":
{ Args: { "p_church": string }; Returns: {
              "expires_at": string,"first_name": string,"grant_id": string,"grantee_active": boolean,"last_name": string,"membership_id": string,"module_enabled": boolean,"observed_at": string,"reason": string,"revoked_at": string,"scope": string,"scope_detail": string,"source": string
            }[]
                           },
"sensitive_access_recipients":
{ Args: { "p_grant": string }; Returns: {
              "email": string,"expires_at": string,"first_name": string,"grantee_name": string,"revoked": boolean,"scope": string
            }[]
                           },
"sensitive_grantee_is_ready":
{ Args: { "p_membership": string }; Returns: boolean
                           },
"sensitive_notes_directory":
{ Args: { "p_church": string,"p_membership"?: string,"p_query"?: string }; Returns: {
              "first_name": string,"last_name": string,"membership_id": string
            }[]
                           },
"set_church_module":
{ Args: { "p_church": string,"p_enabled": boolean,"p_key": string }; Returns: undefined
                           },
"set_community_logo":
{ Args: { "p_community": string,"p_logo_path": string }; Returns: undefined
                           },
"set_group_presentation":
{ Args: { "p_group": string,"p_icon": string,"p_type": string,"p_whatsapp": string }; Returns: undefined
                           },
"set_membership_requirements":
{ Args: { "p_church": string,"p_keys": (string)[] }; Returns: undefined
                           },
"set_my_birthday_visibility":
{ Args: { "p_community": string,"p_visibility": string }; Returns: undefined
                           },
"set_my_email_announcements":
{ Args: { "p_church": string,"p_consent": boolean }; Returns: undefined
                           },
"set_my_notification_preferences":
{ Args: { "p_alerts": boolean,"p_announcements": boolean,"p_church": string,"p_groups": boolean,"p_live": boolean,"p_live_during_quiet": boolean,"p_quiet_end": string,"p_quiet_hours": boolean,"p_quiet_start": string }; Returns: undefined
                           },
"set_pastoral_note_legal_hold":
{ Args: { "p_hold": boolean,"p_note": string }; Returns: undefined
                           },
"start_live":
{ Args: { "p_church": string,"p_platforms": (string)[] }; Returns: string
                           },
"store_recovery_codes":
{ Args: { "p_code_hashes": (string)[] }; Returns: undefined
                           },
"submit_feedback":
{ Args: { "p_church": string,"p_message": string,"p_page": string }; Returns: string
                           },
"submit_member_invitation":
{ Args: { "p_birth_date": string,"p_children": Json,"p_community": string,"p_consent_version": string,"p_first_name": string,"p_hash": string,"p_heard_from": string,"p_last_name": string,"p_sex": string,"p_status": Database["public"]['Enums']["membership_status"] }; Returns: {
              "invitation_id": string,"needs_approval": boolean
            }[]
                           },
"submit_registration_request":
{ Args: { "p_birth_date": string,"p_children"?: Json,"p_code": string,"p_community": string,"p_consent_version": string,"p_email": string,"p_first_name": string,"p_heard_from": string,"p_last_name": string,"p_phone": string,"p_sex": string,"p_status": Database["public"]['Enums']["membership_status"] }; Returns: string
                           },
"sync_offline_attendance":
{ Args: { "p_church": string,"p_client": string,"p_person": string,"p_reason"?: string,"p_service": string }; Returns: string
                           },
"training_candidates":
{ Args: { "p_church": string }; Returns: {
              "first_name": string,"last_name": string,"person_id": string,"roles": (string)[]
            }[]
                           },
"transfer_principal_pastor":
{ Args: { "p_membership": string }; Returns: string
                           },
"triage_feedback":
{ Args: { "p_done"?: boolean,"p_feedback": string,"p_severity": string }; Returns: boolean
                           },
"unsave_item":
{ Args: { "p_id": string }; Returns: undefined
                           },
"unsubscribe_email_announcements":
{ Args: { "p_token": string }; Returns: string
                           },
"update_church_settings":
{ Args: { "p_absence_threshold": number,"p_church": string,"p_dept_join_policy": string,"p_notes_retention_years": number }; Returns: undefined
                           },
"update_donation":
{ Args: { "p_amount_cents": number,"p_category": string,"p_donated_on": string,"p_id": string,"p_method": string,"p_person"?: string,"p_service"?: string }; Returns: undefined
                           },
"update_my_profile":
{ Args: { "p_birth_date"?: string,"p_community": string,"p_first_name": string,"p_last_name": string,"p_phone"?: string,"p_sex"?: string }; Returns: undefined
                           },
"verify_user_password":
{ Args: { "p_password": string,"p_user": string }; Returns: boolean
                           },
"verse_of_the_day":
{ Args: { "p_at"?: string,"p_church": string }; Returns: {
              "day_of_year": number,"reference": string,"text": string,"timezone": string
            }[]
                           },
"visited_church":
{ Args: { "p_community": string,"p_slug": string }; Returns: Json
                           },
"welcome_directory":
{ Args: { "p_church": string,"p_membership"?: string,"p_query"?: string }; Returns: {
              "email": string,"first_name": string,"last_name": string,"membership_id": string,"person_id": string,"phone": string
            }[]
                           },
"withdraw_message":
{ Args: { "p_message": string }; Returns: undefined
                           }
          }
          Enums: {
            "app_role": "super_admin"|"pastor"|"treasurer"|"tribe_leader"|"dept_leader"|"media"|"welcome"|"member","membership_status": "visitor"|"newcomer"|"assembly"|"member"|"child"|"transferred"|"left"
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
  "public": {
          Enums: {
            "app_role": ["super_admin", "pastor", "treasurer", "tribe_leader", "dept_leader", "media", "welcome", "member"],"membership_status": ["visitor", "newcomer", "assembly", "member", "child", "transferred", "left"]
          }
        }
} as const
