import { useState } from "react";
import type { FormEvent } from "react";
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  GoogleAuthProvider,
  signInWithPopup,
  linkWithPopup,
  updateProfile,
} from "firebase/auth";
import { auth } from "./auth";
import { money } from "./economy";
import type { Profile } from "./types";

function authMessage(error: unknown) {
  const code = (error as { code?: string }).code || "";
  if (
    code.includes("invalid-credential") ||
    code.includes("wrong-password") ||
    code.includes("user-not-found")
  )
    return "The email or password is incorrect.";
  if (code.includes("email-already-in-use"))
    return "This email already has an account. Choose Sign in.";
  if (code.includes("weak-password"))
    return "Use a password with at least 8 characters.";
  if (code.includes("invalid-email")) return "Enter a valid email address.";
  if (code.includes("too-many-requests"))
    return "Too many attempts. Please try again shortly.";
  if (code.includes("network-request-failed"))
    return "Could not connect. Check your internet connection.";
  if (
    code.includes("popup-closed-by-user") ||
    code.includes("cancelled-popup-request")
  )
    return "Google sign-in was closed. You can try again.";
  if (code.includes("popup-blocked"))
    return "Allow the Google sign-in popup in your browser, then try again.";
  if (code.includes("account-exists-with-different-credential"))
    return "Sign in using your existing password, then choose Connect Google in your account to keep your stats.";
  if (code.includes("credential-already-in-use"))
    return "This Google account is connected to another game account. Sign out and continue with Google to use it.";
  return "Could not complete sign-in. Please try again.";
}

export function AccountPanel({
  profile,
  nickname,
  onResume,
  onClose,
}: {
  profile: Profile | null;
  nickname: string;
  onResume: (code: string) => void;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [accountName, setAccountName] = useState(nickname);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const googleConnected = !!auth.currentUser?.providerData.some(
    (provider) => provider.providerId === "google.com",
  );
  async function googleSignIn() {
    setBusy(true);
    setMessage("");
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    try {
      if (auth.currentUser) {
        await linkWithPopup(auth.currentUser, provider);
        setMessage(
          "Google is connected. Your account, saved seats and stats stay together.",
        );
      } else {
        await signInWithPopup(auth, provider);
      }
    } catch (error) {
      setMessage(authMessage(error));
    } finally {
      setBusy(false);
    }
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      if (mode === "signup") {
        const result = await createUserWithEmailAndPassword(
          auth,
          email.trim(),
          password,
        );
        await updateProfile(result.user, {
          displayName: accountName.trim() || "Player",
        });
      } else await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (error) {
      setMessage(authMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        className="app-modal account-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-title"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          className="modal-close"
          onClick={onClose}
          aria-label="Close account"
        >
          ×
        </button>
        <div className="eyebrow">YOUR SEAT, ANY DEVICE</div>
        <h2 id="account-title">
          {auth.currentUser
            ? auth.currentUser.displayName || "Your account"
            : "Make game night yours."}
        </h2>
        {auth.currentUser ? (
          <>
            <p className="muted">{auth.currentUser.email}</p>
            <div className="stats-grid">
              {Object.entries({
                Matches: profile?.stats.gamesPlayed || 0,
                Wins: profile?.stats.wins || 0,
                "Properties bought": profile?.stats.propertiesBought || 0,
                "Rent earned": money(profile?.stats.rentCollected ?? 0),
                "Rolls played": profile?.stats.turnsPlayed || 0,
              }).map(([name, value]) => (
                <div key={name}>
                  <b>{value}</b>
                  <span>{name}</span>
                </div>
              ))}
            </div>
            <h3>Your saved tables</h3>
            {!profile?.matches.length && (
              <p className="muted">
                Create or join a table while signed in to save your seat here.
              </p>
            )}
            <div className="saved-matches">
              {profile?.matches.map((match) => (
                <button key={match.code} onClick={() => onResume(match.code)}>
                  <span>
                    <b>{match.code}</b>
                    <small>
                      {match.theme} · {match.name}
                    </small>
                  </span>
                  <span>
                    {match.status === "finished" ? "View results" : "Rejoin →"}
                  </span>
                </button>
              ))}
            </div>
            <p className="muted">
              Your match nickname can be changed in the lobby. Stats belong to
              this account.
            </p>
            {!googleConnected && (
              <button
                className="google-signin"
                disabled={busy}
                onClick={() => void googleSignIn()}
              >
                <GoogleMark />
                Connect Google to this account
              </button>
            )}
            {googleConnected && (
              <p className="muted">✓ Google sign-in connected</p>
            )}
            <button
              className="secondary-action"
              onClick={() => void signOut(auth)}
            >
              Sign out
            </button>
          </>
        ) : (
          <>
            <p className="muted">
              Save your stats and recover your seat on another phone or
              computer. You can also keep playing as a guest.
            </p>
            <button
              className="google-signin"
              disabled={busy}
              onClick={() => void googleSignIn()}
            >
              <GoogleMark />
              {busy ? "Connecting…" : "Continue with Google"}
            </button>
            <div className="auth-divider">
              <span>or use email</span>
            </div>
            <div className="segmented">
              <button
                aria-pressed={mode === "signin"}
                onClick={() => setMode("signin")}
              >
                Sign in
              </button>
              <button
                aria-pressed={mode === "signup"}
                onClick={() => setMode("signup")}
              >
                Create account
              </button>
            </div>
            <form className="account-form" onSubmit={submit}>
              {mode === "signup" && (
                <label>
                  Account name
                  <input
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    maxLength={18}
                    required
                    autoComplete="nickname"
                  />
                </label>
              )}
              <label>
                Email
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                />
              </label>
              <label>
                Password
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={mode === "signup" ? 8 : 1}
                  required
                  autoComplete={
                    mode === "signup" ? "new-password" : "current-password"
                  }
                />
              </label>
              <button className="primary-button" disabled={busy}>
                {busy
                  ? "Connecting…"
                  : mode === "signup"
                    ? "Create account"
                    : "Sign in"}
              </button>
            </form>
            <button
              className="text-button"
              onClick={async () => {
                if (!email.trim()) {
                  setMessage("Enter your email above first.");
                  return;
                }
                try {
                  await sendPasswordResetEmail(auth, email.trim());
                  setMessage(
                    "If this address has an account, a password reset email is on its way.",
                  );
                } catch (error) {
                  setMessage(authMessage(error));
                }
              }}
            >
              Forgot password?
            </button>
          </>
        )}
        {message && (
          <p className="form-message" role="status">
            {message}
          </p>
        )}
      </section>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59C10.05 27.14 9.78 25.6 9.78 24s.27-3.14.76-4.59l-7.98-6.19A23.87 23.87 0 0 0 0 24c0 3.87.93 7.53 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.15 1.45-4.92 2.3-8.18 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}
