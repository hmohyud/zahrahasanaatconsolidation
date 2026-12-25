import { useEffect } from 'react';
import type { AppProps } from 'next/app';
import '../styles/index.css';

/** On the website the pages stay as they were drawn, without React. In `npm run dev` it takes each of them over, and
 *  public/site.js waits for this before it changes anything */
export default function App({ Component, pageProps }: AppProps) {
  useEffect(() => void document.dispatchEvent(new Event('drawn')), []);
  return <Component {...pageProps} />;
}
