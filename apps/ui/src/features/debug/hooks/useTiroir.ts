import { useCallback, useEffect, useState } from "react";

interface Tiroir {
  isOpen: boolean;
  ouvrir: () => void;
  fermer: () => void;
}

// État d'un tiroir latéral : fermeture sur Échap, défilement de la page bloqué tant qu'il est ouvert
export function useTiroir(): Tiroir {
  const [isOpen, setIsOpen] = useState(false);

  const ouvrir = useCallback(() => setIsOpen(true), []);
  const fermer = useCallback(() => setIsOpen(false), []);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") fermer();
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, fermer]);

  useEffect(() => {
    document.body.style.overflow = isOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  return { isOpen, ouvrir, fermer };
}
