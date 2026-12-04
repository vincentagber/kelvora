// MySQL replacement for database types (matches MySQL schema derived from full_schema.sql + migrations).

export type SubscriptionPlan = "starter" | "growth" | "business" | "enterprise" | "custom";
export type CurrencyCode = "NGN" | "USD";
export type AppRole =
  | "requester"
  | "approver"
  | "procurement_officer"
  | "finance"
  | "executive"
  | "admin";

export type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

export interface Database {
  public: {
    Tables: {
      users: {
        Row: { id: string; email: string; password_hash: string; role: string; created_at: string };
        Insert: { id?: string; email: string; password_hash: string; role?: string };
        Update: { id?: string; email?: string; password_hash?: string; role?: string };
      };
      organizations: {
        Row: {
          id: string;
          name: string;
          base_currency: CurrencyCode;
          plan: SubscriptionPlan;
          status: string;
          primary_contact_email: string | null;
          suspended_at: string | null;
          suspension_reason: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          base_currency?: CurrencyCode;
          plan?: SubscriptionPlan;
          status?: string;
          primary_contact_email?: string | null;
        };
        Update: Record<string, any>;
      };
      profiles: {
        Row: {
          id: string;
          org_id: string | null;
          full_name: string;
          email: string;
          department: string | null;
          phone: string | null;
          avatar_url: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          org_id?: string | null;
          full_name?: string;
          email: string;
          department?: string | null;
          phone?: string | null;
          avatar_url?: string | null;
        };
        Update: Record<string, any>;
      };
      user_roles: {
        Row: { id: string; user_id: string; org_id: string; role: AppRole; created_at: string };
        Insert: { id?: string; user_id: string; org_id: string; role: AppRole };
        Update: Record<string, any>;
      };
      platform_admins: {
        Row: { id: string; user_id: string | null; email: string; note: string | null; created_at: string };
        Insert: { id?: string; user_id?: string | null; email: string; note?: string | null };
        Update: Record<string, any>;
      };
      org_invitations: {
        Row: {
          id: string;
          org_id: string;
          email: string;
          roles: AppRole[];
          status: string;
          invited_by: string | null;
          accepted_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Record<string, any>;
        Update: Record<string, any>;
      };
      projects: {
        Row: {
          id: string;
          org_id: string;
          name: string;
          location: string | null;
          budget_amount: number | null;
          created_at: string;
        };
        Insert: Record<string, any>;
        Update: Record<string, any>;
      };
      sites: {
        Row: {
          id: string;
          org_id: string;
          project_id: string;
          name: string;
          location: string | null;
          contact_person: string | null;
          contact_phone: string | null;
          created_at: string;
        };
        Insert: Record<string, any>;
        Update: Record<string, any>;
      };
      units_of_measure: {
        Row: { id: string; org_id: string; code: string; name: string; symbol: string | null; created_at: string };
        Insert: Record<string, any>;
        Update: Record<string, any>;
      };
      item_categories: {
        Row: { id: string; org_id: string; code: string; name: string; description: string | null; created_at: string };
        Insert: Record<string, any>;
        Update: Record<string, any>;
      };
      suppliers: {
        Row: {
          id: string;
          org_id: string;
          name: string;
          contact_name: string | null;
          email: string | null;
          phone: string | null;
          tax_id: string | null;
          address: string | null;
          is_compliant: boolean;
          rating: number | null;
          created_at: string;
        };
        Insert: Record<string, any>;
        Update: Record<string, any>;
      };
      items: {
        Row: {
          id: string;
          org_id: string;
          category_id: string | null;
          uom_id: string | null;
          sku: string | null;
          name: string;
          description: string | null;
          estimated_unit_price: number;
          currency: CurrencyCode;
          preferred_supplier_id: string | null;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Record<string, any>;
        Update: Record<string, any>;
      };
      cost_codes: {
        Row: {
          id: string;
          org_id: string;
          project_id: string | null;
          code: string;
          description: string;
          allocated_amount: number;
          committed_amount: number;
          incurred_amount: number;
          currency: CurrencyCode;
          created_at: string;
        };
        Insert: Record<string, any>;
        Update: Record<string, any>;
      };
      approval_rules: {
        Row: {
          id: string;
          org_id: string;
          label: string;
          min_amount: number;
          max_amount: number | null;
          required_roles: AppRole[];
          extra_role_if_unbudgeted: AppRole | null;
          approval_mode: string;
          sort_order: number;
          is_active: boolean;
          created_at: string;
        };
        Insert: Record<string, any>;
        Update: Record<string, any>;
      };
      requisitions: {
        Row: {
          id: string;
          org_id: string;
          project_id: string | null;
          requester_id: string;
          reference: string;
          title: string;
          notes: string | null;
          delivery_location: string | null;
          needed_by: string | null;
          currency: CurrencyCode;
          total_amount: number;
          is_unbudgeted: boolean;
          status: string;
          submitted_at: string | null;
          created_at: string;
          updated_at: string;
          projects?: { name: string; location?: string | null } | null;
          requisition_items?: Database["public"]["Tables"]["requisition_items"]["Row"][];
        };
        Insert: Record<string, any>;
        Update: Record<string, any>;
      };
      requisition_items: {
        Row: {
          id: string;
          requisition_id: string;
          item_id: string | null;
          cost_code_id: string | null;
          description: string;
          quantity: number;
          unit: string;
          estimated_unit_price: number;
          attachments: any;
          sort_order: number;
          requisitions?: any;
        };
        Insert: Record<string, any>;
        Update: Record<string, any>;
      };
      approval_steps: {
        Row: {
          id: string;
          org_id: string;
          requisition_id: string;
          step_order: number;
          required_role: AppRole;
          reason: string | null;
          status: string;
          decided_by: string | null;
          decided_at: string | null;
          comment: string | null;
          created_at: string;
        };
        Insert: Record<string, any>;
        Update: Record<string, any>;
      };
      approval_audit_log: {
        Row: {
          id: string;
          org_id: string;
          requisition_id: string | null;
          actor_id: string | null;
          actor_name: string | null;
          actor_role: AppRole | null;
          action: string;
          detail: string | null;
          amount: number | null;
          currency: string | null;
          event_type: string;
          entity_type: string;
          entity_id: string | null;
          payload_hash: string | null;
          previous_hash: string | null;
          hash_version: number | null;
          created_at: string;
        };
        Insert: Record<string, any>;
        Update: Record<string, any>;
      };
      approval_delegations: {
        Row: {
          id: string;
          org_id: string;
          delegator_id: string;
          substitute_id: string;
          start_date: string;
          end_date: string;
          reason: string | null;
          status: string;
          created_at: string;
          updated_at: string;
          profiles?: { id: string; full_name: string } | null;
        };
        Insert: Record<string, any>;
        Update: Record<string, any>;
      };
      rfqs: {
        Row: {
          id: string;
          org_id: string;
          requisition_id: string;
          reference: string;
          title: string;
          instructions: string | null;
          closes_at: string;
          status: string;
          closed_notified_at: string | null;
          all_responded_notified_at: string | null;
          created_by: string;
          created_at: string;
          requisitions?: any;
          rfq_invitations?: any[];
          quotes?: any[];
        };
        Insert: Record<string, any>;
        Update: Record<string, any>;
      };
      rfq_invitations: {
        Row: {
          id: string;
          org_id: string;
          rfq_id: string;
          supplier_id: string;
          token: string;
          expires_at: string;
          opened_at: string | null;
          responded_at: string | null;
          created_at: string;
          suppliers?: any;
          rfqs?: any;
        };
        Insert: Record<string, any>;
        Update: Record<string, any>;
      };
      quotes: {
        Row: {
          id: string;
          org_id: string;
          rfq_id: string;
          supplier_id: string;
          currency: CurrencyCode;
          subtotal: number;
          vat_amount: number;
          delivery_charge: number;
          total_amount: number;
          validity_days: number | null;
          lead_time_days: number | null;
          payment_terms: string | null;
          warranty_note: string | null;
          attachment_path: string | null;
          status: string;
          is_proxy: boolean;
          proxy_entered_by: string | null;
          proxy_source: string | null;
          proxy_evidence_url: string | null;
          proxy_notes: string | null;
          valid_from: string;
          valid_until: string;
          submitted_at: string;
          suppliers?: any;
          quote_items?: any[];
        };
        Insert: Record<string, any>;
        Update: Record<string, any>;
      };
      quote_items: {
        Row: {
          id: string;
          quote_id: string;
          requisition_item_id: string | null;
          description: string;
          quantity: number;
          unit_price: number;
          vat_rate: number;
          vat_amount: number;
          currency: CurrencyCode;
          sort_order: number;
        };
        Insert: Record<string, any>;
        Update: Record<string, any>;
      };
      purchase_orders: {
        Row: {
          id: string;
          org_id: string;
          po_number: string;
          requisition_id: string | null;
          rfq_id: string | null;
          quote_id: string | null;
          supplier_id: string | null;
          project_id: string | null;
          settlement_currency: CurrencyCode;
          total_amount: number;
          fx_rate_note: string | null;
          delivery_address: string | null;
          status: string;
          override_reason: string | null;
          recommended_quote_id: string | null;
          revision_count: number;
          baseline_po_number: string | null;
          issued_by: string;
          issued_at: string;
          acknowledged_at: string | null;
          acknowledged_by_name: string | null;
          suppliers?: any;
          requisitions?: any;
          po_line_items?: any[];
          delivery_receipts?: any[];
        };
        Insert: Record<string, any>;
        Update: Record<string, any>;
      };
      po_line_items: {
        Row: {
          id: string;
          purchase_order_id: string;
          item_id: string | null;
          cost_code_id: string | null;
          description: string;
          quantity: number;
          unit_price: number;
          currency: CurrencyCode;
          sort_order: number;
        };
        Insert: Record<string, any>;
        Update: Record<string, any>;
      };
      po_change_orders: {
        Row: {
          id: string;
          org_id: string;
          purchase_order_id: string;
          revision_number: number;
          revised_po_number: string;
          previous_total_amount: number;
          new_total_amount: number;
          delta_amount: number;
          currency: CurrencyCode;
          reason: string;
          requested_by: string | null;
          modified_items: any;
          status: string;
          created_at: string;
        };
        Insert: Record<string, any>;
        Update: Record<string, any>;
      };
      delivery_receipts: {
        Row: {
          id: string;
          org_id: string;
          purchase_order_id: string;
          project_id: string | null;
          receiving_officer_id: string | null;
          receiving_officer_name: string;
          delivery_note_ref: string | null;
          delivered_at: string;
          status: string;
          quality_observations: string | null;
          photos: any;
          created_at: string;
          purchase_orders?: any;
          delivery_receipt_items?: any[];
        };
        Insert: Record<string, any>;
        Update: Record<string, any>;
      };
      delivery_receipt_items: {
        Row: {
          id: string;
          delivery_receipt_id: string;
          po_item_id: string | null;
          description: string;
          quantity_delivered: number;
          quantity_accepted: number;
          quantity_rejected: number;
          rejection_reason: string | null;
        };
        Insert: Record<string, any>;
        Update: Record<string, any>;
      };
      invoices: {
        Row: {
          id: string;
          org_id: string;
          purchase_order_id: string | null;
          supplier_id: string | null;
          invoice_number: string;
          issue_date: string;
          due_date: string;
          currency: CurrencyCode;
          subtotal: number;
          vat_amount: number;
          total_amount: number;
          wht_applicable: boolean;
          wht_rate: number;
          wht_amount: number;
          wht_credit_note_received: boolean;
          wht_credit_note_reference: string | null;
          seller_legal_name: string | null;
          seller_tin: string | null;
          buyer_legal_name: string | null;
          buyer_tin: string | null;
          irn: string | null;
          irn_clearance_status: string;
          irn_cleared_at: string | null;
          clearance_reference: string | null;
          clearance_status: string | null;
          three_way_match_status: string;
          match_discrepancies: any;
          line_items: any;
          status: string;
          notes: string | null;
          created_at: string;
          purchase_orders?: any;
          invoice_items?: any[];
        };
        Insert: Record<string, any>;
        Update: Record<string, any>;
      };
      invoice_items: {
        Row: {
          id: string;
          invoice_id: string;
          po_item_id: string | null;
          description: string;
          quantity: number;
          unit_price: number;
          vat_rate: number;
          total_amount: number;
        };
        Insert: Record<string, any>;
        Update: Record<string, any>;
      };
      payments: {
        Row: {
          id: string;
          org_id: string;
          invoice_id: string | null;
          purchase_order_id: string | null;
          amount: number;
          currency: CurrencyCode;
          payment_method: string;
          payment_reference: string | null;
          paid_at: string;
          status: string;
          notes: string | null;
          created_at: string;
        };
        Insert: Record<string, any>;
        Update: Record<string, any>;
      };
      billing_invoices: {
        Row: {
          id: string;
          org_id: string;
          invoice_number: string;
          plan: SubscriptionPlan;
          period_start: string;
          period_end: string;
          description: string | null;
          subtotal: number;
          vat_rate: number;
          vat_amount: number;
          total_amount: number;
          currency: CurrencyCode;
          status: string;
          issue_date: string;
          due_date: string;
          paid_at: string | null;
          payment_reference: string | null;
          marked_paid_by: string | null;
          notes: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Record<string, any>;
        Update: Record<string, any>;
      };
      notifications: {
        Row: {
          id: string;
          org_id: string;
          user_id: string;
          kind: string;
          title: string;
          body: string | null;
          rfq_id: string | null;
          requisition_id: string | null;
          read_at: string | null;
          created_at: string;
        };
        Insert: Record<string, any>;
        Update: Record<string, any>;
      };
      security_events: {
        Row: {
          id: string;
          event: string;
          email: string | null;
          ip_address: string | null;
          user_agent: string | null;
          detail: string | null;
          created_at: string;
        };
        Insert: Record<string, any>;
        Update: Record<string, any>;
      };
      ndpa_consent_logs: {
        Row: {
          id: string;
          org_id: string;
          user_id: string | null;
          consent_type: string;
          granted: boolean;
          ip_address: string | null;
          details: string | null;
          created_at: string;
        };
        Insert: Record<string, any>;
        Update: Record<string, any>;
      };
      secure_action_tokens: {
        Row: {
          id: string;
          org_id: string;
          token_hash: string;
          action_type: string;
          entity_type: string;
          entity_id: string;
          actor_id: string | null;
          recipient_identifier: string;
          expires_at: string;
          used_at: string | null;
          created_at: string;
        };
        Insert: Record<string, any>;
        Update: Record<string, any>;
      };
      tenant_subscriptions: {
        Row: {
          id: string;
          org_id: string;
          invoice_reference: string;
          plan_tier: string;
          billing_cycle: string;
          amount_ngn: number;
          payment_method: string;
          virtual_account_bank: string | null;
          virtual_account_number: string | null;
          virtual_account_name: string | null;
          status: string;
          payment_gateway: string | null;
          payment_gateway_reference: string | null;
          transfer_reference: string | null;
          transfer_bank_name: string | null;
          transfer_notes: string | null;
          transfer_submitted_at: string | null;
          settled_by_user_id: string | null;
          settlement_source: string | null;
          period_start: string;
          period_end: string;
          cleared_at: string | null;
          settled_at: string | null;
          created_at: string;
        };
        Insert: Record<string, any>;
        Update: Record<string, any>;
      };
      processed_webhook_events: {
        Row: { id: string; provider: string; event_type: string | null; processed_at: string };
        Insert: Record<string, any>;
        Update: Record<string, any>;
      };
      org_po_sequences: {
        Row: { org_id: string; last_sequence_number: number; updated_at: string };
        Insert: Record<string, any>;
        Update: Record<string, any>;
      };
    };
    Enums: {
      subscription_plan: SubscriptionPlan;
      currency_code: CurrencyCode;
      app_role: AppRole;
    };
  };
}
