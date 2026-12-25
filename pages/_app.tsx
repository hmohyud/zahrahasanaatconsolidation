import type { AppProps } from 'next/app';
import '../styles/ornaments.css';
import '../styles/globals.css';
import '../styles/page.css';
import '../styles/areas/shell.css';
import '../styles/areas/home.css';
import '../styles/areas/programme.css';
import '../styles/areas/qjsp.css';
import '../styles/areas/together.css';
import '../styles/areas/connect.css';
import '../styles/areas/heritage.css';
import '../styles/areas/story.css';

export default function App({ Component, pageProps }: AppProps) {
  return <Component {...pageProps} />;
}
