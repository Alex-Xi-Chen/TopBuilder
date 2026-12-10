// The 3D tour viewer on a phone: the web app's own viewer (src/web/tour-page.js,
// built by `npm run sync-web`) in a WebView. Nothing is fetched; the page is
// given a base address only so that it has an origin of its own.
import React, { useMemo } from "react";
import { WebView } from "react-native-webview";
import { tourPage } from "./web/tour-page";

export function TourView({ spec, onMessage, style }) {
  const start = useMemo(() => `window.__startTour(${JSON.stringify(spec)}); true;`, [spec]);
  return (
    <WebView
      source={{ html: tourPage, baseUrl: "https://topbuilderhome.com/app-tour/" }}
      originWhitelist={["*"]}
      injectedJavaScript={start}
      onMessage={(event) => {
        try {
          onMessage(JSON.parse(event.nativeEvent.data));
        } catch {
          // Not one of the viewer's messages.
        }
      }}
      // A link would leave the viewer; the page has none, so refuse any navigation.
      onShouldStartLoadWithRequest={(request) => request.url.startsWith("https://topbuilderhome.com/app-tour/") || request.url.startsWith("about:") || request.url.startsWith("blob:")}
      onError={() => onMessage({ type: "failed" })}
      onRenderProcessGone={() => onMessage({ type: "failed" })}
      onContentProcessDidTerminate={() => onMessage({ type: "failed" })}
      scrollEnabled={false}
      bounces={false}
      overScrollMode="never"
      setSupportMultipleWindows={false}
      allowsLinkPreview={false}
      textInteractionEnabled={false}
      style={[{ backgroundColor: "transparent" }, style]}
      containerStyle={style}
    />
  );
}
