import { PieceCard } from "@/components/shop/piece-card";
import { ConfirmSubmit } from "@/components/desk/confirm-submit";
import { draftPiece, duplicatePiece, hidePiece, publishPiece, sellPiece, trashPiece } from "@/lib/desk-actions/pieces-status";
import { hasRealTitle } from "@/lib/piece-title";
import type { PublicProduct } from "@/lib/types";

export function EditorPreview({ productId, preview }: { productId: string; preview: PublicProduct }) {
  return (
    <aside className="grid content-start gap-4 lg:sticky lg:top-6">
      {!hasRealTitle(preview.title) ? (
        <p className="desk-pill w-fit" data-tone="warn">Needs a name</p>
      ) : null}
      <div className="border border-line p-3">
        <p className="caption mb-2">On phones</p>
        <div className="max-w-[390px]">
          <PieceCard product={preview} />
        </div>
      </div>
      <div className="hidden border border-line p-3 lg:block">
        <p className="caption mb-2">On the works wall</p>
        <div className="max-w-xl">
          <PieceCard product={preview} />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <form action={publishPiece}>
          <input type="hidden" name="id" value={productId} />
          <ConfirmSubmit className="btn btn-secondary" message="This piece will become visible to everyone on the public site." confirmLabel="Put it on the site">
            Put on the site
          </ConfirmSubmit>
        </form>
        <form action={sellPiece}>
          <input type="hidden" name="id" value={productId} />
          <ConfirmSubmit className="btn btn-secondary" message="This piece will be marked sold. Visitors can still see it, but they will know it is no longer available." confirmLabel="Mark sold">
            Mark sold
          </ConfirmSubmit>
        </form>
        <form action={hidePiece}>
          <input type="hidden" name="id" value={productId} />
          <ConfirmSubmit className="btn btn-secondary" message="This piece will come off the public site. You can put it back later." confirmLabel="Hide it">
            Hide
          </ConfirmSubmit>
        </form>
        <form action={draftPiece}>
          <input type="hidden" name="id" value={productId} />
          <button className="btn btn-quiet" type="submit">
            Draft
          </button>
        </form>
        <form action={duplicatePiece}>
          <input type="hidden" name="id" value={productId} />
          <ConfirmSubmit className="btn btn-quiet" message="A private copy of this piece will be made as a draft. The original piece will not change." confirmLabel="Make a copy">
            Duplicate
          </ConfirmSubmit>
        </form>
        <form action={trashPiece}>
          <input type="hidden" name="id" value={productId} />
          <ConfirmSubmit className="btn btn-quiet" message="This piece will move to trash and come off the public site. It can be restored until trash is emptied." confirmLabel="Move to trash" danger>
            Move to trash
          </ConfirmSubmit>
        </form>
      </div>
    </aside>
  );
}
