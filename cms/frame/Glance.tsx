/**
 * The first time that somebody comes here with this browser, a thin gold line passes over a title, a photo and a button,
 * and so says without words what can be pressed. Never again after that, and not at all for whoever wants nothing to move.
 */
import React, { useEffect, useRef } from 'react';
import { isCalm } from '../admin/text/beside';

const KEY = 'zh-cms-glance';
/** Only what is in the window, and no photo that fills it from side to side */
const THINGS = ['main h1', 'main img', 'main .btn'];
const ONE = 1300; // milliseconds for each

function boxOf(css: string): DOMRect | undefined {
  const boxes = Array.from(document.querySelectorAll(css), (el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const { left, top, width, height } = el.matches('h1') ? range.getBoundingClientRect() : el.getBoundingClientRect();
    return new DOMRect(left - 6, top - 6, width + 12, height + 12);
  });
  return boxes.find((box) => box.top > 60 && box.bottom < window.innerHeight && box.width > 60 && box.width < window.innerWidth * 0.9);
}

export default function Glance() {
  const line = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    try {
      if (isCalm() || window.localStorage.getItem(KEY)) return;
      window.localStorage.setItem(KEY, '1');
    } catch {
      return; // (nothing can be remembered here)
    }
    let passing: Animation | undefined;
    const start = window.setTimeout(() => {
      const boxes = THINGS.flatMap((css) => boxOf(css) || []);
      const at = ({ left, top, width, height }: DOMRect) => ({ left: `${left + window.scrollX}px`, top: `${top + window.scrollY}px`, width: `${width}px`, height: `${height}px` });
      const steps = boxes.flatMap((box, i) => [0.2, 0.7].map((part) => ({ ...at(box), opacity: 1, offset: (i + part) / boxes.length })));
      if (!steps.length) return;
      line.current!.hidden = false;
      passing = line.current!.animate([{ ...steps[0], opacity: 0, offset: 0 }, ...steps, { ...steps[steps.length - 1], opacity: 0, offset: 1 }], { duration: ONE * boxes.length, easing: 'ease-in-out' });
      passing.onfinish = stop;
    }, 1200);
    // whoever begins needs no more of it
    const signs = ['pointerdown', 'keydown'];
    const stop = () => {
      window.clearTimeout(start);
      signs.forEach((sign) => window.removeEventListener(sign, stop, true));
      passing?.cancel();
      if (line.current) line.current.hidden = true;
    };
    signs.forEach((sign) => window.addEventListener(sign, stop, true));
    return stop;
  }, []);
  return <span ref={line} className="cms-line" data-cms-ui="" hidden />;
}
