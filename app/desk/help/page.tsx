import { Suspense } from "react";
import { DeskRowsSkeleton } from "@/components/desk/skeleton";
import Link from "next/link";
import { requireDesk } from "@/lib/desk-data";
import { deskPath } from "@/lib/desk-path";

export default function HelpPage() {
  return (
    <Suspense fallback={<DeskRowsSkeleton />}>
      <Help />
    </Suspense>
  );
}

const guides = [
  {
    title: "Add a piece",
    steps: [
      "Open Add a piece from Today.",
      "Choose or take a clear photograph. The piece starts as a private draft.",
      "Write the name, price or price-on-inquiry choice, size, and a few words about the piece.",
      "Check the preview, then choose Put on the site only when it is ready.",
    ],
  },
  {
    title: "Finish missing details",
    steps: [
      "Open My pieces and look for the Needs note on each row.",
      "Use Save after changing a row. Cancel puts the old words back.",
      "For a calm one-piece-at-a-time flow, open Review and finish each piece in order.",
      "Nothing needs invented facts. Leave a price blank when people should ask.",
    ],
  },
  {
    title: "Organize groups and collections",
    steps: [
      "Open Groups from More.",
      "Use a group for a kind of work, such as Paintings or Woodwork.",
      "Use a collection for a small hand-picked set.",
      "Removing a group or collection never deletes the pieces inside it.",
    ],
  },
  {
    title: "Answer messages",
    steps: [
      "Open Messages from Today.",
      "Reply by WhatsApp or email first, then choose Mark answered.",
      "Choose Archive when the conversation is finished.",
      "Choose Mark spam for junk. Choose Mark needs reply if you need it back in the waiting list.",
    ],
  },
  {
    title: "Save a copy or bring in a spreadsheet",
    steps: [
      "Open Files from More.",
      "Choose Save a copy and keep the downloaded file somewhere safe.",
      "Use Download the list before editing names or prices in a spreadsheet.",
      "Bring the spreadsheet back with the import box and read the preview before accepting it.",
    ],
  },
  {
    title: "Print posters and stickers",
    steps: [
      "Open Poster or Review from More.",
      "Check that each piece has its real name before printing.",
      "Print one test page first. Use the browser print button or Control+P.",
    ],
  },
  {
    title: "Passwords and signing in",
    steps: [
      "Open Account from More to change your password or see signed-in devices.",
      "Use Sign out of all other devices if a phone or computer is lost.",
      "If password recovery by email is not set up, ask the person who set up the site before changing anything else.",
    ],
  },
  {
    title: "If something looks wrong",
    steps: [
      "Do not keep clicking. Take a photograph of the screen if you can.",
      "Open History from More and look for the last change.",
      "Use Undo when it is offered after a save.",
      "If the site itself looks broken, contact the person who set it up and say what you clicked last.",
    ],
  },
];

async function Help() {
  await requireDesk();
  return (
    <main className="desk-page max-w-3xl">
      <div className="desk-lead">
        <h1 className="text-4xl">Help</h1>
        <p className="desk-note">Plain steps for the jobs you do most. Nothing here changes the site.</p>
      </div>
      <Link className="btn btn-primary w-fit" href={`${deskPath}/help/print`}>
        Open the one-page printable sheet
      </Link>
      <div className="grid gap-4">
        {guides.map((guide, index) => (
          <section key={guide.title} className="rounded border border-line bg-surface-low p-4">
            <h2 className="text-2xl">
              {index + 1}. {guide.title}
            </h2>
            <ol className="mt-3 grid list-decimal gap-2 pl-6 leading-relaxed">
              {guide.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </main>
  );
}
