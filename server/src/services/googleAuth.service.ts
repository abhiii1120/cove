import { env } from "../config/env.js";

const GOOGLE_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO_ENDPOINT = "https://openidconnect.googleapis.com/v1/userinfo";

export type GoogleTokenResponse = {
  access_token: string;
  id_token?: string;
  token_type?: string;
  expires_in?: number;
};

export type GoogleUserProfile = {
  sub: string;
  email: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
};

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(env.googleClientId && env.googleClientSecret);
}

export function buildGoogleAuthUrl(params: {
  state: string;
  redirectUri: string;
}): string {
  const query = new URLSearchParams({
    client_id: env.googleClientId,
    redirect_uri: params.redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state: params.state,
    prompt: "select_account",
  });

  return `${GOOGLE_AUTH_ENDPOINT}?${query.toString()}`;
}

export async function exchangeGoogleCode(params: {
  code: string;
  redirectUri: string;
}): Promise<GoogleTokenResponse> {
  const body = new URLSearchParams({
    code: params.code,
    client_id: env.googleClientId,
    client_secret: env.googleClientSecret,
    redirect_uri: params.redirectUri,
    grant_type: "authorization_code",
  });

  const response = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body.toString(),
  });

  if (!response.ok) {
    let detail = "";
    try {
      const errData = (await response.json()) as {
        error?: string;
        error_description?: string;
      };
      detail = errData.error_description || errData.error || "";
    } catch {
      detail = "";
    }
    throw new Error(
      `Google token exchange failed (${response.status})${detail ? `: ${detail}` : ""}`,
    );
  }

  const data = (await response.json()) as Partial<GoogleTokenResponse>;
  if (!data.access_token) {
    throw new Error("Google token response did not include an access_token");
  }

  return data as GoogleTokenResponse;
}

export async function fetchGoogleUserProfile(
  accessToken: string,
): Promise<GoogleUserProfile> {
  const response = await fetch(GOOGLE_USERINFO_ENDPOINT, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    throw new Error(`Google userinfo request failed with status ${response.status}`);
  }

  const profile = (await response.json()) as Partial<GoogleUserProfile>;
  if (!profile.sub || !profile.email) {
    throw new Error("Google profile is missing required user fields");
  }

  return profile as GoogleUserProfile;
}
