import { config as c } from './config.js';

export const rules = [
  'Choose IaaS when OS control is required.',
  'Choose PaaS when data must remain on campus and OS control is unnecessary. Assume a campus-managed app platform.',
  'Choose SaaS for up to 50 users with neither constraint, assuming a suitable SaaS product exists.',
  'Choose PaaS for other workloads to delegate runtime management.',
  'Choose public cloud if campus data residency is unnecessary.',
  'Choose hybrid for campus data with outbound traffic. Keep the data tier on campus and use a public tier for approved responses.',
  'Choose private for campus data with zero outbound traffic.',
];

const sum = numbers => numbers.reduce((total, value) => total + value, 0);
const money = n => Math.round(n * 100) / 100;
const quantity = n => Number.isFinite(n) && n >= 0 && n <= 100_000_000;
const count = (rps, tier) => Math.max(c.minimumInstances, Math.ceil(rps / (tier.capacity * c.utilization)));

function simulate(traffic, tier) {
  const required = traffic.map(rps => count(rps, tier));
  const fixed = Math.max(...required);
  let running = required[0];
  const rows = required.map((need, hour) => {
    const prior = required[hour - c.delayHours];
    if (prior !== undefined) running = Math.min(need, prior, running + (tier.scaleStep ?? Infinity));
    const capacity = running * tier.capacity;
    return { hour, need, fixed, running, capacity, rps: traffic[hour], breach: traffic[hour] > capacity };
  });
  return {
    rows,
    waste: money(100 * (fixed * 24 - sum(required)) / (fixed * 24)),
    savings: money((fixed * 24 - sum(rows.map(row => row.running))) * tier.price * c.days),
    breaches: rows.filter(row => row.breach).map(row => row.hour),
    delayedMonthlyCompute: money(sum(rows.map(row => row.running)) * tier.price * c.days),
  };
}

export function estimate(input) {
  const { users, traffic, storage, transfer, osControl, campusData } = input ?? {};
  if (!Number.isSafeInteger(users) || !quantity(users) || users < 1) throw new RangeError('Enter a whole user count from 1 to 100,000,000.');
  if (!Array.isArray(traffic) || traffic.length !== 24 || !traffic.every(quantity)) {
    throw new RangeError('Enter exactly 24 traffic values between 0 and 100,000,000 req/s.');
  }
  if (!quantity(storage) || !quantity(transfer)) throw new RangeError('Enter storage and data-out values between 0 and 100,000,000 GB.');
  if (typeof osControl !== 'boolean' || typeof campusData !== 'boolean') throw new RangeError('Specify both workload constraints.');
  const workload = { users, traffic, storage, transfer, osControl, campusData };
  const serviceRule = osControl ? 0 : campusData ? 1 : users <= 50 ? 2 : 3;
  const deploymentRule = !campusData ? 4 : transfer > 0 ? 5 : 6;
  const recommendation = {
    service: ['IaaS', 'PaaS', 'SaaS', 'PaaS'][serviceRule],
    deployment: ['Public', 'Hybrid', 'Private'][deploymentRule - 4],
    serviceReason: rules[serviceRule],
    deploymentReason: rules[deploymentRule],
  };

  const line = (name, compute) => {
    const storageCost = money(storage * c.storage);
    const transferCost = money(transfer * c.transfer);
    return { name, compute: money(compute), storage: storageCost, transfer: transferCost,
      total: money(money(compute) + storageCost + transferCost) };
  };
  const hours = c.days * 24;
  const peak = Math.max(...traffic);
  const servers = count(peak, c.vm.at(-1));
  const costs = [
    ...c.vm.map(tier => line('On-demand IaaS · ' + tier.name, sum(traffic.map(rps => count(rps, tier))) * tier.price * c.days)),
    ...c.vm.map(tier => line('Reserved IaaS · ' + tier.name, count(peak, tier) * tier.price * hours * (1 - c.discount))),
    line('PaaS', sum(traffic.map(rps => count(rps, c.paas))) * c.paas.price * c.days),
    line('SaaS', users * c.saas),
    line('On-premise', servers * (c.hardware / c.amortization + c.upkeep)),
  ];
  const candidates = c.vm.flatMap(tier => {
    const demand = traffic.map(rps => count(rps, tier));
    // The cost slope changes only at the distinct hourly demand levels.
    return [...new Set([0, ...demand])].map(reserved => {
      const peakHours = c.days * sum(demand.map(n => Math.max(0, n - reserved)));
      const compute = tier.price * (reserved * hours * (1 - c.discount) + peakHours);
      return { size: tier.name, reserved, peakHours, ...line('Mixed IaaS', compute) };
    });
  });
  const mixed = candidates.sort((a, b) => a.total - b.total || a.reserved - b.reserved)[0];
  const cloud = [...costs.slice(0, -1), mixed].sort((a, b) => a.total - b.total)[0];
  const upfront = servers * c.hardware;
  const upkeep = line('On-premise operating cost', servers * c.upkeep).total;
  const difference = money(cloud.total - upkeep);
  const month = difference > 0 ? Math.floor(upfront / difference) + 1 : null;
  const simulations = Object.fromEntries([...c.vm, c.paas].map(tier => [tier.name, simulate(traffic, tier)]));
  return { workload, recommendation, costs, mixed, simulations, breakEven: { month, upfront, upkeep, alternative: cloud.name, monthly: cloud.total } };
}