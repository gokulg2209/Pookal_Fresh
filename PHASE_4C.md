# Phase 4C local handover

## Settings and compatibility

Use /admin/cart-settings for limits, hours, COD and hold duration. Use /admin/delivery for service, delivery rates and optional scheduling. Owner and Manager retain their existing operational permissions. Owner-only shop identity fields stay restricted. Settings use the catalogue revision and activity log.

Old catalogues keep their existing value minimum, maximum, weight limit, service PINs, base charge and per-km rate. The new minimum weight and scheduling are off until configured. No migration or seed change is required. Existing orders without date or slot remain readable.

Before enabling scheduling, agree on weekdays, booking horizon, preparation minutes, cutoff, holidays, slots and capacities. Set at least one usable slot and check the customer calendar. A zero-day horizon covers today only. The maximum is 90 days ahead. Slot IDs persist through edits. Disable a slot to suspend it. Removing and recreating it creates a new capacity pool. Review existing bookings before changing slot times or IDs.

## Calculation

Each quantity is whole kg and must fit the product minimum, maximum and available stock. Add merchandise line totals in integer rupees. Apply both enabled minimums and both maximums to merchandise value and weight before discount and delivery. A coupon subtracts the configured percentage of merchandise once, rounded down to a whole rupee.

Check ordering hours and shop status, delivery enabled and pause, then an enabled exact PIN within the inclusive radius. Use fixed base fee, existing base plus rate times listed km, or enabled distance bands. The first interval includes zero and its upper bound. Subsequent intervals exclude their lower bound and include their upper bound. Enabled bands must be contiguous from zero, and distance mode must cover the radius. A PIN override including zero replaces the fee. Preserve the existing free-delivery threshold on merchandise **after** coupon discount. Zero disables the threshold. Add the resulting fee to discounted merchandise. Without a PIN, the customer sees merchandise less discount and a prompt for delivery.

## Capacity and time

The server generates and rechecks the calendar in Asia/Kolkata (UTC+05:30). Dates are local ISO dates, times are 24-hour IST and order timestamps are epoch milliseconds. Today closes at cutoff. The slot start must be later than server time plus preparation. Global and slot weekdays must both allow the date. Blocked dates win.

Count orders by date and stable slot ID excluding Cancelled. Pending orders count until the existing reconciliation process confirms release, including payment-provider checks when applicable. Checkout reads the catalogue revision before counting orders. Every reservation and release writes that same revision with a compare-and-swap in the D1 batch containing the order and stock movements. Two competing requests cannot commit against one revision. The loser must refresh. A cancellation is a guarded order transition, so repeated reconciliation cannot decrement a counter twice. No separate slot counters or migration are needed. Keep these invariants for future writers. Monitor the grouped JSON query as order volume grows.

## Guest privacy and payment handoff

Guest form and review state live in memory across client navigation. A hard reload discards unsaved details. A service PIN selected outside checkout can remain in the current tab. Only explicit opt-in stores a reusable guest profile in local storage. Clear saved details from checkout. The device keeps recent references and per-order random keys. Tracking sends the key in a same-origin JSON POST. A reference alone grants no access. Clearing site data removes guest access.

New checkout requests include the structured form with house, street, locality and city alongside the flattened address. The server rebuilds the address, normalizes the mobile number and validates the submitted revision, total and optional coupon. Scheduled requests include deliveryDate and slotId. The server snapshots slotLabel. Pass the existing order UUID and access key unchanged on retries. The provider continues to receive the server order total under the existing amount contract. Preserve the stock hold and reconcile before releasing a payment-linked reservation. No real payment, deployment or remote migration is part of this phase.
