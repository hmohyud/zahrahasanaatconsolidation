/**
 * The website itself, drawn by its own components in a window at a separate address, with everything on it editable
 * where it stands (cms/frame/SiteFrame.tsx). The window stays while someone goes from page to page: another page is
 * sent into it. It suggests changes; the open page's editor checks each one, applies it and sends the page back.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Stage } from './context';
import { previewOrigin } from './util';

/** Clicks and key presses inside that window never reach this one. It says "active" now and then, and everything someone
 *  does there counts as well ("ready" and "drawn" do not: they are said with nobody there) */
const DOINGS = ['active', 'patch', 'list', 'pick', 'open', 'undo', 'redo', 'save'];

export function useStage(): Stage {
  const origin = useMemo(() => previewOrigin(), []);
  const shown = useRef<HTMLIFrameElement | null>(null);
  const ears = useRef(new Set<(message: any) => void>());
  const [started, setStarted] = useState(0);
  const [isCovered, cover] = useState(false);
  const frame = useCallback((el: HTMLIFrameElement | null) => {
    shown.current = el;
    if (!el) setStarted(0);
  }, []);
  const send = useCallback(
    (message: any) => {
      if (origin) shown.current?.contentWindow?.postMessage({ source: 'zh-cms', ...message }, origin);
    },
    [origin],
  );
  const enter = useCallback(() => shown.current?.focus(), []);
  const listen = useCallback((ear: (message: any) => void) => {
    ears.current.add(ear);
    return () => void ears.current.delete(ear);
  }, []);
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (!origin || e.origin !== origin || !shown.current || e.source !== shown.current.contentWindow) return;
      const m = e.data;
      if (!m || m.source !== 'zh-cms-frame') return;
      if (DOINGS.includes(m.type)) window.dispatchEvent(new Event('cms-activity'));
      if (m.type === 'ready') setStarted((n) => n + 1);
      else ears.current.forEach((ear) => ear(m));
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [origin]);
  return useMemo(() => ({ started, isCovered, frame, send, enter, listen, cover }), [started, isCovered, frame, send, enter, listen]);
}

export default function StageFrame({ stage, phone, isWaiting }: { stage: Stage; phone: boolean; isWaiting: boolean }) {
  const origin = previewOrigin();
  if (!origin) return <p className="cms-pad">The view of the page is not set up for this copy of the editor (see CMS-SETUP.md)</p>;
  return (
    <div className={`cms-stage${phone ? ' cms-stage--phone' : ''}`} hidden={stage.isCovered}>
      <iframe ref={stage.frame} title="The page" src={`${origin}${process.env.NEXT_PUBLIC_BASE_PATH || ''}/cms-frame.html`} sandbox="allow-scripts allow-same-origin" referrerPolicy="no-referrer" />
      {isWaiting && <div className="cms-wait" role="status" aria-label="Opening" />}
    </div>
  );
}
