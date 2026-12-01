"use client";

import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/cn";
import { ConfirmSubmit } from "@/components/desk/confirm-submit";
import { deskPath } from "@/lib/desk-path";
import { draftPiece, duplicatePiece, hidePiece, publishPiece, restorePiece, sellPiece, trashPiece } from "@/lib/desk-actions/pieces-status";
import { moveFeatured, toggleFeatured } from "@/lib/desk-actions/quick-edits";
import type { CellIntent, DeskPieceRow, Group } from "./pieces-table-types";

const STATUS_OPTIONS = [
  ["draft", "Draft"],
  ["scheduled", "Scheduled"],
  ["published", "On the site"],
  ["sold", "Sold"],
  ["hidden", "Hidden"],
] as const;

type Props = {
  row: DeskPieceRow;
  groups: Group[];
  trash: boolean;
  selected: boolean;
  valueOf: (row: DeskPieceRow, intent: CellIntent) => string;
  baseOf: (row: DeskPieceRow, intent: CellIntent) => string;
  dirtyIntents: CellIntent[];
  edit: (row: DeskPieceRow, intent: CellIntent, next: string) => void;
  saveRow: () => void;
  cancelRow: () => void;
  toggle: (id: string) => void;
};

export function PiecesTableRow({ row, groups, trash, selected, valueOf, baseOf, dirtyIntents, edit, saveRow, cancelRow, toggle }: Props) {
  const dirty = dirtyIntents.length > 0;
  const statusNeedsConfirm = dirtyIntents.includes("status") && ["published", "hidden", "sold"].includes(valueOf(row, "status")) && valueOf(row, "status") !== baseOf(row, "status");
  return (
    <div className="desk-trow" role="row">
      <div className="desk-cell-check flex min-h-11 items-center" role="cell">
        <label className="flex size-11 cursor-pointer items-center justify-center">
          <input
            type="checkbox"
            checked={selected}
            onChange={() => toggle(row.id)}
            aria-label={`Select ${row.displayTitle}`}
          />
        </label>
      </div>
      <Link className="desk-thumb desk-cell-thumb" href={`${deskPath}/pieces/${row.id}`} tabIndex={-1} aria-hidden="true" role="cell">
        {row.imageUrl ? <Image src={row.imageUrl} alt="" width={128} height={128} sizes="80px" /> : <span>No photo</span>}
      </Link>
      <div className="desk-cell-main min-w-0" role="cell">
        <span className="desk-field-caption">Title</span>
        <div className="flex flex-wrap items-center gap-2">
          <input
            className="desk-title-input field min-h-12 min-w-0 text-base font-semibold"
            value={valueOf(row, "title")}
            placeholder="Name this piece"
            aria-label={`Name of ${row.displayTitle}`}
            onChange={(e) => edit(row, "title", e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                saveRow();
              }
              if (e.key === "Escape") cancelRow();
            }}
          />
          <Link
            className="inline-flex min-h-11 items-center text-sm text-tar-soft underline hover:text-tar"
            href={`${deskPath}/pieces/${row.id}`}
            aria-label={`Full edit for ${row.displayTitle}`}
          >
            Full edit
          </Link>
          {dirty ? (
            <span className="flex flex-wrap items-center gap-2" role="status" aria-label="Unsaved changes">
              <span className="text-xs font-semibold text-sold">Not saved yet</span>
              {statusNeedsConfirm ? (
                <ConfirmSubmit
                  className="btn btn-primary min-h-11 px-3 text-xs"
                  message={`This will change the piece to “${valueOf(row, "status")}”. The change affects what visitors can see.`}
                  confirmLabel="Save this change"
                  onConfirm={saveRow}
                >
                  Save
                </ConfirmSubmit>
              ) : (
                <button className="btn btn-primary min-h-11 px-3 text-xs" type="button" onClick={saveRow}>
                  Save
                </button>
              )}
              <button className="btn btn-quiet min-h-11 px-3 text-xs" type="button" onClick={cancelRow}>
                Cancel
              </button>
            </span>
          ) : null}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2">
          <p className="desk-kv min-w-36">
            <span>Dimensions</span>
            <strong className={row.dimensions ? "font-medium text-tar" : "font-medium text-sold"}>{row.dimensions || "Not written yet"}</strong>
          </p>
          {!row.title.trim() ? <span className="text-tar-soft">Shown as “{row.displayTitle}” until you name it</span> : null}
          {row.featured ? <span className="desk-pill">Featured</span> : null}
          {!row.ready ? (
            <span className="desk-pill text-xs" data-tone="warn">
              Needs {row.missing.join(", ").toLowerCase()}
            </span>
          ) : null}
          {row.status === "published" ? (
            <a
              href={`/p/${row.slug}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center text-xs text-tar-soft underline hover:text-tar"
            >
              view live ↗
            </a>
          ) : null}
        </div>
      </div>
      <div className="desk-cell-price min-w-0" role="cell">
        <span className="desk-field-caption">Price in US dollars</span>
        <label className="sr-only" htmlFor={`price-${row.id}`}>
          {`Price for ${row.displayTitle}`}
        </label>
        <input
          id={`price-${row.id}`}
          className="field min-h-12 w-full nums"
          inputMode="decimal"
          placeholder="Price on inquiry"
          value={valueOf(row, "price")}
          onChange={(e) => edit(row, "price", e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              saveRow();
            }
            if (e.key === "Escape") cancelRow();
          }}
        />
      </div>
      <div className="desk-cell-status min-w-0" role="cell">
        <span className="desk-field-caption">Status</span>
        <label className="sr-only" htmlFor={`status-${row.id}`}>
          {`Status of ${row.displayTitle}`}
        </label>
        <select
          id={`status-${row.id}`}
          className="field min-h-12 w-full"
          value={valueOf(row, "status")}
          onChange={(e) => edit(row, "status", e.target.value)}
        >
          {STATUS_OPTIONS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <div className="desk-trow-tail" role="cell">
        <label className="sr-only" htmlFor={`group-${row.id}`}>
          {`Group of ${row.displayTitle}`}
        </label>
        <select
          id={`group-${row.id}`}
          className="field min-h-12"
          value={valueOf(row, "category")}
          onChange={(e) => edit(row, "category", e.target.value)}
        >
          <option value="">No group</option>
          {groups.map((group) => (
            <option key={group.id} value={group.id}>
              {group.name}
            </option>
          ))}
        </select>
        {trash ? (
          <form action={restorePiece}>
            <input type="hidden" name="id" value={row.id} />
            <button className="btn btn-secondary min-h-11 px-3 text-xs" type="submit">
              Restore
            </button>
          </form>
        ) : (
          <span className="flex flex-wrap items-center gap-1">
            <details className="desk-more">
              <summary className="btn btn-secondary min-h-11 px-3 text-xs">More</summary>
              <span className="desk-more-menu">
                {row.status === "draft" ? (
                  <Link className="btn btn-quiet min-h-11 px-3 text-xs" href={`${deskPath}/add?piece=${row.id}`}>
                    Continue draft
                  </Link>
                ) : null}
                <form action={sellPiece}>
                  <input type="hidden" name="id" value={row.id} />
                  <input type="hidden" name="back" value="/pieces" />
                  <ConfirmSubmit className="btn btn-quiet min-h-11 px-3 text-xs" message="This piece will be marked sold. Visitors can still see it, but they will know it is no longer available." confirmLabel="Mark sold">
                    Mark as sold
                  </ConfirmSubmit>
                </form>
                <form action={hidePiece}>
                  <input type="hidden" name="id" value={row.id} />
                  <input type="hidden" name="back" value="/pieces" />
                  <ConfirmSubmit className="btn btn-quiet min-h-11 px-3 text-xs" message="This piece will come off the public site. You can put it back later." confirmLabel="Hide it">
                    Hide
                  </ConfirmSubmit>
                </form>
                <form action={publishPiece}>
                  <input type="hidden" name="id" value={row.id} />
                  <input type="hidden" name="back" value="/pieces" />
                  <ConfirmSubmit className="btn btn-quiet min-h-11 px-3 text-xs" message="This piece will become visible to everyone on the public site." confirmLabel="Put it on the site">
                    Put on the site
                  </ConfirmSubmit>
                </form>
                <form action={draftPiece}>
                  <input type="hidden" name="id" value={row.id} />
                  <input type="hidden" name="back" value="/pieces" />
                  <button className="btn btn-quiet min-h-11 px-3 text-xs" type="submit">
                    Move back to draft
                  </button>
                </form>
                <form action={toggleFeatured}>
                  <input type="hidden" name="id" value={row.id} />
                  <button
                    className={cn("btn btn-quiet min-h-11 px-3 text-xs", row.featured && "text-ok")}
                    type="submit"
                    aria-pressed={row.featured}
                  >
                    {row.featured ? "Unfeature" : "Feature"}
                  </button>
                </form>
                {row.featured ? (
                  <>
                    <form action={moveFeatured}>
                      <input type="hidden" name="id" value={row.id} />
                      <input type="hidden" name="direction" value="up" />
                      <button className="btn btn-quiet min-h-11 px-3 text-xs" type="submit" aria-label="Move featured up">
                        Move featured up
                      </button>
                    </form>
                    <form action={moveFeatured}>
                      <input type="hidden" name="id" value={row.id} />
                      <input type="hidden" name="direction" value="down" />
                      <button className="btn btn-quiet min-h-11 px-3 text-xs" type="submit" aria-label="Move featured down">
                        Move featured down
                      </button>
                    </form>
                  </>
                ) : null}
                <form action={duplicatePiece}>
                  <input type="hidden" name="id" value={row.id} />
                  <ConfirmSubmit className="btn btn-quiet min-h-11 px-3 text-xs" message="A private copy of this piece will be made as a draft. The original piece will not change." confirmLabel="Make a copy">
                    Duplicate
                  </ConfirmSubmit>
                </form>
                <form action={trashPiece}>
                  <input type="hidden" name="id" value={row.id} />
                  <ConfirmSubmit className="btn btn-quiet min-h-11 px-3 text-xs" message="This piece will move to trash and come off the public site. It can be restored until trash is emptied." confirmLabel="Move to trash" danger>
                    Move to trash
                  </ConfirmSubmit>
                </form>
              </span>
            </details>
          </span>
        )}
      </div>
    </div>
  );
}
