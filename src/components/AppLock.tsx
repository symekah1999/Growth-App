"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Delete, Fingerprint, Lock, ShieldCheck, Sprout } from "lucide-react";
import { signOut } from "@/app/logout/actions";

/**
 * App lock: a PIN (and optionally the phone's fingerprint / face unlock) in front of Growth OS on
 * this device. It's a privacy screen for a phone left on a table — your account itself is still
 * protected by sign-in. Settings live on this device only (localStorage).
 */

export const LOCK_KEY = "growthos.lock";
const UNLOCKED = "growthos.unlocked";
const HIDDEN_AT = "growthos.hiddenAt";
type LockConfig = { salt: string; hash: string; len: number; cred?: string; minutes: number };

const enc = new TextEncoder();
const b64 = (buf: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(buf as ArrayBuffer))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
async function hashPin(pin: string, salt: string) {
  return b64(await crypto.subtle.digest("SHA-256", enc.encode(`${salt}:${pin}`)));
}
export function readLock(): LockConfig | null {
  try {
    return JSON.parse(localStorage.getItem(LOCK_KEY) ?? "null");
  } catch {
    return null;
  }
}
function writeLock(c: LockConfig | null) {
  try {
    if (c) localStorage.setItem(LOCK_KEY, JSON.stringify(c));
    else localStorage.removeItem(LOCK_KEY);
  } catch {}
}
function setLocked(on: boolean) {
  try {
    if (on) {
      document.documentElement.dataset.locked = "1";
      sessionStorage.removeItem(UNLOCKED);
    } else {
      delete document.documentElement.dataset.locked;
      sessionStorage.setItem(UNLOCKED, "1");
    }
  } catch {}
}
async function biometric(cred: string) {
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  await navigator.credentials.get({ publicKey: { challenge, allowCredentials: [{ id: unb64(cred), type: "public-key" }], userVerification: "required", timeout: 60_000 } });
}

