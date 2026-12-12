import { useState } from "react";
import type { FormEvent } from "react";
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from "firebase/auth";
import { auth } from "./auth";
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
                "Rent earned": `$${profile?.stats.rentCollected || 0}`,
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
