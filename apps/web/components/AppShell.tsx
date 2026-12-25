"use client";

import { useAuth } from "@/lib/auth/AuthProvider";
import { LoginScreen } from "@/components/LoginScreen";
import { SceneBackdrop } from "@/components/Look/SceneBackdrop";
import Timeline from "@/components/Timeline/Timeline";

export const AppShell = () => {
  const { user, ready } = useAuth();

  if (!ready) {
    return (
      <div className="auth-page look-3d surface-atmosphere fixed inset-0 z-50 flex items-center justify-center">
        <SceneBackdrop />
        <div className="auth-glow auth-glow-a" aria-hidden />
        <div className="auth-glow auth-glow-b" aria-hidden />
        <div className="auth-card text-center">
          <div className="auth-avatar" aria-hidden>
            <span className="auth-spinner-light" />
          </div>
          <p className="auth-subtitle m-0">Checking session…</p>
        </div>
      </div>
    );
  }

  if (!user) return <LoginScreen />;

  return (
    <div className="app-page look-3d mx-auto w-full min-w-0 max-w-[1320px]">
      <SceneBackdrop variant="app" />
      <div className="app-glow app-glow-a" aria-hidden />
      <div className="app-glow app-glow-b" aria-hidden />
      <div className="relative z-[1]">
        <Timeline />
      </div>
    </div>
  );
};
