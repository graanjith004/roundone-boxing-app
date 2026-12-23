import * as crypto from 'crypto';
import * as admin from 'firebase-admin';
import { onRequest } from 'firebase-functions/v2/https';

if (!admin.apps.length) {
  admin.initializeApp();
}

const db = admin.firestore();

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const PRO_TRIAL_DAYS = 30;
const PRO_TRIAL_AMOUNT_PAISE = 100; // ₹1
const CLUB_TRIAL_DAYS = 30;
const CLUB_PLAN_PRICE_INR = 500;
const CLUB_PLAN_MAX_STUDENTS = 25;
const PLATFORM_SHARE_PCT = 30;

function splitPaise70_30(amountPaise: number): { coachSharePaise: number; platformSharePaise: number } {
  const safe = Math.max(0, Math.round(amountPaise));
  const platformSharePaise = Math.floor((safe * PLATFORM_SHARE_PCT) / 100);
  return {
    coachSharePaise: safe - platformSharePaise,
    platformSharePaise,
  };
}

function getRazorpayAuthHeader(): string {
  const keyId = process.env.RAZORPAY_KEY_ID || '';
  const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
  if (!keyId || !keySecret) {
    throw new Error('Missing RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET');
  }
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;
}

async function razorpayPost<T>(path: string, body: Record<string, unknown>): Promise<T> {
  const resp = await fetch(`https://api.razorpay.com/v1${path}`, {
    method: 'POST',
    headers: {
      Authorization: getRazorpayAuthHeader(),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const json = (await resp.json()) as T & { error?: { description?: string } };
  if (!resp.ok) {
    throw new Error(json?.error?.description || `Razorpay error ${resp.status}`);
  }
  return json;
}

async function verifyFirebaseIdToken(authHeader: string | undefined): Promise<admin.auth.DecodedIdToken> {
  const match = (authHeader || '').match(/^Bearer\s+(.+)$/i);
  if (!match) {
    throw new Error('Missing Authorization Bearer token');
  }
  return admin.auth().verifyIdToken(match[1]);
}

/**
 * Creates a Razorpay Subscription for Student Pro (India):
 * ₹1 upfront (addons), ₹249/month plan starting 30 days from now.
 */
export const createProTrialSubscription = onRequest({ cors: true }, async (req, res) => {
  try {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }
    const decoded = await verifyFirebaseIdToken(req.headers.authorization);
    const uid = decoded.uid;

    const existingSnap = await db.doc(`proBilling/${uid}`).get();
    if (existingSnap.exists && existingSnap.data()?.trialStartIso) {
      res.status(409).json({ error: 'You have already used your ₹1 Pro trial.' });
      return;
    }

    const planId = process.env.RAZORPAY_PRO_MONTHLY_PLAN_ID;
    if (!planId) {
      res.status(500).json({ error: 'RAZORPAY_PRO_MONTHLY_PLAN_ID is not configured' });
      return;
    }

    const nowMs = Date.now();
    const startAtSec = Math.floor((nowMs + PRO_TRIAL_DAYS * MS_PER_DAY) / 1000);

    const sub = await razorpayPost<{ id: string; short_url?: string }>('/subscriptions', {
      plan_id: planId,
      total_count: 120,
      quantity: 1,
      start_at: startAtSec,
      customer_notify: 1,
      addons: [
        {
          item: {
            name: 'RoundOne Pro 30-day trial',
            amount: PRO_TRIAL_AMOUNT_PAISE,
            currency: 'INR',
          },
        },
      ],
      notes: { uid, kind: 'pro_trial' },
    });

    const nowIso = new Date(nowMs).toISOString();
    const trialEndsAt = new Date(nowMs + PRO_TRIAL_DAYS * MS_PER_DAY).toISOString();
    await db.doc(`proBilling/${uid}`).set(
      {
        uid,
        proStatus: 'free',
        pendingRazorpaySubscriptionId: sub.id,
        expectedTrialEndsAt: trialEndsAt,
        billingMode: 'razorpay',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      { merge: true },
    );

    res.json({
      subscriptionId: sub.id,
      keyId: process.env.RAZORPAY_KEY_ID,
      shortUrl: sub.short_url ?? null,
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to start Pro trial' });
  }
});

/**
 * Creates a Razorpay Subscription for a Coach Club Plan:
 * Free 30-day trial, then ₹500/month, up to 25 students.
 */
export const createClubPlanSubscription = onRequest({ cors: true }, async (req, res) => {
  try {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }
    const decoded = await verifyFirebaseIdToken(req.headers.authorization);
    const clubId = String(req.body?.clubId || '').trim();
    if (!clubId) {
      res.status(400).json({ error: 'clubId is required' });
      return;
    }

    const clubSnap = await db.doc(`clubs/${clubId}`).get();
    if (!clubSnap.exists || clubSnap.data()?.ownerUid !== decoded.uid) {
      res.status(403).json({ error: 'Only the club owner can manage club billing.' });
      return;
    }

    const planId = process.env.RAZORPAY_CLUB_MONTHLY_PLAN_ID;
    if (!planId) {
      res.status(500).json({ error: 'RAZORPAY_CLUB_MONTHLY_PLAN_ID is not configured' });
      return;
    }

    const nowMs = Date.now();
    const startAtSec = Math.floor((nowMs + CLUB_TRIAL_DAYS * MS_PER_DAY) / 1000);
    const sub = await razorpayPost<{ id: string }>('/subscriptions', {
      plan_id: planId,
      total_count: 120,
      quantity: 1,
      start_at: startAtSec,
      customer_notify: 1,
      notes: { clubId, ownerUid: decoded.uid, kind: 'club_plan' },
    });

    const nowIso = new Date(nowMs).toISOString();
    await db.doc(`clubBilling/${clubId}`).set(
      {
        clubId,
        ownerUid: decoded.uid,
        planStatus: 'trial',
        pricePerMonthInr: CLUB_PLAN_PRICE_INR,
        maxStudents: CLUB_PLAN_MAX_STUDENTS,
        trialStartIso: nowIso,
        trialEndsAt: new Date(nowMs + CLUB_TRIAL_DAYS * MS_PER_DAY).toISOString(),
        trialEndsAtMs: nowMs + CLUB_TRIAL_DAYS * MS_PER_DAY,
        razorpaySubscriptionId: sub.id,
        billingMode: 'razorpay',
        updatedAt: nowIso,
      },
      { merge: true },
    );

    res.json({ subscriptionId: sub.id, keyId: process.env.RAZORPAY_KEY_ID });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create club plan' });
  }
});

/**
 * Creates a Razorpay Route linked account for a coach.
 * PAN and bank account details are entered strictly on Razorpay's hosted onboarding page.
 */
export const createCoachLinkedAccount = onRequest({ cors: true }, async (req, res) => {
  try {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }
    const decoded = await verifyFirebaseIdToken(req.headers.authorization);
    const coachName = String(req.body?.name || decoded.name || 'Coach').trim();
    const email = String(decoded.email || '').trim().toLowerCase();

    const account = await razorpayPost<{ id: string; status?: string }>('/v2/accounts', {
      email,
      type: 'route',
      legal_business_name: coachName,
      business_type: 'individual',
      contact_name: coachName,
      reference_id: decoded.uid,
    });

    const nowIso = new Date().toISOString();
    await db.doc(`coachPayouts/${decoded.uid}`).set(
      {
        coachUid: decoded.uid,
        linkedAccountId: account.id,
        kycStatus: 'pending',
        updatedAt: nowIso,
      },
      { merge: true },
    );

    res.json({ linkedAccountId: account.id, kycStatus: 'pending' });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create payout account' });
  }
});

/**
 * Creates a student club-fee order with a Razorpay Route transfer:
 * 70% to the coach's linked account, 30% retained by RoundOne (gateway fee comes out of RoundOne's 30%).
 */
export const createStudentClubFeeOrder = onRequest({ cors: true }, async (req, res) => {
  try {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }
    const decoded = await verifyFirebaseIdToken(req.headers.authorization);
    const clubId = String(req.body?.clubId || '').trim();
    const clubSnap = await db.doc(`clubs/${clubId}`).get();
    if (!clubSnap.exists) {
      res.status(404).json({ error: 'Club not found' });
      return;
    }
    const club = clubSnap.data()!;
    const monthlyFeeInr = Number(club.monthlyFeeInr || 0);
    const amountPaise = Math.round(monthlyFeeInr * 100);
    if (amountPaise <= 0) {
      res.status(400).json({ error: 'This club does not charge a monthly fee.' });
      return;
    }

    const payoutSnap = await db.doc(`coachPayouts/${club.ownerUid}`).get();
    const linkedAccountId = payoutSnap.data()?.linkedAccountId;
    if (!linkedAccountId || payoutSnap.data()?.kycStatus !== 'verified') {
      res.status(400).json({ error: 'Online payments are not set up for this club yet.' });
      return;
    }

    const { coachSharePaise, platformSharePaise } = splitPaise70_30(amountPaise);
    const order = await razorpayPost<{ id: string }>('/orders', {
      amount: amountPaise,
      currency: 'INR',
      receipt: `club_${clubId}_${decoded.uid}_${Date.now()}`,
      transfers: [
        {
          account: linkedAccountId,
          amount: coachSharePaise,
          currency: 'INR',
          on_hold: 0,
        },
      ],
      notes: {
        clubId,
        coachUid: club.ownerUid,
        studentUid: decoded.uid,
        coachSharePaise: String(coachSharePaise),
        platformSharePaise: String(platformSharePaise),
      },
    });

    res.json({
      orderId: order.id,
      amountPaise,
      keyId: process.env.RAZORPAY_KEY_ID,
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create order' });
  }
});

/**
 * Refunds a student club-fee payment, reversing coach and platform shares in the exact 70/30 ratio.
 */
export const refundStudentClubFee = onRequest({ cors: true }, async (req, res) => {
  try {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }
    const decoded = await verifyFirebaseIdToken(req.headers.authorization);
    const adminSnap = await db.doc(`admins/${decoded.uid}`).get();
    if (!adminSnap.exists || adminSnap.data()?.active !== true) {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }

    const paymentDocId = String(req.body?.paymentId || '').trim();
    const payRef = db.doc(`studentPayments/${paymentDocId}`);
    const paySnap = await payRef.get();
    if (!paySnap.exists) {
      res.status(404).json({ error: 'Payment not found' });
      return;
    }
    const payment = paySnap.data()!;
    const { coachSharePaise, platformSharePaise } = splitPaise70_30(Number(payment.amountPaise || 0));

    if (payment.razorpayPaymentId) {
      await razorpayPost(`/payments/${payment.razorpayPaymentId}/refund`, {
        amount: payment.amountPaise,
        reverse_all: 1,
      });
    }

    await payRef.update({
      status: 'refunded',
      refundCoachReversalPaise: coachSharePaise,
      refundPlatformReversalPaise: platformSharePaise,
      refundedAt: new Date().toISOString(),
    });

    res.json({ ok: true, coachReversalPaise: coachSharePaise, platformReversalPaise: platformSharePaise });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Refund failed' });
  }
});

/**
 * Razorpay Webhook handler for Pro & Club subscriptions:
 * subscription.activated, subscription.charged, subscription.halted, subscription.cancelled
 */
export const razorpayWebhook = onRequest(async (req, res) => {
  try {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET || '';
    const signature = String(req.headers['x-razorpay-signature'] || '');
    const rawBody = req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(req.body);
    const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
    if (!secret || signature !== expected) {
      res.status(401).json({ error: 'Invalid webhook signature' });
      return;
    }

    const event = String(req.body?.event || '');
    const subEntity = req.body?.payload?.subscription?.entity;
    const notes = subEntity?.notes || {};
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    if (notes.kind === 'pro_trial' && notes.uid) {
      const uid = String(notes.uid);
      const ref = db.doc(`proBilling/${uid}`);
      if (event === 'subscription.activated') {
        const trialEndsAtMs = nowMs + PRO_TRIAL_DAYS * MS_PER_DAY;
        await ref.set(
          {
            uid,
            proStatus: 'trial',
            trialStartIso: nowIso,
            trialEndsAt: new Date(trialEndsAtMs).toISOString(),
            trialEndsAtMs,
            razorpaySubscriptionId: subEntity.id,
            razorpayCustomerId: subEntity.customer_id ?? null,
            billingMode: 'razorpay',
            updatedAt: nowIso,
          },
          { merge: true },
        );
      } else if (event === 'subscription.charged') {
        const currentEndMs = subEntity.current_end ? subEntity.current_end * 1000 : nowMs + 30 * MS_PER_DAY;
        await ref.set(
          {
            proStatus: 'active',
            activeUntil: new Date(currentEndMs).toISOString(),
            updatedAt: nowIso,
          },
          { merge: true },
        );
        await db.doc(`users/${uid}`).set({ isSubscribed: true, updatedAt: nowIso }, { merge: true });
      } else if (event === 'subscription.halted') {
        await ref.set({ proStatus: 'past_due', updatedAt: nowIso }, { merge: true });
        await db.doc(`users/${uid}`).set({ isSubscribed: false, updatedAt: nowIso }, { merge: true });
      } else if (event === 'subscription.cancelled') {
        await ref.set({ proStatus: 'cancelled', updatedAt: nowIso }, { merge: true });
        await db.doc(`users/${uid}`).set({ isSubscribed: false, updatedAt: nowIso }, { merge: true });
      }
    } else if (notes.kind === 'club_plan' && notes.clubId) {
      const clubId = String(notes.clubId);
      const statusMap: Record<string, string> = {
        'subscription.activated': 'trial',
        'subscription.charged': 'active',
        'subscription.halted': 'past_due',
        'subscription.cancelled': 'cancelled',
      };
      const nextStatus = statusMap[event];
      if (nextStatus) {
        await db.doc(`clubBilling/${clubId}`).set(
          {
            planStatus: nextStatus,
            pausedAtMs: nextStatus === 'past_due' || nextStatus === 'cancelled' ? nowMs : null,
            updatedAt: nowIso,
          },
          { merge: true },
        );
        await db.doc(`clubs/${clubId}`).set({ planStatus: nextStatus, updatedAt: nowIso }, { merge: true });
      }
    }

    res.json({ received: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Webhook processing failed' });
  }
});
