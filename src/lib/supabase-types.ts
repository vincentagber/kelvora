// MySQL replacement for Supabase-generated Database types.
// cPanel VPS deployment: no Supabase, plain MySQL.

export type SubscriptionPlan = "starter" | "growth" | "business" | "enterprise" | "custom";

export type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: { id: string; org_id: string | null; full_name: string | null; email: string; department: string | null; avatar_url: string | null; created_at: string };
        Insert: { id?: string; org_id?: string | null; full_name?: string | null; email: string; department?: string | null; avatar_url?: string | null };
        Update: { id?: string; org_id?: string | null; full_name?: string | null; email?: string; department?: string | null; avatar_url?: string | null };
      };
      organizations: {
        Row: { id: string; name: string; plan: SubscriptionPlan; status: string; primary_contact_email: string; created_at: string; suspended_at: string | null; suspension_reason: string | null };
        Insert: { id?: string; name: string; plan?: SubscriptionPlan; status?: string; primary_contact_email: string };
        Update: { id?: string; name?: string; plan?: SubscriptionPlan; status?: string; primary_contact_email?: string; suspended_at?: string | null; suspension_reason?: string | null };
      };
      user_roles: {
        Row: { id: string; user_id: string; org_id: string; role: string };
        Insert: { id?: string; user_id: string; org_id: string; role: string };
        Update: { id?: string; user_id?: string; org_id?: string; role?: string };
      };
      requisitions: {
        Row: { id: string; reference: string; title: string; status: string; total_amount: number; currency: string; org_id: string; project_id: string | null; needed_by: string | null; created_at: string };
        Insert: { id?: string; reference?: string; title: string; status?: string; total_amount?: number; currency?: string; org_id: string; project_id?: string | null; needed_by?: string | null };
        Update: { id?: string; reference?: string; title?: string; status?: string; total_amount?: number; currency?: string; org_id?: string; project_id?: string | null; needed_by?: string | null };
      };
      requisition_items: {
        Row: { id: string; description: string; quantity: number; estimated_unit_price: number; unit: string | null; requisition_id: string; sort_order: number };
        Insert: { id?: string; description: string; quantity: number; estimated_unit_price: number; unit?: string | null; requisition_id: string; sort_order?: number };
        Update: { id?: string; description?: string; quantity?: number; estimated_unit_price?: number; unit?: string | null; requisition_id?: string; sort_order?: number };
      };
      approval_steps: {
        Row: { id: string; required_role: string; status: string; step_order: number | null; org_id: string; requisition_id: string };
        Insert: { id?: string; required_role: string; status?: string; step_order?: number | null; org_id: string; requisition_id: string };
        Update: { id?: string; required_role?: string; status?: string; step_order?: number | null; org_id?: string; requisition_id?: string };
      };
      purchase_orders: {
        Row: { id: string; po_number: string; total_amount: number; settlement_currency: string; status: string; issued_at: string | null; supplier_id: string | null; requisition_id: string | null; issued_by: string | null; rfq_id: string | null; quote_id: string | null; recommended_quote_id: string | null; override_reason: string | null };
        Insert: { id?: string; po_number: string; total_amount: number; settlement_currency: string; status?: string; issued_at?: string | null; supplier_id?: string | null; requisition_id?: string | null; issued_by?: string | null; rfq_id?: string | null; quote_id?: string | null; recommended_quote_id?: string | null; override_reason?: string | null };
        Update: { id?: string; po_number?: string; total_amount?: number; settlement_currency?: string; status?: string; issued_at?: string | null; supplier_id?: string | null; requisition_id?: string | null; issued_by?: string | null; rfq_id?: string | null; quote_id?: string | null; recommended_quote_id?: string | null; override_reason?: string | null };
      };
      suppliers: {
        Row: { id: string; name: string; org_id: string; contact_email: string | null; contact_phone: string | null; address: string | null; created_at: string };
        Insert: { id?: string; name: string; org_id: string; contact_email?: string | null; contact_phone?: string | null; address?: string | null };
        Update: { id?: string; name?: string; org_id?: string; contact_email?: string | null; contact_phone?: string | null; address?: string | null };
      };
      rfqs: {
        Row: { id: string; reference: string; org_id: string; status: string; created_at: string };
        Insert: { id?: string; reference?: string; org_id: string; status?: string };
        Update: { id?: string; reference?: string; org_id?: string; status?: string };
      };
      quotes: {
        Row: { id: string; rfq_id: string; supplier_id: string; total_amount: number; status: string };
        Insert: { id?: string; rfq_id: string; supplier_id: string; total_amount: number; status?: string };
        Update: { id?: string; rfq_id?: string; supplier_id?: string; total_amount?: number; status?: string };
      };
      delivery_receipts: {
        Row: { id: string; delivered_at: string | null; purchase_order_id: string | null; org_id: string; created_at: string };
        Insert: { id?: string; delivered_at?: string | null; purchase_order_id?: string | null; org_id: string };
        Update: { id?: string; delivered_at?: string | null; purchase_order_id?: string | null; org_id?: string };
      };
      delivery_receipt_items: {
        Row: { id: string; delivery_receipt_id: string; quantity_delivered: number | null; quantity_accepted: number | null };
        Insert: { id?: string; delivery_receipt_id: string; quantity_delivered?: number | null; quantity_accepted?: number | null };
        Update: { id?: string; delivery_receipt_id?: string; quantity_delivered?: number | null; quantity_accepted?: number | null };
      };
      billing_invoices: {
        Row: { id: string; invoice_number: string; org_id: string; plan: SubscriptionPlan; period_start: string; period_end: string; description: string | null; subtotal: number; vat_rate: number; vat_amount: number | null; total_amount: number | null; currency: string; status: string; issue_date: string; due_date: string; paid_at: string | null; payment_reference: string | null; notes: string | null; created_by: string | null };
        Insert: { id?: string; invoice_number: string; org_id: string; plan?: SubscriptionPlan; period_start: string; period_end: string; description?: string | null; subtotal: number; vat_rate: number; vat_amount?: number | null; total_amount?: number | null; currency?: string; status?: string; issue_date: string; due_date: string; paid_at?: string | null; payment_reference?: string | null; notes?: string | null; created_by?: string | null };
        Update: { id?: string; invoice_number?: string; org_id?: string; plan?: SubscriptionPlan; period_start?: string; period_end?: string; description?: string | null; subtotal?: number; vat_rate?: number; vat_amount?: number | null; total_amount?: number | null; currency?: string; status?: string; issue_date?: string; due_date?: string; paid_at?: string | null; payment_reference?: string | null; notes?: string | null; created_by?: string | null };
      };
      tenant_subscriptions: {
        Row: { id: string; invoice_reference: string; payment_gateway_reference: string | null; status: string; org_id: string };
        Insert: { id?: string; invoice_reference: string; payment_gateway_reference?: string | null; status?: string; org_id: string };
        Update: { id?: string; invoice_reference?: string; payment_gateway_reference?: string | null; status?: string; org_id?: string };
      };
      projects: {
        Row: { id: string; org_id: string; name: string; location: string | null; budget_amount: number | null; created_at: string };
        Insert: { id?: string; org_id: string; name: string; location?: string | null; budget_amount?: number | null };
        Update: { id?: string; org_id?: string; name?: string; location?: string | null; budget_amount?: number | null };
      };
      security_events: {
        Row: { id: string; event: string; email: string | null; ip_address: string | null; user_agent: string | null; detail: string | null; created_at: string };
        Insert: { id?: string; event: string; email?: string | null; ip_address?: string | null; user_agent?: string | null; detail?: string | null };
        Update: { id?: string; event?: string; email?: string | null; ip_address?: string | null; user_agent?: string | null; detail?: string | null };
      };
      platform_admins: {
        Row: { id: string; user_id: string | null; email: string };
        Insert: { id?: string; user_id?: string | null; email: string };
        Update: { id?: string; user_id?: string | null; email?: string };
      };
      approval_rules: {
        Row: { id: string; org_id: string; rule: Json };
        Insert: { id?: string; org_id: string; rule: Json };
        Update: { id?: string; org_id?: string; rule?: Json };
      };
      users: {
        Row: { id: string; email: string; password_hash: string; role: string; created_at: string };
        Insert: { id?: string; email: string; password_hash: string; role?: string };
        Update: { id?: string; email?: string; password_hash?: string; role?: string };
      };
    };
    Enums: {
      subscription_plan: SubscriptionPlan;
    };
  };
}
