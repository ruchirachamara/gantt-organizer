export type RefreshTokenRecord = {
  /** SHA-256 hex of the opaque refresh token. */
  hash: string;
  expiresAt: string;
  createdAt: string;
};

export type PasswordResetRecord = {
  /** SHA-256 hex of the opaque reset token. */
  hash: string;
  expiresAt: string;
  createdAt: string;
};

export type AuthProvider = "local" | "google" | "linkedin";

export type UserDocument = {
  id: string;
  email?: string;
  emailLower?: string;
  username?: string;
  usernameLower?: string;
  passwordHash?: string;
  givenName?: string;
  familyName?: string;
  name?: string;
  picture?: string;
  providers: AuthProvider[];
  refreshTokens: RefreshTokenRecord[];
  passwordReset?: PasswordResetRecord | null;
  createdAt: string;
  updatedAt: string;
};
