"use client";

import { useState, useEffect, FormEvent, useCallback } from "react";
import Link from "next/link";

interface MetricCard {
  label: string;
  value: string;
  change: string;
  isPositive: boolean;
}

interface UserAuthLog {
  id: string;
  email: string;
  loginType: "otp" | "password";
  otpCode?: string;
  status: "otp_sent" | "verified" | "failed";
  timestamp: string;
}

interface StaffSession {
  authenticated: boolean;
  staffId: string | null;
  role: string | null;
}

const mockMetrics: MetricCard[] = [
  { label: "Active Orders", value: "38", change: "+14% vs last week", isPositive: true },
  { label: "Total Revenue (INR)", value: "₹2,48,900", change: "+22% vs last month", isPositive: true },
  { label: "Low Stock Items", value: "3", change: "2 restocks needed", isPositive: false },
  { label: "Unfulfilled Items", value: "7", change: "4 ready for dispatch", isPositive: true },
];

const mockRecentOrders = [
  { id: "ORD-9421", customer: "Anita Rao", items: "Stoneware Cup (Clay)", amount: "₹1,450", status: "Paid", date: "Today, 14:20" },
  { id: "ORD-9420", customer: "Vikram Mehta", items: "Canvas Field Tote (Natural)", amount: "₹4,200", status: "Dispatched", date: "Today, 11:45" },
  { id: "ORD-9419", customer: "Pooja Sharma", items: "Washed Linen Throw (Olive)", amount: "₹6,800", status: "Processing", date: "Yesterday, 18:10" },
  { id: "ORD-9418", customer: "Rajesh Nair", items: "Stoneware Cup (Clay) x 2", amount: "₹2,900", status: "Delivered", date: "Yesterday, 15:30" },
];