/** Mounted in the app layout: shows the lock screen when needed. */
export function AppLock() {
  const [cfg, setCfg] = useState<LockConfig | null>(null);
  const [locked, setLockedState] = useState(false);
  const [pin, setPin] = useState("");
  const [err, setErr] = useState("");
  const [shake, setShake] = useState(false);
  const fails = useRef(0);
  const [waitUntil, setWaitUntil] = useState(0);
  const forgot = useRef<HTMLFormElement>(null);

  const lock = useCallback(() => {
    setLocked(true);
    setLockedState(true);
    setPin("");
  }, []);
  const unlock = useCallback(() => {
    setLocked(false);
    setLockedState(false);
    setPin("");
    setErr("");
    fails.current = 0;
  }, []);

  useEffect(() => {
    const c = readLock();
    setCfg(c);
    if (!c) {
      setLocked(false);
      return;
    }
    if (document.documentElement.dataset.locked || sessionStorage.getItem(UNLOCKED) !== "1") lock();
    const onVis = () => {
      if (document.hidden) sessionStorage.setItem(HIDDEN_AT, String(Date.now()));
      else {
        const at = Number(sessionStorage.getItem(HIDDEN_AT) ?? 0);
        if (at && Date.now() - at > (readLock()?.minutes ?? 5) * 60_000) lock();
      }
    };
    const onLockNow = () => lock();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("growthos:lock", onLockNow);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("growthos:lock", onLockNow);
    };
  }, [lock]);

  // Offer the fingerprint straight away when the lock appears.
  useEffect(() => {
    if (locked && cfg?.cred) biometric(cfg.cred).then(unlock).catch(() => {});
  }, [locked, cfg?.cred, unlock]);

  const tryPin = useCallback(
    async (p: string) => {
      if (!cfg) return;
      if (Date.now() < waitUntil) return;
      if ((await hashPin(p, cfg.salt)) === cfg.hash) return unlock();
      fails.current++;
      setShake(true);
      setTimeout(() => setShake(false), 400);
      setPin("");
      if (fails.current >= 5) {
        setWaitUntil(Date.now() + 30_000);
        fails.current = 0;
        setErr("Too many tries. Wait 30 seconds.");
      } else setErr("Wrong PIN");
    },
    [cfg, unlock, waitUntil],
  );

  const press = (d: string) => {
    if (Date.now() < waitUntil) return;
    setErr("");
    const next = (pin + d).slice(0, cfg?.len ?? 8);
    setPin(next);
    if (cfg && next.length === cfg.len) void tryPin(next);
  };

  useEffect(() => {
    if (!locked) return;
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") setPin((p) => p.slice(0, -1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!locked || !cfg) return null;
  return (
    <div id="app-lock" role="dialog" aria-modal="true" aria-label="Growth OS is locked" className="fixed inset-0 z-[300] flex flex-col items-center justify-center bg-neutral-950 px-6 pb-[env(safe-area-inset-bottom)]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_40%_at_50%_20%,rgba(99,102,241,0.18),transparent)]" />
      <div className="relative flex w-full max-w-xs flex-col items-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-fuchsia-500 shadow-lg shadow-indigo-950/50"><Sprout size={26} className="text-white" /></span>
        <p className="mt-4 flex items-center gap-1.5 text-sm text-neutral-400"><Lock size={13} /> Growth OS is locked</p>
        <div className={`mt-6 flex gap-3 ${shake ? "animate-[shake_0.35s]" : ""}`} aria-live="polite">
          {Array.from({ length: cfg.len }, (_, i) => (
            <span key={i} className={`h-3.5 w-3.5 rounded-full border ${i < pin.length ? "border-indigo-400 bg-indigo-400" : "border-neutral-600"}`} />
          ))}
        </div>
        <p className="mt-3 h-5 text-xs text-rose-300">{err}</p>
        <div className="mt-2 grid w-full grid-cols-3 gap-3">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
            <button key={d} type="button" onClick={() => press(d)} className="h-16 rounded-2xl bg-neutral-900 text-2xl font-medium text-neutral-100 active:bg-neutral-800">{d}</button>
          ))}
          {cfg.cred ? (
            <button type="button" onClick={() => biometric(cfg.cred!).then(unlock).catch(() => setErr("Fingerprint not recognised — use your PIN"))} aria-label="Unlock with fingerprint" className="flex h-16 items-center justify-center rounded-2xl text-indigo-300 active:bg-neutral-900"><Fingerprint size={28} /></button>
          ) : <span />}
          <button type="button" onClick={() => press("0")} className="h-16 rounded-2xl bg-neutral-900 text-2xl font-medium text-neutral-100 active:bg-neutral-800">0</button>
          <button type="button" onClick={() => setPin((p) => p.slice(0, -1))} aria-label="Delete" className="flex h-16 items-center justify-center rounded-2xl text-neutral-400 active:bg-neutral-900"><Delete size={24} /></button>
        </div>
        <form ref={forgot} action={signOut} className="mt-6">
          <button
            type="submit"
            onClick={(e) => {
              if (!confirm("Forgot your PIN? This removes the lock on this device and signs you out. Sign in again with your password.")) e.preventDefault();
              else writeLock(null);
            }}
            className="text-xs text-neutral-500 underline"
          >
            Forgot PIN?
          </button>
        </form>
      </div>
    </div>
  );
}

