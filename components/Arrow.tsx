/** A small arrow in the colour of its text. Drawn, not typed: the web font keeps its arrows in a separate 140 KB file. */
export default function Arrow({ back }: { back?: boolean }) {
  return (
    <svg className="arrow" viewBox="0 0 14 10" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d={back ? 'M14 5H1.2M5 1 1 5l4 4' : 'M0 5h12.8M9 1l4 4-4 4'} />
    </svg>
  );
}
