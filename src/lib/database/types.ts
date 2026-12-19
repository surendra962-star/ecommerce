export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      collections: {
        Row: {
          id: string;
          name: string;
          slug: string;
          description: string;
          image_path: string | null;
          sort_order: number;
          publication_status: 'draft' | 'published' | 'archived';
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database['public']['Tables']['collections']['Row'], 'id' | 'created_at' | 'updated_at'> & {
          id?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['collections']['Insert']>;
      };
      products: {
        Row: {
          id: string;
          name: string;
          slug: string;
          description: string;
          specifications: Json;
          seo_title: string | null;
          seo_description: string | null;
          publication_status: 'draft' | 'published' | 'archived';
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database['public']['Tables']['products']['Row'], 'id' | 'created_at' | 'updated_at'> & {
          id?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['products']['Insert']>;
      };
      product_variants: {
        Row: {
          id: string;
          product_id: string;
          sku: string;
          name: string;
          price_minor: number;
          currency: string;
          stock_quantity: number;
          attributes: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database['public']['Tables']['product_variants']['Row'], 'id' | 'created_at' | 'updated_at'> & {
          id?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['product_variants']['Insert']>;
      };
      carts: {
        Row: {
          id: string;
          opaque_token: string;
          customer_id: string | null;
          expires_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database['public']['Tables']['carts']['Row'], 'id' | 'created_at' | 'updated_at'> & {
          id?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['carts']['Insert']>;
      };
      cart_items: {
        Row: {
          cart_id: string;
          variant_id: string;
          quantity: number;
          price_minor_snapshot: number;
          currency_snapshot: string;
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database['public']['Tables']['cart_items']['Row'], 'created_at' | 'updated_at'> & {
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['cart_items']['Insert']>;
      };
      orders: {
        Row: {
          id: string;
          public_order_number: string;
          checkout_id: string;
          cart_id: string | null;
          customer_id: string | null;
          status: string;
          subtotal_minor: number;
          shipping_minor: number;
          tax_minor: number;
          total_minor: number;
          currency: string;
          delivery_details: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database['public']['Tables']['orders']['Row'], 'id' | 'created_at' | 'updated_at'> & {
          id?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['orders']['Insert']>;
      };
      stock_reservations: {
        Row: {
          id: string;
          variant_id: string;
          quantity: number;
          cart_id: string | null;
          checkout_id: string | null;
          expires_at: string;
          released_at: string | null;
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['stock_reservations']['Row'], 'id' | 'created_at'> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['stock_reservations']['Insert']>;
      };
      stock_movements: {
        Row: {
          id: string;
          variant_id: string;
          movement_type: string;
          quantity_delta: number;
          balance_after: number;
          order_id: string | null;
          reason: string | null;
          staff_id: string | null;
          idempotency_key: string | null;
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['stock_movements']['Row'], 'id' | 'created_at'> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['stock_movements']['Insert']>;
      };
      wishlists: {
        Row: {
          id: string;
          opaque_token: string;
          customer_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database['public']['Tables']['wishlists']['Row'], 'id' | 'created_at' | 'updated_at'> & {
          id?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['wishlists']['Insert']>;
      };
      wishlist_items: {
        Row: {
          wishlist_id: string;
          variant_id: string;
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['wishlist_items']['Row'], 'created_at'> & {
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['wishlist_items']['Insert']>;
      };
      staff_members: {
        Row: {
          id: string;
          customer_id: string | null;
          email: string;
          display_name: string;
          role: 'owner' | 'manager' | 'fulfilment' | 'support';
          active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database['public']['Tables']['staff_members']['Row'], 'id' | 'created_at' | 'updated_at'> & {
          id?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['staff_members']['Insert']>;
      };
      admin_audit_events: {
        Row: {
          id: string;
          staff_id: string | null;
          action: string;
          resource_type: string;
          resource_id: string | null;
          before_state: Json | null;
          after_state: Json | null;
          reason: string | null;
          ip_hash: string | null;
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['admin_audit_events']['Row'], 'id' | 'created_at'> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['admin_audit_events']['Insert']>;
      };
    };
    Views: Record<string, never>;
    Functions: {
      reserve_stock_atomic: {
        Args: {
          p_variant_id: string;
          p_quantity: number;
          p_checkout_id: string;
          p_cart_id?: string;
          p_reservation_minutes?: number;
        };
        Returns: {
          success: boolean;
          message: string;
          reservation_id: string | null;
          available_stock: number;
        };
      };
    };
  };
}

