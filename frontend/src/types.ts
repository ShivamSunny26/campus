export interface User {
  id: string;
  email: string;
  full_name: string;
  campus_name: string;
  role: string;
  campus_verified: boolean;
}

export interface Listing {
  id: string;
  seller_id: string;
  title: string;
  description: string;
  category: string;
  price: string | number;
  price_unit: string | null;
  pickup_location: string;
  status: string;
  quantity: number;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
}

export interface RegisterPayload {
  email: string;
  password: string;
  full_name: string;
  campus_name: string;
}

export interface ListingPayload {
  title: string;
  description: string;
  category: string;
  price: number;
  price_unit: string;
  pickup_location: string;
  quantity: number;
}