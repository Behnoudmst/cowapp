"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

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
  const observer = useRef<ResizeObserver>(null);
  useEffect(() => () => observer.current?.disconnect(), []);

  if (!html) return <p className="px-4 pb-8 break-words whitespace-pre-wrap">{text}</p>;

  const hasRemoteImages = /(src|background)\s*=\s*["']?\s*(https?:)?\/\/|url\(\s*["']?\s*(https?:)?\/\//i.test(html);

  function fitToContent(frame: HTMLIFrameElement) {
    observer.current?.disconnect();
    const body = frame.contentDocument?.body;
    if (!body) return;
    // A few extra pixels leave room for a horizontal scrollbar.
    const measure = () => setHeight(body.scrollHeight + 20);
    observer.current = new ResizeObserver(measure);
    observer.current.observe(body);
    measure();
  }

  return (
    <>
      {hasRemoteImages && !showImages && (
        <div className="px-4 pb-4">
          <Button variant="secondary" className="h-11 px-4" onClick={() => setShowImages(true)}>
            Show images
          </Button>
        </div>
      )}
      {/* No allow-scripts: email code never runs. allow-same-origin only lets us measure the height. */}
      <iframe
        title="Message"
        sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        srcDoc={buildDocument(html, showImages)}
        onLoad={(event) => fitToContent(event.currentTarget)}
        style={{ height }}
        className="w-full bg-white"
      />
    </>
  );
}
