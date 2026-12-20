import Image from "next/image";
import type { ReactNode } from "react";
import { img } from "@/lib/visuals";
import { StarMark } from "@/components/ui";

export function AuthShell({ title, subtitle, children, image = "gala-hall", quote, wide }: { title: ReactNode; subtitle?: ReactNode; children: ReactNode; image?: string; quote?: ReactNode; wide?: boolean }) {
  return (
    <div className={`mx-auto grid min-h-[calc(100dvh-4.5rem)] ${wide ? "max-w-6xl" : "max-w-6xl lg:grid-cols-[1fr_1.05fr]"}`}>
      {!wide && (
        <div className="grain relative isolate hidden overflow-hidden lg:block">
          <Image src={img(image)} alt="" fill sizes="50vw" className="-z-20 object-cover" priority />
          <div className="absolute inset-0 -z-10 bg-gradient-to-t from-ink-950 via-ink-950/60 to-ink-950/20" />
          <StarMark animated className="absolute top-10 start-10 size-14 text-gold-300" />
          {quote && <div className="absolute inset-x-10 bottom-12 font-display text-2xl leading-snug text-ivory">{quote}</div>}
        </div>
      )}
      <div className="flex items-start justify-center px-5 py-12 sm:px-10 lg:items-center">
        <div className={`animate-rise w-full ${wide ? "max-w-4xl" : "max-w-md"}`}>
          <h1 className="font-display text-3xl text-ink-900 sm:text-4xl">{title}</h1>
          {subtitle && <p className="mt-2 text-muted">{subtitle}</p>}
          <div className="mt-8">{children}</div>
        </div>
      </div>
    </div>
  );
}
