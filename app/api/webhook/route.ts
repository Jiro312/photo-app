import { NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase-server";
import Stripe from "stripe";

export async function POST(req: NextRequest) {
  const body = await req.text();
  const sig = req.headers.get("stripe-signature");

  if (!sig) {
    return NextResponse.json({ error: "No signature" }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(
      body,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET!,
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Webhook error";
    return NextResponse.json({ error: msg }, { status: 400 });
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    const clerkUserId = session.metadata?.clerk_user_id;
    const customerId = session.customer as string | null;

    if (!clerkUserId) {
      return NextResponse.json({ error: "Missing clerk_user_id" }, { status: 400 });
    }

    const supabase = createAdminClient();
    await supabase
      .from("profiles")
      .update({
        plan: "pro",
        max_photos: null,
        ...(customerId ? { stripe_customer_id: customerId } : {}),
      })
      .eq("clerk_user_id", clerkUserId);
  }

  if (event.type === "customer.subscription.deleted") {
    const sub = event.data.object as Stripe.Subscription;
    const customerId = sub.customer as string;

    const supabase = createAdminClient();
    await supabase
      .from("profiles")
      .update({ plan: "free", max_photos: 30 })
      .eq("stripe_customer_id", customerId);
  }

  return NextResponse.json({ received: true });
}
