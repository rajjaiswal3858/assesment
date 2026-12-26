export const config = {
  utilization: 0.7,
  minimumInstances: 1,
  delayHours: 1,
  days: 30,
  vm: [
    { name: 'Small', cpu: 2, ram: 4, capacity: 100, price: 4 },
    { name: 'Medium', cpu: 4, ram: 8, capacity: 200, price: 8 },
    { name: 'Large', cpu: 8, ram: 16, capacity: 400, price: 16 },
  ],
  discount: 0.4,
  paas: { name: 'PaaS', capacity: 150, price: 6, scaleStep: 1 },
  saas: 150,
  hardware: 240000,
  amortization: 36,
  upkeep: 3000,
  storage: 2,
  transfer: 5,
};