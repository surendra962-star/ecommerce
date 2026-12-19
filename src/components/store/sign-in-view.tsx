"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";

export function SignInView() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"signin" | "register">("signin");
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    setLoading(true);
    try {
      const response = await fetch("/api/account/sign-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, action: mode === "register" ? "register" : "password" }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Authentication failed");
      setIsLoggedIn(true);
      setMessage({ type: "success", text: data.message });
    } catch (error) {
      setMessage({
        type: "error",
        text: error instanceof Error ? error.message : "Authentication failed",
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid min-h-[55vh] items-start gap-10 lg:grid-cols-2">
      <div>
        <p className="mb-4 text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--rust)]">Customer account</p>
        <h1 className="max-w-xl font-serif text-5xl leading-[0.95] tracking-[-0.04em] sm:text-6xl">
          Sign in to Common Goods.
        </h1>
        <p className="mt-4 max-w-md text-xs leading-relaxed text-stone-600">
          Create an account or sign in to manage addresses, orders, and saved products.
        </p>
      </div>

      <div className="space-y-6 border-t border-[var(--line)] pt-8">
        <div className="flex border-b border-stone-200 pb-4">
          {(["signin", "register"] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => {
                setMode(option);
                setMessage(null);
              }}
              className={`rounded px-3 py-1.5 text-xs font-semibold ${
                mode === option ? "bg-stone-900 text-white" : "text-stone-600 hover:bg-stone-100"
              }`}
            >
              {option === "signin" ? "Sign in" : "Create account"}
            </button>
          ))}
        </div>

        {message && (
          <div
            role={message.type === "error" ? "alert" : "status"}
            className={`rounded-lg border px-4 py-3 text-xs font-medium ${
              message.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-red-200 bg-red-50 text-red-800"
            }`}
          >
            {message.text}
          </div>
        )}

        {isLoggedIn ? (
          <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-6">
            <h3 className="font-serif text-xl font-medium text-emerald-950">Welcome, {email}</h3>
            <Link href="/account/orders" className="button button-primary text-xs">View my orders →</Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <label htmlFor="account-email" className="block text-[11px] font-bold uppercase tracking-[0.12em] text-stone-700">
              Email address
              <input
                id="account-email"
                name="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="mt-2 h-12 w-full rounded-lg border border-stone-300 px-3 text-sm"
              />
            </label>
            <label htmlFor="account-password" className="block text-[11px] font-bold uppercase tracking-[0.12em] text-stone-700">
              Password
              <input
                id="account-password"
                name="password"
                type="password"
                required
                minLength={8}
                autoComplete={mode === "register" ? "new-password" : "current-password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="mt-2 h-12 w-full rounded-lg border border-stone-300 px-3 text-sm"
              />
            </label>
            <button type="submit" disabled={loading} className="button button-primary w-full disabled:opacity-50">
              {loading ? "Please wait…" : mode === "register" ? "Create account" : "Sign in"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
