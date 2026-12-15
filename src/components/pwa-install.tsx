"use client";

import { useEffect, useState } from "react";
import { Download, Bookmark, Share, Users } from "lucide-react";
import Link from "next/link";
import { useLanguage } from "./language-provider";

type InstallPrompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export default function PwaInstall() {
  const { language } = useLanguage();
  const spanish = language === "es";
  const [installed, setInstalled] = useState(false);
  const [isIOS, setIOS] = useState(false);
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [help, setHelp] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)");
    const nav = navigator as Navigator & { standalone?: boolean };
    const update = () => setInstalled(standalone.matches || nav.standalone === true);
    update();
    setIOS(/iPhone|iPad|iPod/i.test(nav.userAgent) || (nav.platform === "MacIntel" && nav.maxTouchPoints > 1));
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    };
    const onInstalled = () => {
      setPrompt(null);
      setInstalled(true);
      setHelp(false);
    };
    standalone.addEventListener("change", update);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      standalone.removeEventListener("change", update);
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function install() {
    if (!prompt) {
      setHelp(current => !current);
      return;
    }
    try {
      await prompt.prompt();
      if ((await prompt.userChoice).outcome === "accepted") setHelp(false);
    } catch {
      setHelp(true);
    } finally {
      setPrompt(null);
    }
  }

  return (
    <div className="pwa-tools">
      <div className="pwa-actions">
        {!installed && (
          <button type="button" className="secondary" onClick={() => void install()} aria-expanded={help} aria-controls="pwa-install-help">
            <Download size={17} /> {spanish ? "Instalar app" : "Install app"}
          </button>
        )}
        {installed && <a className="secondary" href="/reminders">{spanish ? "Recordatorios" : "Reminders"}</a>}
        <a className="secondary" href="/offline">
          <Bookmark size={17} /> {spanish ? "Recursos sin conexión" : "Offline resources"}
        </a>
        <Link className="secondary pwa-mobile-community" href="/community" prefetch={false}>
          <Users size={17} /> {spanish ? "Comunidad" : "Community"}
        </Link>
      </div>
      <section id="pwa-install-help" className="pwa-install-help" hidden={!help} aria-label={spanish ? "Cómo instalar" : "How to install"}>
        <h2>{spanish ? "Añadir a la pantalla de inicio" : "Add to your Home Screen"}</h2>
        {isIOS ? (
          <>
            <p><Share size={16} /> {spanish ? "En Safari, pulsa Compartir (o Más y Compartir)." : "In Safari, tap Share (or More, then Share)."}</p>
            <p>{spanish ? "Elige Añadir a pantalla de inicio, activa Abrir como app web si aparece y pulsa Añadir." : "Choose Add to Home Screen, enable Open as Web App if shown, then tap Add."}</p>
          </>
        ) : (
          <p>{spanish ? "Abre el menú del navegador y busca Instalar app o Añadir a pantalla de inicio. En iPhone, usa Safari y Compartir." : "Open your browser menu and look for Install app or Add to Home Screen. On iPhone, use Safari and Share."}</p>
        )}
        <p>{spanish ? "Después, abre Recovery Atlas desde su icono. Guarda una copia sin conexión dentro de la app instalada." : "Then open Recovery Atlas from its icon. Create an offline copy inside the installed app to keep selected resources available."}</p>
        <button type="button" className="text-link" onClick={() => setHelp(false)}>{spanish ? "Cerrar" : "Close instructions"}</button>
      </section>
    </div>
  );
}

