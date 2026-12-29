import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { ensureFeeCatalog } from "@/lib/entry-fee-day";
import { saveFeeSettingsAction } from "@/actions/entry-fee";
import { FeeActionForm } from "@/components/FeeActionForm";

export default async function AdminFeeSettingsPage() {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") redirect("/login");
  const catalog = await ensureFeeCatalog();

  return (
    <div className="card-stack">
      <Link href="/admin/fees" className="text-sm text-emerald-800 underline">
        Entry fee for the day
      </Link>
      <h1 className="font-display text-3xl text-emerald-950">Fee settings</h1>
      <p className="text-sm text-emerald-950/70">
        Green fees, the competition fee, prepaid discount, and prize split.
        Closed days keep the figures snapshotted when they were locked.
      </p>
      <FeeActionForm action={saveFeeSettingsAction} className="card-stack">
        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            Competition fee (R)
            <input
              name="competitionFeeRand"
              defaultValue={catalog.competitionFeeRand}
            />
          </label>
          <label>
            Prepaid discount (R)
            <input
              name="prepaidDiscountRand"
              defaultValue={catalog.prepaidDiscountRand}
            />
          </label>
          <label>
            Meat-day contribution per paying competition player (R)
            <input
              name="meatContributionRand"
              defaultValue={catalog.meatContributionRand}
            />
          </label>
          <label>
            Prize pool per competition player (R)
            <input
              name="prizePerPlayerRand"
              defaultValue={catalog.prizePerPlayerRand}
            />
          </label>
          <label>
            Meat prizes per competition player (R)
            <input
              name="meatPrizePerPlayerRand"
              defaultValue={catalog.meatPrizePerPlayerRand}
            />
          </label>
          <label>
            Spog 2 per competition player (R)
            <input
              name="spog2PerPlayerRand"
              defaultValue={catalog.spog2PerPlayerRand}
            />
          </label>
          <label>
            Prize percent
            <input name="prizePercent" defaultValue={catalog.prizePercent} />
          </label>
          <label>
            Maximum prizes
            <input name="maxPrizeCount" defaultValue={catalog.maxPrizeCount} />
          </label>
        </div>
        <h2 className="font-display text-xl">Category green fees</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {catalog.categories.map((category) => (
            <label key={category.code}>
              {category.label}
              <input
                name={`category_${category.code}`}
                defaultValue={category.greenFeeRand}
              />
            </label>
          ))}
        </div>
        <button className="btn" type="submit">
          Save fee settings
        </button>
      </FeeActionForm>
    </div>
  );
}
