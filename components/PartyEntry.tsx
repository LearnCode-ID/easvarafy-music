import Link from "next/link";
export function PartyEntry() {
  return (
    <Link href="/party" className="wrapped-entry">
      <span>
        <strong>
          Listening Party <span className="feature-new">NEW</span>
        </strong>
        <small>Dengar bareng, satu antrean. Undang temanmu.</small>
      </span>
      <span aria-hidden="true">↗</span>
    </Link>
  );
}
