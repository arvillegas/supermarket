import { formatUsd } from '@supermercado/shared';
import { prisma } from './prisma.js';
import { emitRealtime } from './realtime.js';

function paymentLabel(method: string): string {
  const map: Record<string, string> = {
    APPLE_PAY: 'Apple Pay',
    GOOGLE_PAY: 'Google Pay',
    PAYPAL: 'PayPal',
    CARD_CONTACTLESS: 'Tap Card',
    CARD_EMV: 'EMV Chip Card',
    CARD_ONLINE: 'Credit/Debit Card',
    EBT_SNAP: 'EBT / SNAP',
    GIFT_CARD: 'Gift Card',
    CASH: 'Cash',
  };
  return map[method] || method;
}

export async function sendOrderEmailSummary(
  order: any,
  type: 'ORDER_CONFIRMATION' | 'ORDER_DELIVERED' = 'ORDER_CONFIRMATION',
) {
  if (!order.customerEmail) return null;

  const isDelivered = type === 'ORDER_DELIVERED';
  const subject = isDelivered
    ? `FreshMarket USA — Order Delivered ${order.orderNumber}`
    : `FreshMarket USA — Order Summary ${order.orderNumber} (${formatUsd(order.total)})`;

  const itemsHtml = (order.items || [])
    .map(
      (it: any) =>
        `<tr>
          <td style="padding:6px 0;border-bottom:1px solid #e2e8f0">${it.requestedQty}× ${it.productName}</td>
          <td style="padding:6px 0;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:600">${formatUsd(it.requestedQty * it.unitPrice)}</td>
        </tr>`,
    )
    .join('');

  const htmlBody = `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;color:#0f172a;background:#ffffff;padding:20px;border-radius:12px">
    <div style="border-bottom:2px solid #10b981;padding-bottom:12px;margin-bottom:14px">
      <div style="font-size:18px;font-weight:900;color:#059669">FRESHMARKET USA</div>
      <div style="font-size:11px;color:#64748b">1420 Oak Ridge Blvd, Austin, TX 78704 • (512) 555-0194</div>
    </div>
    <h2 style="margin:0 0 6px 0;font-size:16px">${isDelivered ? '✅ Your Order Has Been Delivered!' : '🛒 Thank You for Your Order!'}</h2>
    <p style="margin:0 0 14px 0;font-size:13px;color:#475569">Hi <strong>${order.customerName}</strong>, here is the complete summary of your order:</p>
    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px;font-size:12px;line-height:1.6;margin-bottom:14px">
      <div><strong>Order #:</strong> ${order.orderNumber}</div>
      <div><strong>Fulfillment:</strong> ${order.fulfillmentType}${order.deliveryAddress ? ` — ${order.deliveryAddress}` : order.pickupSlot ? ` — ${order.pickupSlot}` : ''}</div>
      <div><strong>Payment Method:</strong> ${paymentLabel(order.paymentMethod || 'APPLE_PAY')}${order.paymentRef ? ` (${order.paymentRef})` : ''}${order.installmentMonths > 1 && order.monthlyInstallment ? ` — <strong>${order.installmentMonths} MSI (0% APR): ${formatUsd(order.monthlyInstallment)}/mo</strong>` : ''}</div>
      <div><strong>Security PIN:</strong> <span style="font-family:monospace;font-weight:900;color:#d97706">${order.deliveryPin}</span></div>
    </div>
    <table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:12px">
      <thead>
        <tr style="text-align:left;color:#64748b;font-size:11px;text-transform:uppercase">
          <th style="padding-bottom:6px;border-bottom:1px solid #cbd5e1">Item</th>
          <th style="padding-bottom:6px;border-bottom:1px solid #cbd5e1;text-align:right">Total</th>
        </tr>
      </thead>
      <tbody>${itemsHtml}</tbody>
    </table>
    <div style="font-size:13px;line-height:1.7;border-top:2px solid #0f172a;padding-top:10px">
      <div style="display:flex;justify-content:space-between"><span>Subtotal:</span><span>${formatUsd(order.subtotal)}</span></div>
      <div style="display:flex;justify-content:space-between"><span>US Sales Tax:</span><span>${formatUsd(order.taxTotal)}</span></div>
      ${order.deliveryFee > 0 ? `<div style="display:flex;justify-content:space-between"><span>Delivery Fee:</span><span>${formatUsd(order.deliveryFee)}</span></div>` : ''}
      ${order.loyaltyDiscount > 0 ? `<div style="display:flex;justify-content:space-between;color:#059669"><span>Rewards Wallet Redeemed:</span><span>-${formatUsd(order.loyaltyDiscount)}</span></div>` : ''}
      <div style="display:flex;justify-content:space-between;font-size:16px;font-weight:900;margin-top:6px"><span>TOTAL PAID:</span><span style="color:#059669">${formatUsd(order.total)}</span></div>
    </div>
    ${order.pointsEarned > 0 ? `<div style="margin-top:12px;padding:10px;border-radius:8px;background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46;font-size:12px;font-weight:700">✨ You earned +${order.pointsEarned} FreshMarket Rewards Points on this purchase!</div>` : ''}
  </div>`;

  const log = await prisma.emailLog.create({
    data: {
      toEmail: order.customerEmail,
      recipientName: order.customerName,
      subject,
      type,
      referenceId: order.orderNumber,
      htmlBody,
      status: 'SENT',
    },
  });

  emitRealtime('email:sent', { toEmail: log.toEmail, subject: log.subject, referenceId: log.referenceId });
  return log;
}

