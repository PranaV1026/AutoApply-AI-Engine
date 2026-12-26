'use strict';
// Local membership adapter. Keep membership and quotas server-owned.
const plans = Object.freeze({ Free: 20, Pro: 60, Premium: 150, Autopilot: 150 });
function limit(plan) {
  const value = Number(process.env['LIMIT_' + plan.toUpperCase()]);
  return Number.isSafeInteger(value) && value > 0 ? value : plans[plan] || plans.Free;
}
class BillingProvider {
  async checkout() {
    throw Error('Payment processing is disabled.');
  }
  async verifyEvent() {
    throw Error('No billing provider configured.');
  }
}
function entitlements(plan) {
  const elevated = ['Pro', 'Premium', 'Autopilot'].includes(plan);
  return { frequent: elevated, draftsPerRun: !elevated ? 1 : plan === 'Pro' ? 3 : 5 };
}
module.exports = { plans, limit, entitlements, BillingProvider };
