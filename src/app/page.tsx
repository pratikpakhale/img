import Link from "next/link";
import { IntakePanel } from "@/components/intake-panel";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";

/**
 * Every one of these opens the same workbench with a different starting
 * position — they are entry points, not separate tools.
 */
const SHAPE = [
  {
    intent: "resize",
    name: "Resize",
    glyph: (
      <>
        <rect x="2" y="4" width="18" height="14" rx="1" />
        <path d="M24 11h5m0 0-2.5-2.5M29 11l-2.5 2.5" />
        <rect x="33" y="7" width="10" height="8" rx="1" />
        <path d="M6 22h10m0 0-2 -2m2 2-2 2" />
      </>
    ),
  },
  {
    intent: "crop",
    name: "Crop",
    glyph: (
      <>
        <path d="M8 2v18a1 1 0 0 0 1 1h18" />
        <path d="M2 8h18a1 1 0 0 1 1 1v18" />
        <rect x="26" y="8" width="17" height="13" rx="1" strokeDasharray="2 2" />
      </>
    ),
  },
  {
    intent: "rotate",
    name: "Rotate & flip",
    glyph: (
      <>
        <rect x="3" y="5" width="16" height="18" rx="1" />
        <path d="M32 21a8 8 0 1 0-6-13" />
        <path d="M25 3v5.5h5.5" />
        <path d="M38 8v14" strokeDasharray="2 2" />
      </>
    ),
  },
  {
    intent: "cutout",
    name: "Remove background",
    glyph: (
      <>
        <rect x="2" y="4" width="20" height="20" rx="1" strokeDasharray="2 2" />
        <circle cx="12" cy="11" r="3.2" />
        <path d="M6 22a6 6 0 0 1 12 0" />
        <path d="M27 14h6m0 0-2.5-2.5M33 14l-2.5 2.5" />
        <circle cx="40" cy="11" r="3.2" />
        <path d="M34 22a6 6 0 0 1 12 0" />
      </>
    ),
  },
];

const FINISH = [
  {
    intent: "compress",
    name: "Compress",
    glyph: (
      <>
        <rect x="2" y="3" width="18" height="22" rx="1" />
        <path d="M24 14h6m0 0-2.5-2.5M30 14l-2.5 2.5" />
        <rect x="33" y="9" width="10" height="10" rx="1" />
        <path d="M7 9h8M7 13h8M7 17h5" />
      </>
    ),
  },
  {
    intent: "convert",
    name: "Convert",
    glyph: (
      <>
        <rect x="2" y="5" width="17" height="17" rx="1" />
        <path d="M23 13h7m0 0-2.5-2.5M30 13l-2.5 2.5" />
        <rect x="33" y="5" width="11" height="17" rx="1" />
        <path d="M6 9h6M37 9h4" />
      </>
    ),
  },
  {
    intent: "watermark",
    name: "Watermark",
    glyph: (
      <>
        <rect x="13" y="3" width="20" height="22" rx="1" />
        <circle cx="19" cy="9" r="2" />
        <path d="m13 21 6-6 7 6" />
        <path d="M10 24 36 4" strokeWidth="2" />
      </>
    ),
  },
  {
    intent: "metadata",
    name: "Strip metadata",
    glyph: (
      <>
        <rect x="2" y="4" width="18" height="20" rx="1" />
        <circle cx="8" cy="10" r="1.6" />
        <path d="m2 20 6-5 6 5" />
        <path d="M26 8h16M26 14h16M26 20h10" />
        <path d="M24 4 44 24" strokeWidth="1.6" />
      </>
    ),
  },
  {
    intent: "batch",
    name: "Batch to ZIP",
    glyph: (
      <>
        <rect x="2" y="3" width="14" height="12" rx="1" />
        <rect x="6" y="9" width="14" height="12" rx="1" />
        <rect x="10" y="15" width="14" height="12" rx="1" />
        <path d="M28 14h6m0 0-2.5-2.5M34 14l-2.5 2.5" />
        <rect x="36" y="6" width="8" height="16" rx="1" />
        <path d="M40 8v3m0 3v3" />
      </>
    ),
  },
];

function Glyph({ children }: { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 46 28"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className="h-7 w-[46px] text-ink-faint transition-colors group-hover:text-ink"
    >
      {children}
    </svg>
  );
}

function Doors({
  title,
  operations,
}: {
  title: string;
  operations: Array<{ intent: string; name: string; glyph: React.ReactNode }>;
}) {
  return (
    <div>
      <h2 className="etch text-ink-soft">{title}</h2>
      <ul className="mt-5 grid gap-px overflow-hidden rounded-panel border border-line bg-line sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {operations.map((operation) => (
          <li key={operation.intent}>
            <Link
              href={`/workbench?intent=${operation.intent}`}
              className="group flex h-full flex-col justify-between gap-8 bg-panel p-5 transition-colors hover:bg-panel-hover"
            >
              <Glyph>{operation.glyph}</Glyph>
              <h3 className="text-[15px] font-semibold text-ink">{operation.name}</h3>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Drawn from the same arrays the doors are, so the two cannot describe
// different products.
const STRUCTURED_DATA = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: SITE_NAME,
  url: SITE_URL,
  description: SITE_DESCRIPTION,
  applicationCategory: "MultimediaApplication",
  operatingSystem: "Any",
  browserRequirements: "Requires a browser with WebAssembly",
  isAccessibleForFree: true,
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  featureList: [...SHAPE, ...FINISH].map((operation) => operation.name),
};

export default function Home() {
  return (
    <main className="flex-1">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA) }}
      />

      <section className="mx-auto grid max-w-[1440px] items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:gap-16 lg:py-24">
        <div className="lg:col-span-5">
          <h1 className="headline text-[clamp(2.75rem,7vw,4.75rem)] text-ink">
            No server
            <br />
            ever sees
            <br />
            your photos
          </h1>

          <p className="mt-7 max-w-md text-[17px] leading-relaxed text-ink-muted">
            Nothing is uploaded, because there is nowhere to upload it to. Even
            the background removal runs on this device.
          </p>
        </div>

        <div className="lg:col-span-7">
          <IntakePanel />
          <p className="etch mt-4 text-center text-ink-faint">
            JPG, PNG, WebP, AVIF, GIF · nothing is sent
          </p>
        </div>
      </section>

      <section className="border-y border-line bg-sunken/50">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-10 px-4 py-14 sm:px-6">
          <Doors title="Shape the picture" operations={SHAPE} />
          <Doors title="Decide how it comes out" operations={FINISH} />
        </div>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-3 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p className="etch text-ink-faint">{SITE_NAME}</p>
          <p className="etch text-ink-faint">No cookies · no analytics</p>
        </div>
      </footer>
    </main>
  );
}
