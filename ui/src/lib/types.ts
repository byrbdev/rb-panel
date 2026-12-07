export interface Tool {
  id: string;
  nama: string;
  harga: number;
  sheet_name: string;
  connected: boolean;
  script_hint: string;
  sheet_hint: string;
  has_token: boolean;
}

export interface License {
  id: string;
  kode: string;
  username: string;
  mulai: string;
  expire: string;
  hwid: string;
  status: string;
  tipe: string;
  daftar: string;
  row: number;
  tool_id: string;
  tool_nama: string;
}

export interface Sale {
  id: string;
  tanggal: string;
  username: string;
  tool_id: string;
  tool_nama: string;
  jumlah_pc: number;
  tipe: 'REGULAR' | 'FREE';
  total: number;
  kode: string[];
  expire: string;
  dibuat: string;
}

export interface UsersResponse {
  tools: Tool[];
  users: License[];
  errors: { tool_id: string; nama: string; message: string }[];
  notConnected: { tool_id: string; nama: string }[];
}

export interface SalesResponse {
  sales: Sale[];
  tools: Tool[];
}