export function AdminDashboardView() {
  const [selectedTimeframe, setSelectedTimeframe] = useState<"today" | "week" | "month">("week");
  const [authLogs, setAuthLogs] = useState<UserAuthLog[]>([]);
  const [session, setSession] = useState<StaffSession | null>(null);

  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginLoading, setLoginLoading] = useState(false);

  const fetchLogs = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/auth-logs");
      if (res.ok) {
        const data = await res.json();
        setAuthLogs(data.logs || []);
      }
    } catch {
      // offline fallback
    }
  }, []);

  const checkSession = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/session");
      if (res.ok) {
        const data = await res.json();
        setSession(data);
      }
    } catch {
      // offline fallback
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      checkSession();
      fetchLogs();
    }, 0);

    const interval = setInterval(() => {
      fetchLogs();
    }, 5000);

    return () => {
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, [checkSession, fetchLogs]);

  async function handleAdminLogin(e: FormEvent) {
    e.preventDefault();
    setLoginLoading(true);
    setLoginError(null);

    try {
      const response = await fetch("/api/admin/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Invalid email or password.");
      setSession(data.session);
      await checkSession();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Authentication failed";
      setLoginError(msg);
    } finally {
      setLoginLoading(false);
    }
  }

  async function handleAdminLogout() {
    await fetch("/api/admin/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    });
    setSession({ authenticated: false, staffId: null, role: null });
  }

  // If not authenticated, render the dedicated Admin Staff Login interface
  if (!session?.authenticated) {
    return (
      <div className="max-w-md mx-auto py-12 px-4">
        <div className="bg-white border border-stone-200 rounded-2xl p-8 shadow-sm space-y-6">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--rust)]">Staff Authentication</p>
            <h1 className="font-serif text-3xl font-medium text-stone-900 mt-1">Admin Portal Sign In</h1>
            <p className="text-xs text-stone-500 mt-2">
              Sign in with your verified administrator credentials to access the command center, inventory, and order dispatch controls.
            </p>
          </div>

          {loginError && (
            <div role="alert" className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
              {loginError}
            </div>
          )}

          <form onSubmit={handleAdminLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-stone-700 uppercase tracking-wider mb-1">
                Admin Email
              </label>
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg bg-white focus:outline-hidden focus:ring-2 focus:ring-stone-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 uppercase tracking-wider mb-1">
                Password
              </label>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg bg-white focus:outline-hidden focus:ring-2 focus:ring-stone-900 font-mono"
              />
            </div>

            <button
              type="submit"
              disabled={loginLoading}
              className="w-full py-3 bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold uppercase tracking-wider rounded-lg transition shadow-sm cursor-pointer disabled:opacity-50"
            >
              {loginLoading ? "Verifying..." : "Sign In to Admin Console →"}
            </button>
          </form>

          <div className="text-[11px] text-stone-500 pt-3 border-t border-stone-100 flex items-center justify-between">
            <span>Owner Account Privileges</span>
            <span className="font-mono bg-stone-100 px-2 py-0.5 rounded text-stone-700">Full Access</span>
          </div>
        </div>
      </div>
    );
  }

  // Authenticated Admin Dashboard
  return (
    <div className="space-y-8">
      {/* Top Banner & Heading with Logged-in Staff Badge */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-[var(--line)]">
        <div>
          <div className="flex items-center gap-3">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--rust)]">Operations & Controls</p>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-emerald-100 text-emerald-800">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
              {session.role?.toUpperCase()} ({session.staffId})
            </span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl tracking-tight text-stone-900 mt-1">Staff Command Center</h1>
        </div>
        <div className="flex items-center gap-2">
          {(["today", "week", "month"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setSelectedTimeframe(t)}
              className={`px-3 py-1.5 text-xs font-medium rounded capitalize transition cursor-pointer ${
                selectedTimeframe === t
                  ? "bg-stone-900 text-white shadow-sm"
                  : "bg-stone-100 text-stone-600 hover:bg-stone-200"
              }`}
            >
              {t}
            </button>
          ))}
          <button
            onClick={handleAdminLogout}
            className="px-3 py-1.5 text-xs font-medium rounded bg-red-50 text-red-700 hover:bg-red-100 border border-red-200 cursor-pointer ml-2"
          >
            Logout
          </button>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {mockMetrics.map((m) => (
          <div key={m.label} className="p-5 border border-stone-200 bg-white rounded-lg shadow-xs space-y-2">
            <p className="text-xs font-medium text-stone-500 uppercase tracking-wider">{m.label}</p>
            <p className="text-2xl font-serif font-semibold text-stone-900">{m.value}</p>
            <p className={`text-xs ${m.isPositive ? "text-emerald-700" : "text-amber-700 font-medium"}`}>
              {m.change}
            </p>
          </div>
        ))}
      </div>

      {/* Quick Action Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link
          href="/admin/products"
          className="p-5 border border-stone-200 rounded-lg hover:border-stone-400 bg-stone-50/50 hover:bg-white transition group block space-y-2"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-lg font-medium text-stone-900 group-hover:text-stone-700">Catalogue Management</h2>
            <span className="text-xs bg-stone-200 text-stone-700 px-2 py-0.5 rounded font-mono">Upload Items</span>
          </div>
          <p className="text-xs text-stone-600 leading-relaxed">
            Upload items from camera/gallery with multiple photos, set price and initial inventory stock.
          </p>
        </Link>

        <Link
          href="/admin/inventory"
          className="p-5 border border-stone-200 rounded-lg hover:border-stone-400 bg-stone-50/50 hover:bg-white transition group block space-y-2"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-lg font-medium text-stone-900 group-hover:text-stone-700">Stock & Ledger</h2>
            <span className="text-xs bg-amber-100 text-amber-800 px-2 py-0.5 rounded font-mono">Live Sync</span>
          </div>
          <p className="text-xs text-stone-600 leading-relaxed">
            View allocated vs reserved inventory, perform verified stock receipts, adjustments and releases.
          </p>
        </Link>

        <Link
          href="/admin/orders"
          className="p-5 border border-stone-200 rounded-lg hover:border-stone-400 bg-stone-50/50 hover:bg-white transition group block space-y-2"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-lg font-medium text-stone-900 group-hover:text-stone-700">Orders & Dispatches</h2>
            <span className="text-xs bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded font-mono">Processing</span>
          </div>
          <p className="text-xs text-stone-600 leading-relaxed">
            Inspect immutable snapshots, print GST invoices, dispatch consignments and handle refund workflows.
          </p>
        </Link>
      </div>

      {/* User Login & OTP Live Stream */}
      <div className="border border-stone-200 rounded-lg bg-white overflow-hidden shadow-xs">
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between bg-stone-50/70">
          <div>
            <h2 className="font-serif text-lg font-medium text-stone-900">User Login & OTP Activity</h2>
            <p className="text-[11px] text-stone-500">Live monitoring of user sign-ins, generated OTPs, and authentication records</p>
          </div>
          <span className="text-xs font-mono bg-stone-200 text-stone-700 px-2.5 py-1 rounded-full">
            {authLogs.length} Records
          </span>
        </div>
        <div className="overflow-x-auto">
          {authLogs.length > 0 ? (
            <table className="w-full text-left text-xs">
              <thead className="bg-stone-50 border-b border-stone-200 text-stone-500 font-mono uppercase tracking-wider">
                <tr>
                  <th className="px-6 py-3">Timestamp</th>
                  <th className="px-6 py-3">User Email</th>
                  <th className="px-6 py-3">Method</th>
                  <th className="px-6 py-3">OTP Generated</th>
                  <th className="px-6 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 text-stone-700">
                {authLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-stone-50/80 transition">
                    <td className="px-6 py-3.5 font-mono text-stone-500">{log.timestamp}</td>
                    <td className="px-6 py-3.5 font-medium text-stone-900">{log.email}</td>
                    <td className="px-6 py-3.5">
                      <span className="capitalize px-2 py-0.5 bg-stone-100 text-stone-700 rounded font-mono text-[11px]">
                        {log.loginType}
                      </span>
                    </td>
                    <td className="px-6 py-3.5">
                      {log.otpCode ? (
                        <span className="font-mono font-bold tracking-wider bg-amber-50 text-amber-900 border border-amber-200 px-2 py-0.5 rounded text-xs">
                          {log.otpCode}
                        </span>
                      ) : (
                        <span className="text-stone-400">—</span>
                      )}
                    </td>
                    <td className="px-6 py-3.5">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium ${
                          log.status === "verified"
                            ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                            : log.status === "otp_sent"
                            ? "bg-blue-50 text-blue-800 border border-blue-200"
                            : "bg-red-50 text-red-800 border border-red-200"
                        }`}
                      >
                        {log.status === "verified" ? "Verified" : log.status === "otp_sent" ? "OTP Sent" : "Failed"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="p-8 text-center text-xs text-stone-500">
              No user login attempts recorded yet.
            </div>
          )}
        </div>
      </div>

      {/* Recent Orders Table */}
      <div className="border border-stone-200 rounded-lg bg-white overflow-hidden shadow-xs">
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between">
          <h2 className="font-serif text-lg font-medium text-stone-900">Recent Customer Orders</h2>
          <Link href="/admin/orders" className="text-xs font-semibold text-stone-600 hover:text-stone-900 underline">
            View all orders →
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-stone-50 border-b border-stone-200 text-stone-500 font-mono uppercase tracking-wider">
              <tr>
                <th className="px-6 py-3">Order Number</th>
                <th className="px-6 py-3">Customer</th>
                <th className="px-6 py-3">Items</th>
                <th className="px-6 py-3">Amount</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 text-stone-700">
              {mockRecentOrders.map((ord) => (
                <tr key={ord.id} className="hover:bg-stone-50/80 transition">
                  <td className="px-6 py-3.5 font-mono font-medium text-stone-900">{ord.id}</td>
                  <td className="px-6 py-3.5">{ord.customer}</td>
                  <td className="px-6 py-3.5 text-stone-600">{ord.items}</td>
                  <td className="px-6 py-3.5 font-medium">{ord.amount}</td>
                  <td className="px-6 py-3.5">
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium ${
                        ord.status === "Delivered"
                          ? "bg-stone-100 text-stone-800"
                          : ord.status === "Paid"
                          ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                          : ord.status === "Dispatched"
                          ? "bg-sky-50 text-sky-800 border border-sky-200"
                          : "bg-amber-50 text-amber-800 border border-amber-200"
                      }`}
                    >
                      {ord.status}
                    </span>
                  </td>
                  <td className="px-6 py-3.5 text-stone-500">{ord.date}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
