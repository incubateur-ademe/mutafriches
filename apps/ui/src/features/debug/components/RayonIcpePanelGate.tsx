import React from "react";
import { isDebugPanelEnabled } from "../utils/debug.helpers";
import { RayonIcpePanel } from "./RayonIcpePanel";
import type { RayonIcpePanelProps } from "./RayonIcpePanel";

// Rien en production : le réglage n'existe qu'en dev et en staging, comme le panneau de diagnostic
export const RayonIcpePanelGate: React.FC<RayonIcpePanelProps> = (props) => {
  if (!isDebugPanelEnabled()) {
    return null;
  }
  return <RayonIcpePanel {...props} />;
};