/** Settings card (Setup page): PIN, fingerprint, auto-lock delay, lock now, turn off. */
export function LockSettings() {
  const [cfg, setCfg] = useState<LockConfig | null>(null);
  const [ready, setReady] = useState(false);
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [cur, setCur] = useState("");
  const [msg, setMsg] = useState("");
  const [canBio, setCanBio] = useState(false);

  useEffect(() => {
    setCfg(readLock());
    setReady(true);
    const P = (window as unknown as { PublicKeyCredential?: { isUserVerifyingPlatformAuthenticatorAvailable?: () => Promise<boolean> } }).PublicKeyCredential;
    P?.isUserVerifyingPlatformAuthenticatorAvailable?.().then(setCanBio).catch(() => setCanBio(false));
  }, []);

  const save = (c: LockConfig | null, m: string) => {
    writeLock(c);
    setCfg(c);
    setMsg(m);
    if (c) setLocked(false);
  };

  const setPinNow = async () => {
    if (!/^\d{4,8}$/.test(a)) return setMsg("Use 4 to 8 digits.");
    if (a !== b) return setMsg("The two PINs don't match.");
    if (cfg && (await hashPin(cur, cfg.salt)) !== cfg.hash) return setMsg("Current PIN is wrong.");
    const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
    save({ salt, hash: await hashPin(a, salt), len: a.length, cred: cfg?.cred, minutes: cfg?.minutes ?? 5 }, cfg ? "PIN changed." : "App lock is on.");
    setA(""); setB(""); setCur("");
  };

  const addBio = async () => {
    if (!cfg) return;
    try {
      const cred = (await navigator.credentials.create({
        publicKey: {
          challenge: crypto.getRandomValues(new Uint8Array(32)),
          rp: { name: "Growth OS", id: location.hostname },
          user: { id: crypto.getRandomValues(new Uint8Array(16)), name: "growth-os-owner", displayName: "Growth OS" },
          pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
          authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged" },
          timeout: 60_000,
        },
      })) as PublicKeyCredential | null;
      if (!cred) return;
      save({ ...cfg, cred: b64(cred.rawId) }, "Fingerprint unlock added.");
    } catch {
      setMsg("Couldn't add fingerprint on this device.");
    }
  };

  const off = async () => {
    if (!cfg) return;
    if ((await hashPin(cur, cfg.salt)) !== cfg.hash) return setMsg("Enter your current PIN to turn the lock off.");
    save(null, "App lock is off on this device.");
    setCur("");
  };

  const input = "w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 py-2 text-[16px] tracking-[0.3em] text-neutral-100 placeholder:tracking-normal placeholder:text-neutral-600 focus:border-indigo-500 focus:outline-none sm:text-sm";
  if (!ready) return null;
  return (
    <div className="space-y-3">
      <p className="flex items-center gap-2 text-sm text-neutral-300">
        <ShieldCheck size={16} className={cfg ? "text-emerald-400" : "text-neutral-500"} />
        {cfg ? `On · ${cfg.len}-digit PIN${cfg.cred ? " + fingerprint" : ""} · locks after ${cfg.minutes} min away` : "Off on this device"}
      </p>
      <div className="grid gap-2 sm:grid-cols-3">
        {cfg && <input value={cur} onChange={(e) => setCur(e.target.value.replace(/\D/g, ""))} inputMode="numeric" type="password" maxLength={8} placeholder="Current PIN" className={input} />}
        <input value={a} onChange={(e) => setA(e.target.value.replace(/\D/g, ""))} inputMode="numeric" type="password" maxLength={8} placeholder={cfg ? "New PIN" : "PIN (4–8 digits)"} className={input} />
        <input value={b} onChange={(e) => setB(e.target.value.replace(/\D/g, ""))} inputMode="numeric" type="password" maxLength={8} placeholder="Repeat PIN" className={input} />
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={setPinNow} className="h-10 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-500">{cfg ? "Change PIN" : "Turn on app lock"}</button>
        {cfg && canBio && !cfg.cred && <button type="button" onClick={addBio} className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-neutral-700 px-4 text-sm text-neutral-200 hover:bg-neutral-800"><Fingerprint size={15} /> Add fingerprint</button>}
        {cfg && (
          <select value={cfg.minutes} onChange={(e) => save({ ...cfg, minutes: Number(e.target.value) }, "Saved.")} aria-label="Lock after" className="h-10 rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-sm text-neutral-200">
            {[1, 5, 15, 60].map((m) => <option key={m} value={m}>Lock after {m} min away</option>)}
          </select>
        )}
        {cfg && <button type="button" onClick={() => window.dispatchEvent(new Event("growthos:lock"))} className="h-10 rounded-xl border border-neutral-700 px-4 text-sm text-neutral-200 hover:bg-neutral-800">Lock now</button>}
        {cfg && <button type="button" onClick={off} className="h-10 rounded-xl px-3 text-sm text-rose-300 hover:bg-rose-500/10">Turn off</button>}
      </div>
      {msg && <p className="text-xs text-neutral-400" role="status">{msg}</p>}
      <p className="text-[11px] text-neutral-500">Stored on this device only. It hides the app from anyone picking up your phone; your account itself stays protected by sign-in.</p>
    </div>
  );
}
