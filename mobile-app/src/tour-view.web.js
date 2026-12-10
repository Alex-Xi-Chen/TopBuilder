// The web build of the app (used for screenshots) shows the same page in an iframe.
import React, { useEffect, useRef } from "react";
import { tourPage } from "./web/tour-page";

export function TourView({ spec, onMessage, style }) {
  const frame = useRef(null);
  useEffect(() => {
    const listen = (event) => {
      if (event.source !== frame.current?.contentWindow) return;
      try {
        onMessage(JSON.parse(event.data));
      } catch {
        // Not one of the viewer's messages.
      }
    };
    window.addEventListener("message", listen);
    return () => window.removeEventListener("message", listen);
  }, [onMessage]);
  return (
    <iframe
      ref={frame}
      title="3D tour"
      srcDoc={tourPage}
      onLoad={() => frame.current?.contentWindow?.__startTour(spec)}
      style={{ border: 0, width: "100%", height: "100%", display: "block", ...style }}
    />
  );
}