export async function sendPosReceiptEmail(sale: any, emailOverride?: string, pointsEarned = 0) {
  const toEmail = (emailOverride || sale.customerEmail || '').trim();
  if (!toEmail) return null;

  const subject = `FreshMarket USA — Purchase Receipt ${sale.receiptNumber} (${formatUsd(sale.total)})`;
  const itemsHtml = (sale.items || [])
    .map(
      (it: any) =>
        `<tr>
          <td style="padding:6px 0;border-bottom:1px solid #e2e8f0">${it.quantity} ${it.unitType} × ${it.productName}</td>
          <td style="padding:6px 0;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:600">${formatUsd(it.lineTotal)}</td>
        </tr>`,
    )
    .join('');

  const paymentsHtml = (sale.payments || [])
    .map((p: any) => `<div>• ${paymentLabel(p.method)}${p.cardLast4 ? ` ****${p.cardLast4}` : ''}: <strong>${formatUsd(p.amount)}</strong>${p.authCode ? ` (${p.authCode})` : ''}</div>`)
    .join('');

  const htmlBody = `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;color:#0f172a;background:#ffffff;padding:20px;border-radius:12px">
    <div style="border-bottom:2px solid #10b981;padding-bottom:12px;margin-bottom:14px">
      <div style="font-size:18px;font-weight:900;color:#059669">FRESHMARKET USA — DIGITAL RECEIPT</div>
      <div style="font-size:11px;color:#64748b">1420 Oak Ridge Blvd, Austin, TX 78704 • Receipt ${sale.receiptNumber}</div>
    </div>
    <p style="margin:0 0 12px 0;font-size:13px;color:#475569">Hi <strong>${sale.customerName || 'Valued Shopper'}</strong>, here is your in-store purchase summary (${sale.terminal?.code || sale.channel}):</p>
    <table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:12px">
      <tbody>${itemsHtml}</tbody>
    </table>
    <div style="font-size:13px;line-height:1.7;border-top:2px solid #0f172a;padding-top:10px">
      <div style="display:flex;justify-content:space-between"><span>Subtotal:</span><span>${formatUsd(sale.subtotal)}</span></div>
      ${sale.discountTotal > 0 ? `<div style="display:flex;justify-content:space-between;color:#059669"><span>Savings:</span><span>-${formatUsd(sale.discountTotal)}</span></div>` : ''}
      <div style="display:flex;justify-content:space-between"><span>US Sales Tax:</span><span>${formatUsd(sale.taxTotal)}</span></div>
      <div style="display:flex;justify-content:space-between;font-size:16px;font-weight:900;margin-top:6px"><span>TOTAL PAID:</span><span style="color:#059669">${formatUsd(sale.total)}</span></div>
    </div>
    <div style="margin-top:12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:10px;font-size:12px">
      <div style="font-weight:700;margin-bottom:4px">Payment Details:</div>
      ${paymentsHtml}
    </div>
    ${pointsEarned > 0 ? `<div style="margin-top:12px;padding:10px;border-radius:8px;background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46;font-size:12px;font-weight:700">✨ +${pointsEarned} FreshMarket Rewards Points added to your wallet!</div>` : ''}
  </div>`;

  const log = await prisma.emailLog.create({
    data: {
      toEmail,
      recipientName: sale.customerName || 'Valued Shopper',
      subject,
      type: 'POS_RECEIPT',
      referenceId: sale.receiptNumber,
      htmlBody,
      status: 'SENT',
    },
  });

  emitRealtime('email:sent', { toEmail: log.toEmail, subject: log.subject, referenceId: log.referenceId });
  return log;
}
