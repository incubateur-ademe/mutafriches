/* eslint-disable no-console */
import React, { useMemo } from "react";
import { DEFAULT_IFRAME_CONTEXT, INTEGRATORS } from "./IframeContext.constants";
import { IframeContext } from "./IframeContext";
import { STORAGE_KEYS } from "../config/storage-keys.config";
import { lireCampagne } from "../utils/campagne.utils";

interface IframeProviderProps {
  children: React.ReactNode;
}

export function IframeProvider({ children }: IframeProviderProps) {
  const contextValue = useMemo(() => {
    // Si on n'est pas dans le browser, retourner les valeurs par défaut
    if (typeof window === "undefined") {
      return DEFAULT_IFRAME_CONTEXT;
    }

    const params = new URLSearchParams(window.location.search);

    // Récupération des paramètres
    const integratorParam = params.get("integrator");
    const callbackUrl = params.get("callbackUrl");
    const callbackLabel = params.get("callbackLabel");

    const inIframe = window.self !== window.top;

    // Gérer le tracking source/ref
    if (integratorParam && INTEGRATORS[integratorParam]) {
      // Mode iframe : stocker dans sessionStorage
      sessionStorage.setItem(STORAGE_KEYS.SOURCE, integratorParam);
      const refParam = params.get("ref") || `iframe-${integratorParam}`;
      sessionStorage.setItem(STORAGE_KEYS.REF, refParam);
    } else {
      // Mode standalone sans intégrateur
      const sourceParam = params.get("source");
      const refParam = lireCampagne(params);

      if (sourceParam) {
        sessionStorage.setItem(STORAGE_KEYS.SOURCE, sourceParam);
      } else {
        sessionStorage.removeItem(STORAGE_KEYS.SOURCE);
      }

      if (refParam) {
        sessionStorage.setItem(STORAGE_KEYS.REF, refParam);
      } else {
        sessionStorage.removeItem(STORAGE_KEYS.REF);
      }
    }

    // Si pas d'intégrateur, on est en mode standalone
    if (!integratorParam) {
      return DEFAULT_IFRAME_CONTEXT;
    }

    // Validation de l'intégrateur
    const integratorConfig = INTEGRATORS[integratorParam] || null;

    if (!integratorConfig) {
      console.error("Intégrateur non reconnu :", integratorParam);
      return DEFAULT_IFRAME_CONTEXT; // Rejeter les intégrateurs non reconnus
    }

    // Validation de l'URL de callback
    let parentOrigin: string | null = null;
    let validCallbackUrl: string | null = null;

    if (callbackUrl) {
      try {
        const url = new URL(callbackUrl);
        // Seul un lien web est ouvert dans un nouvel onglet : jamais javascript:, data:, file:
        if (url.protocol !== "https:" && url.protocol !== "http:") {
          console.error("Schéma d'URL de callback non autorisé :", url.protocol);
          return DEFAULT_IFRAME_CONTEXT;
        }
        parentOrigin = url.origin;
        validCallbackUrl = callbackUrl;

        // Pour "demo", ignorer la validation du domaine
        if (integratorParam === "demo") {
          console.log("Intégrateur demo: validation du domaine ignorée");
          parentOrigin = "*"; // Accepter toutes les origines pour demo
        } else {
          // Validation du domaine pour les autres intégrateurs
          const hostname = url.hostname;
          const isAllowedDomain = integratorConfig.allowedDomains.some((domain) => {
            // Support des wildcards simples
            if (domain.startsWith("*.")) {
              const baseDomain = domain.slice(2);
              return hostname.endsWith(baseDomain);
            }
            return hostname === domain;
          });

          if (!isAllowedDomain) {
            console.error(
              "Domaine non autorisé pour l'intégrateur :",
              integratorParam,
              hostname,
              "Domaines autorisés :",
              integratorConfig.allowedDomains.join(", "),
            );
            return DEFAULT_IFRAME_CONTEXT;
          }
        }

        // Vérification HTTPS en production (sauf pour demo)
        if (
          process.env.NODE_ENV === "production" &&
          url.protocol !== "https:" &&
          integratorParam !== "demo"
        ) {
          console.error("L'URL de callback doit utiliser HTTPS en production");
          return DEFAULT_IFRAME_CONTEXT;
        }
      } catch (error) {
        console.error("URL de callback invalide:", callbackUrl, error);
        return DEFAULT_IFRAME_CONTEXT;
      }
    }

    // Utilisation du label par défaut si non fourni
    const finalCallbackLabel = callbackLabel || integratorConfig.defaultCallbackLabel;

    const result = {
      isIframeMode: true,
      integrator: integratorParam,
      integratorConfig,
      callbackUrl: validCallbackUrl,
      callbackLabel: finalCallbackLabel,
      parentOrigin,
      isReady: true,
    };

    // Log en développement
    if (process.env.NODE_ENV === "development") {
      console.log("IframeContext initialized:", {
        ...result,
        inActualIframe: inIframe,
        urlParams: params.toString(),
      });
    }

    return result;
  }, []);

  return <IframeContext.Provider value={contextValue}>{children}</IframeContext.Provider>;
}
