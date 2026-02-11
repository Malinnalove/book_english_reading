export interface AuthUser {
  id: string;
  email: string;
  name: string | null;
}

export interface AuthSuccessResponse {
  ok: boolean;
  token: string;
  user: AuthUser;
}

export interface AuthMeResponse {
  ok: boolean;
  user: AuthUser;
}

export interface AuthErrorResponse {
  ok: false;
  message?: string;
}
