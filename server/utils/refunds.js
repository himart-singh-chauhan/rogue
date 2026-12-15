// Admin refunds. Sends the money back through Stripe and then brings our records in line, so "Refund" in the
// admin never just changes a label while the customer's card is left charged.
const supabase = require('../config/supabase');
const stripeLib = require('./stripe');

const problem = (status, message) => Object.assign(new Error(message), { status });

/** The card payment behind a purchase that still has money on it (null: paid some other way, or never paid). */
const cardPaymentFor = async (kind, referenceId) => {
  const { data, error } = await supabase
    .from('payments')
    .select('*')
    .eq('kind', kind)
    .eq('reference_id', String(referenceId))
    .in('status', ['paid', 'partially_refunded'])
    .not('stripe_payment_intent_id', 'is', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error; // never treat "could not look it up" as "there was no card payment"
  return data || null;
};

// Sandbox payments from before the site went live: there is no real money to send back.
const isSandbox = (p) => String(p?.stripe_session_id || '').startsWith('cs_test_') && stripeLib.stripeMode() === 'live';

/** Refund everything that is left on a card payment. Stripe itself refuses to refund the same money twice. */
const refundCardPayment = async (payment, adminId) => {
  const stripe = stripeLib.getStripe();
  try {
    const refund = await stripe.refunds.create({
      payment_intent: payment.stripe_payment_intent_id,
      metadata: { payment_id: payment.id, refunded_by: String(adminId || '') },
    });
    if (['failed', 'canceled'].includes(refund.status)) throw problem(502, 'Stripe could not complete this refund. Please check the payment in Stripe.');
  } catch (e) {
    if (e.status) throw e;
    if (e.code === 'balance_insufficient' || /insufficient/i.test(e.message || '')) {
      throw problem(400, 'Stripe does not have enough available balance for this refund yet. New payments take a few days to become available. Nothing was refunded; try again later or add funds in Stripe.');
    }
    // Already refunded in the Stripe dashboard: only our records still need updating.
    if (e.code !== 'charge_already_refunded') {
      console.error('[Refund] Stripe refused:', e.code, e.message);
      throw problem(502, `The refund did not go through. Stripe said: ${e.message}`);
    }
  }
  // The money is on its way. Update our side now; Stripe's webhook does the same if this part fails.
  try {
    const intent = await stripe.paymentIntents.retrieve(payment.stripe_payment_intent_id);
    const chargeId = typeof intent.latest_charge === 'string' ? intent.latest_charge : intent.latest_charge?.id;
    if (chargeId) await stripeLib.onChargeRefunded(chargeId);
  } catch (e) {
    console.error('[Refund] refunded in Stripe, but our records were not updated yet:', e.message);
  }
  const { error } = await supabase.from('audit_logs').insert({
    actor_id: adminId || null,
    action_type: 'refund_payment',
    metadata: { payment: payment.id, kind: payment.kind, reference: payment.reference_id, amount: payment.amount },
  });
  if (error) console.warn('[Refund] audit log:', error.message);
};

const moneyLeft = (p) => Math.max(0, Number(p.amount) - Number(p.amount_refunded || 0));
const moneyText = (p) => {
  const cur = String(p.currency || 'usd').toUpperCase();
  return cur === 'USD' ? `$${moneyLeft(p).toFixed(2)}` : `${moneyLeft(p)} ${cur}`;
};

module.exports = { problem, cardPaymentFor, isSandbox, refundCardPayment, moneyText };
