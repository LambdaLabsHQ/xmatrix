export type AgentLifetime = "short" | "long";

export interface AuthUser {
  id: string;
  email: string;
  name?: string;
  avatarUrl?: string;
}

export type AuthProvider = "supabase" | "better-auth" | "mock";

export interface AuthResponse {
  token: string;
  refreshToken?: string;
  authProvider?: AuthProvider;
  user: AuthUser;
  hubUrl: string;
  relayUrl: string;
}
