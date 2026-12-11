"use client";

import { useEffect, useState } from "react";

function verifyOffline(worker: ServiceWorker): Promise<boolean> {
  return new Promise(resolve => {
    const channel = new MessageChannel();
    const finish = (complete: boolean) => { clearTimeout(timer); channel.port1.close(); resolve(complete); };
    const timer = window.setTimeout(() => finish(false), 5000);
    channel.port1.onmessage = event => finish(event.data?.type === "CNA_OFFLINE_STATUS" && event.data.complete === true);
    try { worker.postMessage({ type: "CNA_OFFLINE_STATUS" }, [channel.port2]); }
    catch { finish(false); }
  });
}
export function OfflineCache({ basePath }: { basePath: string }) {
  const [status, setStatus] = useState("");
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    let mounted = true;
    let generation = 0;
    let installTimer: number | undefined;
    let registration: ServiceWorkerRegistration | undefined;
    let installing: ServiceWorker | null = null;
    const show = (text: string) => { if (mounted) setStatus(text); };
    function check() {
      const active = navigator.serviceWorker.controller ?? registration?.active;
      if (!active) return;
      clearTimeout(installTimer);
      const request = ++generation;
      void verifyOffline(active).then(complete => {
        if (mounted && generation === request) show(complete ? "Available offline" : "Offline saving unavailable");
      });
    }
    function workerChanged() {
      if (installing?.state === "redundant" && !registration?.active) {
        clearTimeout(installTimer);
        show("Offline saving unavailable");
      }
    }
    function register() {
      show("Saving for offline use…");
      installTimer = window.setTimeout(() => show("Offline saving unavailable"), 190_000);
      check(); // Existing active workers can verify even when re-registration fails offline.
      void navigator.serviceWorker.register(`${basePath}/sw.js`, { scope: `${basePath}/`, updateViaCache: "none" }).then(value => {
        if (!mounted) return;
        registration = value;
        installing = value.installing;
        installing?.addEventListener("statechange", workerChanged);
        check();
        void navigator.serviceWorker.ready.then(() => { if (mounted) check(); });
      }).catch(() => {
        if (!mounted) return;
        clearTimeout(installTimer);
        if (navigator.serviceWorker.controller) check();
        else show("Offline saving unavailable");
      });
    }
    navigator.serviceWorker.addEventListener("controllerchange", check);
    window.addEventListener("focus", check);
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
    return () => {
      mounted = false;
      clearTimeout(installTimer);
      installing?.removeEventListener("statechange", workerChanged);
      navigator.serviceWorker.removeEventListener("controllerchange", check);
      window.removeEventListener("focus", check);
      window.removeEventListener("load", register);
    };
  }, [basePath]);
  return status ? <span role="status">{status}</span> : null;
}
