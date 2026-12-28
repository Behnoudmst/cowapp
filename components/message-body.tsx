"use client";

import { useEffect, useRef, useState } from "react";
import { useDarkTheme } from "@/components/theme-switch";
import { Button } from "@/components/ui/button";
import { darkenEmail } from "@/lib/darken-email";
import { cn } from "@/lib/utils";

/** Emails with their own dark design ask for the device's setting. This answers with the app's theme instead. */
function followTheme(html: string, dark: boolean) {
  return html.replace(/<style[\s\S]*?<\/style>/gi, (style) =>
    style.replace(/prefers-color-scheme\s*:\s*(dark|light)/gi, (_, scheme: string) =>
      (scheme.toLowerCase() === "dark") === dark ? "min-width:0" : "max-width:0",
    ),
  );
}

/** The last style overrides emails with "height: 100%", which would grow with the frame forever. */
function buildDocument(html: string, showImages: boolean) {
  const images = showImages ? "data: https: http:" : "data:";
  return `<!doctype html><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${images}; style-src 'unsafe-inline'">
<meta name="referrer" content="no-referrer"><base target="_blank">
<style>:root{color-scheme:light}body{margin:0;padding:16px;font:16px/1.5 system-ui,sans-serif;overflow-wrap:break-word}img{max-width:100%;height:auto}</style>
${html}
<style>html,body{height:auto!important;min-height:0!important}</style>`;
}

export function MessageBody({ html, text }: { html: string | null; text: string }) {
  const [showImages, setShowImages] = useState(false);
  const [height, setHeight] = useState(300);
  const [ready, setReady] = useState(false);
  const dark = useDarkTheme();
  const frame = useRef<HTMLIFrameElement>(null);
  const darkened = useRef<Document>(null);

  useEffect(() => {
    if (!html) return;
    const element = frame.current;
    let current: Document | undefined;
    let request = 0;
    // A few extra pixels leave room for a horizontal scrollbar.
    const observer = new ResizeObserver(() => current && setHeight(current.body.scrollHeight + 20));

    const prepare = () => {
      cancelAnimationFrame(request);
      const email = element?.contentDocument;
      if (!email || email.URL !== "about:srcdoc" || email.readyState === "loading") {
        request = requestAnimationFrame(prepare);
        return;
      }
      if (email === current) return;
      current = email;
      // React can run this again for the same email, which must not be darkened twice.
      if (dark && darkened.current !== email) darkenEmail(email.body, showImages);
      darkened.current = email;
      observer.disconnect();
      observer.observe(email.body);
      setReady(true);
    };

    // Starts before the load event, which waits for slow pictures. The browser can also reload the frame later.
    prepare();
    element?.addEventListener("load", prepare);
    return () => {
      element?.removeEventListener("load", prepare);
      cancelAnimationFrame(request);
      observer.disconnect();
    };
  }, [html, showImages, dark]);

  if (!html) return <p className="border-t px-4 pt-4 leading-relaxed break-words whitespace-pre-wrap">{text}</p>;

  const hasRemoteImages = /(src|background)\s*=\s*["']?\s*(https?:)?\/\/|url\(\s*["']?\s*(https?:)?\/\//i.test(html);

  function loadImages() {
    setReady(false);
    setShowImages(true);
  }

  return (
    <>
      {hasRemoteImages && !showImages && (
        <div className="px-4 pb-4">
          <Button variant="secondary" className="h-11 px-4" onClick={loadImages}>
            Show images
          </Button>
        </div>
      )}
      {/* No allow-scripts: email code never runs. allow-same-origin only lets us measure and darken it. */}
      <iframe
        // A new frame restores the original colors when the theme changes.
        key={`${dark}-${showImages}`}
        ref={frame}
        title="Message"
        sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        srcDoc={buildDocument(followTheme(html, dark), showImages)}
        style={{ height }}
        className={cn("w-full", !ready && "dark:invisible")}
      />
    </>
  );
}
