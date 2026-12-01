import { Suspense } from "react";
import { DeskRowsSkeleton } from "@/components/desk/skeleton";
import Image from "next/image";
import Link from "next/link";
import { FillSuggestion } from "@/components/desk/fill-suggestion";
import { Flash, one } from "@/components/desk/flash";
import { sprintSave } from "@/lib/desk-actions/quick-edits";
import { requireDesk, loadReview } from "@/lib/desk-data";
import { deskPath } from "@/lib/desk-path";
import { minorToDollars } from "@/lib/money";

export default function ReviewPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<DeskRowsSkeleton />}>
      <Review searchParams={searchParams} />
    </Suspense>
  );
}

async function Review({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireDesk();
  const params = await searchParams;
  const item = await loadReview(one(params.skip));
  return (
    <main className="desk-page">
      <Flash note={one(params.note)} undo={one(params.undo)} back="/review" />
      <div className="desk-lead">
        <h1 className="text-4xl">Finish naming &amp; pricing</h1>
        <p className="desk-note">One piece at a time. Fill only what you know; blank price still means people should ask.</p>
      </div>
      {item ? (
        (() => {
          const categoryName = item.category?.name?.trim() ?? "";
          const mediumSuggestion = categoryName ? categoryName.replace(/s\b$/i, "") : "";
          const firstImage = item.images[0];
          const orientation = firstImage?.width && firstImage?.height ? (firstImage.width > firstImage.height ? "landscape" : firstImage.height > firstImage.width ? "portrait" : "square") : "studio";
          const mediumForAlt = (item.product.attributes?.medium ?? mediumSuggestion).trim();
          const altSuggestion = `A ${orientation} studio photograph of this ${mediumForAlt || "piece"}, showing its overall shape, surface, and colour.`;
          return (
        <article className="desk-review grid gap-5">
          <figure className="photo-frame crop relative grid aspect-[4/3] w-full max-w-3xl place-items-center">
            {item.images[0] ? (
              <Image
                src={item.images[0].url}
                alt={item.images[0].alt || "Draft photograph"}
                fill
                priority
                sizes="(max-width: 768px) 100vw, 48rem"
                className="object-contain"
              />
            ) : (
              <p>No photo yet</p>
            )}
          </figure>
          <p className="nums text-tar-soft">{item.remaining} still in the queue.</p>
          {item.missing.length ? (
            <p className="desk-note">Still missing: {item.missing.join(", ")}.</p>
          ) : (
            <p className="desk-note">Nothing obvious is missing.</p>
          )}
          <form action={sprintSave} className="grid max-w-xl gap-3" key={item.product.id}>
            <input type="hidden" name="id" value={item.product.id} />
            <label className="grid gap-1">
              <span className="field-label">Name</span>
              <input
                className="field text-lg"
                name="title"
                defaultValue={item.product.title}
                placeholder="Write a name, or Untitled"
                autoFocus
              />
            </label>
            <label className="grid gap-1">
              <span className="field-label">Price in dollars — leave blank to keep it a question</span>
              <input
                className="field nums"
                name="price"
                defaultValue={minorToDollars(item.product.priceMinor)}
                inputMode="decimal"
                placeholder="Leave blank if people should ask"
              />
            </label>
            <input type="hidden" name="imageId" value={item.images[0]?.id ?? ""} />
            <label className="grid gap-1">
              <span className="field-label">Size</span>
              <input
                className="field text-lg"
                name="dimensions"
                defaultValue={(item.product.attributes?.size ?? "").trim() || (item.product.attributes?.dimensions ?? "")}
                placeholder="Example: 18 × 24 inches"
              />
            </label>
            <label className="grid gap-1">
              <span className="field-label">Medium or material</span>
              <input
                className="field text-lg"
                name="medium"
                defaultValue={item.product.attributes?.medium ?? ""}
                placeholder="Example: poured pigment on wood"
              />
            </label>
            {mediumSuggestion && !(item.product.attributes?.medium ?? "").trim() ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="desk-note">Suggestion from the chosen group: “{mediumSuggestion}”.</span>
                <FillSuggestion target="medium" value={mediumSuggestion}>Use this medium</FillSuggestion>
              </div>
            ) : null}
            <label className="grid gap-1">
              <span className="field-label">Photo description for blind visitors</span>
              <textarea
                className="field text-lg"
                name="alt"
                defaultValue={item.images[0]?.alt ?? ""}
                placeholder="Say what is visible in the photograph"
              />
            </label>
            {firstImage && !(firstImage.alt ?? "").trim() ? (
              <div className="grid gap-2">
                <p className="desk-note">Starting words you can edit: “{altSuggestion}”</p>
                <FillSuggestion target="alt" value={altSuggestion}>Use these starting words</FillSuggestion>
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-primary" type="submit">
                Save &amp; next →
              </button>
              <Link className="btn btn-secondary" href={`${deskPath}/pieces/${item.product.id}`}>
                Open full editor
              </Link>
              {item.nextId ? (
                <Link className="btn btn-quiet" href={`${deskPath}/review?skip=${item.product.id}`}>
                  Skip
                </Link>
              ) : null}
            </div>
          </form>
        </article>
          );
        })()
      ) : (
        <p className="desk-note">No drafts are waiting — the queue is clear.</p>
      )}
    </main>
  );
}
