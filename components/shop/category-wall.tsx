"use client";

import { useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import type { PublicProduct } from "@/lib/types";
import { orderWallPieces, type WallFilter, type WallSort } from "@/lib/wall-order";
import { PieceCard } from "./piece-card";

function sizeBand(dimensions: string): string {
  const inchText = dimensions.split(/\(|cm\b/i)[0] ?? dimensions;
  const numbers = Array.from(inchText.matchAll(/\d+(?:\.\d+)?/g)).map((match) => Number(match[0]));
  const largest = Math.max(...numbers, 0);
  if (!largest) return "";
  if (largest < 18) return "small";
  if (largest <= 36) return "medium";
  return "large";
}

function matchesPriceBand(priceMinor: number | null, band: string) {
  if (band === "all") return true;
  if (band === "inquiry") return priceMinor == null;
  if (priceMinor == null) return false;
  if (band === "under500") return priceMinor < 50000;
  if (band === "500to1500") return priceMinor >= 50000 && priceMinor <= 150000;
  if (band === "over1500") return priceMinor > 150000;
  return true;
}

export function CategoryWall({ pieces }: { pieces: PublicProduct[] }) {
  const [filter, setFilter] = useState<WallFilter>("all");
  const [sort, setSort] = useState<WallSort>("catalogue");
  const [query, setQuery] = useState("");
  const [medium, setMedium] = useState("all");
  const [size, setSize] = useState("all");
  const [priceBand, setPriceBand] = useState("all");

  const availableCount = useMemo(() => pieces.filter((p) => p.status !== "sold").length, [pieces]);
  const soldCount = pieces.length - availableCount;

  const mediumOptions = useMemo(
    () => Array.from(new Set(pieces.map((piece) => piece.attributes.medium?.trim()).filter((value): value is string => Boolean(value)))).sort(),
    [pieces],
  );
  const sizeOptions = useMemo(
    () => Array.from(new Set(pieces.map((piece) => sizeBand(piece.attributes.size ?? piece.attributes.dimensions ?? "")).filter((value): value is string => Boolean(value)))).sort(),
    [pieces],
  );

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return orderWallPieces(pieces, filter, sort).filter((piece) => {
      if (medium !== "all" && piece.attributes.medium?.trim() !== medium) return false;
      const band = sizeBand(piece.attributes.size ?? piece.attributes.dimensions ?? "");
      if (size !== "all" && band !== size) return false;
      if (!matchesPriceBand(piece.priceMinor, priceBand)) return false;
      if (!term) return true;
      const haystack = [piece.title, piece.description, piece.categoryName, piece.attributes.medium, piece.attributes.dimensions, piece.attributes.size]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(term);
    });
  }, [pieces, filter, sort, query, medium, size, priceBand]);

  return (
    <>
      <section
        aria-label="Filter and sort pieces"
        className="flex flex-wrap items-center justify-between gap-4 border-b border-line py-4"
      >
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Availability filter">
          <button
            type="button"
            onClick={() => setFilter("all")}
            aria-pressed={filter === "all"}
            className={cn(
              "ledger inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[2px] px-3.5 text-xs uppercase tracking-wider transition-colors",
              filter === "all" ? "bg-tar text-wall" : "text-tar hover:bg-wall-deep/70",
            )}
          >
            <span className="size-1.5 rounded-full bg-sap" aria-hidden="true" />
            <span>All works ({pieces.length})</span>
          </button>

          {availableCount > 0 ? (
            <button
              type="button"
              onClick={() => setFilter("available")}
              aria-pressed={filter === "available"}
              className={cn(
                "ledger inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[2px] px-3.5 text-xs uppercase tracking-wider transition-colors",
                filter === "available" ? "bg-tar text-wall" : "text-tar hover:bg-wall-deep/70",
              )}
            >
              <span className="size-1.5 rounded-full bg-ok" aria-hidden="true" />
              <span>Available direct ({availableCount})</span>
            </button>
          ) : null}

          {soldCount > 0 ? (
            <button
              type="button"
              onClick={() => setFilter("sold")}
              aria-pressed={filter === "sold"}
              className={cn(
                "ledger inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[2px] px-3.5 text-xs uppercase tracking-wider transition-colors",
                filter === "sold" ? "bg-tar text-wall" : "text-tar hover:bg-wall-deep/70",
              )}
            >
              <span className="size-1.5 rounded-full bg-sold" aria-hidden="true" />
              <span>Held in archive ({soldCount})</span>
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="ledger inline-flex min-h-11 items-center gap-2 text-xs uppercase tracking-wider text-tar-soft">
            <span>Search:</span>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Name, medium, words"
              className="min-h-11 w-44 rounded-[2px] border border-line bg-wall px-2.5 text-xs normal-case text-tar outline-none focus:border-sap"
            />
          </label>
          {mediumOptions.length ? (
            <label className="ledger inline-flex min-h-11 items-center gap-2 text-xs uppercase tracking-wider text-tar-soft">
              <span>Medium:</span>
              <select value={medium} onChange={(event) => setMedium(event.target.value)} className="min-h-11 max-w-48 cursor-pointer truncate rounded-[2px] border border-line bg-wall px-2.5 text-xs uppercase text-tar outline-none focus:border-sap">
                <option value="all">All</option>
                {mediumOptions.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            </label>
          ) : null}
          {sizeOptions.length ? (
            <label className="ledger inline-flex min-h-11 items-center gap-2 text-xs uppercase tracking-wider text-tar-soft">
              <span>Size:</span>
              <select value={size} onChange={(event) => setSize(event.target.value)} className="min-h-11 max-w-48 cursor-pointer truncate rounded-[2px] border border-line bg-wall px-2.5 text-xs uppercase text-tar outline-none focus:border-sap">
                <option value="all">All</option>
                {sizeOptions.includes("small") ? <option value="small">Small</option> : null}
                {sizeOptions.includes("medium") ? <option value="medium">Medium</option> : null}
                {sizeOptions.includes("large") ? <option value="large">Large</option> : null}
              </select>
            </label>
          ) : null}
          <label className="ledger inline-flex min-h-11 items-center gap-2 text-xs uppercase tracking-wider text-tar-soft">
            <span>Price:</span>
            <select value={priceBand} onChange={(event) => setPriceBand(event.target.value)} className="min-h-11 max-w-48 cursor-pointer truncate rounded-[2px] border border-line bg-wall px-2.5 text-xs uppercase text-tar outline-none focus:border-sap">
              <option value="all">All</option>
              <option value="under500">Under $500</option>
              <option value="500to1500">$500–$1,500</option>
              <option value="over1500">Over $1,500</option>
              <option value="inquiry">Price on inquiry</option>
            </select>
          </label>
        </div>

        <label className="ledger inline-flex min-h-11 items-center gap-2 text-xs uppercase tracking-wider text-tar-soft">
          <span>Sort:</span>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as WallSort)}
            className="min-h-11 max-w-48 cursor-pointer truncate rounded-[2px] border border-line bg-wall px-2.5 text-xs uppercase text-tar outline-none focus:border-sap"
          >
            <option value="catalogue">Catalogue order</option>
            <option value="title">Title A–Z</option>
            <option value="price-asc">Price: low to high</option>
          </select>
        </label>
      </section>

      <div className="py-8 md:py-10">
        {visible.length ? (
          <div className="wall">
            {visible.map((product, index) => (
              <PieceCard
                key={product.id}
                product={product}
                index={index}
                priority={index < 3}
                sizes="(min-width: 1024px) 30vw, (min-width: 640px) 46vw, 94vw"
              />
            ))}
          </div>
        ) : (
          <p className="type py-10 text-tar-soft">No pieces match this filter right now.</p>
        )}
      </div>
    </>
  );
}
