const $ = selector => document.querySelector(selector);
const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const number = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
const templates = {
  erp: [5,5,5,5,5,10,25,70,130,180,210,210,160,185,200,180,130,95,55,35,25,15,10,5],
  food: [10,5,5,5,5,10,30,65,105,85,110,240,360,280,140,105,95,140,260,420,390,220,100,40],
};
const result = $('#results');
const status = $('#status');
const form = $('#workload');

function el(tag, content, parent) {
  const element = document.createElement(tag);
  if (content !== undefined) element.textContent = content;
  if (parent) parent.append(element);
  return element;
}

function card(parent, heading) {
  const section = el('section', undefined, parent);
  section.className = 'card';
  el('h2', heading, section);
  return section;
}

function table(parent, headings, rows) {
  const wrapper = el('div', undefined, parent);
  wrapper.className = 'table-wrap';
  const grid = el('table', undefined, wrapper);
  const head = el('tr', undefined, el('thead', undefined, grid));
  headings.forEach(heading => el('th', heading, head).scope = 'col');
  const body = el('tbody', undefined, grid);
  rows.forEach(row => {
    const tr = el('tr', undefined, body);
    row.forEach(value => el('td', value, tr));
  });
}

function graph(parent, series, last, maximum, xName, yName) {
  const canvas = el('canvas', undefined, parent);
  canvas.width = 900;
  canvas.height = 300;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', yName + ' by ' + xName + '. Numeric results follow the chart.');
  const context = canvas.getContext('2d');
  const colors = ['#167262', '#244e9d', '#bc4c28'];
  const legend = el('ul', undefined, parent);
  legend.className = 'legend';
  const left = 92, right = 870, top = 16, bottom = 245;
  const x = value => left + value / last * (right - left);
  const y = value => bottom - value / maximum * (bottom - top);
  context.font = '15px system-ui';
  context.fillStyle = '#50667a';
  for (let i = 0; i <= 4; i++) {
    const value = i / 4 * maximum;
    context.strokeStyle = '#d6e3ec';
    context.beginPath();
    context.moveTo(left, y(value));
    context.lineTo(right, y(value));
    context.stroke();
    context.textAlign = 'right';
    context.fillText(number.format(value), left - 8, y(value) + 5);
  }
  context.textAlign = 'center';
  for (let i = 0; i <= 4; i++) {
    const value = Math.round(last * i / 4);
    context.fillText(number.format(value), x(value), bottom + 22);
  }
  context.fillText(xName + ' · ' + yName, (left + right) / 2, bottom + 47);
  series.forEach(({ name, points }, index) => {
    const item = el('li', undefined, legend);
    el('span', undefined, item).style.background = colors[index];
    item.append(name);
    context.strokeStyle = colors[index];
    context.lineWidth = 3;
    context.setLineDash(index === 1 ? [8, 5] : []);
    context.beginPath();
    points.forEach(([a, b], i) => i ? context.lineTo(x(a), y(b)) : context.moveTo(x(a), y(b)));
    context.stroke();
  });
}

async function api(path, payload) {
  const response = await fetch(path, payload === undefined ? undefined : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'The API is unavailable. Check the deployment or try again shortly.');
  return data;
}

async function action(event, message, callback) {
  const button = event?.submitter || event?.currentTarget;
  if (button instanceof HTMLButtonElement) button.disabled = true;
  status.className = '';
  status.textContent = message;
  try {
    await callback();
    status.textContent = '';
  } catch (error) {
    status.className = 'error';
    status.textContent = error.message;
  } finally {
    if (button instanceof HTMLButtonElement && button.isConnected) button.disabled = false;
  }
}

function enterTraffic(values) {
  $('#traffic').replaceChildren();
  values.forEach((value, hour) => {
    const label = el('label', String(hour).padStart(2, '0') + ':00', $('#traffic'));
    const input = el('input', undefined, label);
    Object.assign(input, { type: 'number', required: true, min: '0', max: '100000000', step: 'any', value });
    input.addEventListener('input', () => { $('#template').value = 'custom'; });
  });
}

function readWorkload() {
  return {
    users: form.elements.users.valueAsNumber,
    storage: form.elements.storage.valueAsNumber,
    transfer: form.elements.transfer.valueAsNumber,
    osControl: form.elements.osControl.checked,
    campusData: form.elements.campusData.checked,
    traffic: [...$('#traffic').querySelectorAll('input')].map(input => input.valueAsNumber),
  };
}

function render(report) {
  result.replaceChildren();
  const recommendation = card(result, report.name || 'Recommendation');
  el('h3', report.recommendation.service + ' · ' + report.recommendation.deployment, recommendation);
  el('p', report.recommendation.serviceReason + ' ' + report.recommendation.deploymentReason, recommendation);
  const w = report.workload;
  el('p', number.format(w.users) + ' users · ' + number.format(w.storage) + ' GB storage · ' + number.format(w.transfer) + ' GB data out', recommendation);
  if (!report.id) addSave(recommendation, w);
  const costCard = card(result, 'Monthly cost comparison');
  table(costCard, ['Plan', 'Compute', 'Storage', 'Transfer', 'Total'], report.costs.map(row =>
    [row.name, ...['compute','storage','transfer','total'].map(key => rupees.format(row[key]))]));

  const sim = card(result, '24-hour elasticity simulator');
  const control = el('label', 'Instance type', sim);
  const select = el('select', undefined, control);
  Object.keys(report.simulations).forEach(name => el('option', name, select));
  select.value = 'PaaS';
  const chart = el('div', undefined, sim);
  function drawSimulation() {
    chart.replaceChildren();
    const data = report.simulations[select.value];
    graph(chart, [
      { name: 'Needed', points: data.rows.map(row => [row.hour, row.need]) },
      { name: 'Fixed peak', points: data.rows.map(row => [row.hour, row.fixed]) },
      { name: 'Running with delay', points: data.rows.map(row => [row.hour, row.running]) },
    ], 23, data.fixed, 'Hour of day', 'Instances');
    el('p', data.waste + '% fixed capacity waste · ' + rupees.format(data.savings) + ' monthly savings with scaling', chart);
    const breached = data.breaches.map(hour => String(hour).padStart(2, '0') + ':00').join(', ');
    el('p', 'SLA breach hours: ' + (breached || 'None'), chart);
    const details = el('details', undefined, chart);
    el('summary', 'View hourly values', details);
    table(details, ['Hour', 'Req/s', 'Needed', 'Fixed', 'Running', 'Serving capacity', 'SLA'], data.rows.map(row =>
      [String(row.hour).padStart(2, '0') + ':00', row.rps, row.need, row.fixed, row.running, row.capacity, row.breach ? 'Breach' : 'Met']));
  }
  select.addEventListener('change', drawSimulation);
  drawSimulation();

  const mixed = card(result, 'Lowest-cost mixed IaaS plan');
  el('p', report.mixed.size + ' VMs · ' + report.mixed.reserved + ' reserved · ' +
    number.format(report.mixed.peakHours) + ' on-demand instance-hours per month', mixed);
  el('p', rupees.format(report.mixed.total) + ' per month including storage and transfer', mixed);

  const breakeven = card(result, 'On-premise break-even');
  const b = report.breakEven;
  el('p', b.month ? 'On-premise becomes cheaper in month ' + number.format(b.month) + '.'
    : 'On-premise never becomes cheaper at these rates.', breakeven);
  el('p', b.alternative + ' costs ' + rupees.format(b.monthly) + '/month. On-premise costs ' +
    rupees.format(b.upfront) + ' up front and ' + rupees.format(b.upkeep) + '/month.', breakeven);
  const last = Math.max(36, b.month ? Math.ceil(b.month * 1.2) : 0);
  graph(breakeven, [
    { name: b.alternative, points: [[0, 0], [last, last * b.monthly]] },
    { name: 'On-premise', points: [[0, b.upfront], [last, b.upfront + last * b.upkeep]] },
  ], last, Math.max(last * b.monthly, b.upfront + last * b.upkeep), 'Month', 'Cumulative cost (INR)');
}

function addSave(parent, workload) {
  const save = el('form', undefined, parent);
  const label = el('label', 'Scenario name', save);
  const name = el('input', undefined, label);
  name.maxLength = 80;
  name.placeholder = 'Untitled scenario';
  const note = el('p', 'Anyone with the scenario link can view its inputs.', save);
  note.className = 'muted';
  el('button', 'Save and get link', save);
  save.addEventListener('submit', event => {
    event.preventDefault();
    void action(event, 'Saving scenario…', async () => {
      const data = await api('/api/scenarios', { ...workload, name: name.value });
      const link = el('a', new URL(data.url, location.origin).href, save);
      link.href = data.url;
      link.className = 'share';
    });
  });
}

function scenarioId(value) {
  const raw = value.trim();
  const match = raw.match(/^(?:https?:\/\/[^/]+\/scenario\/|\/scenario\/)?([a-f\d]{24})\/?$/i);
  if (!match) throw new Error('Use a complete share link or a 24-character scenario ID.');
  return match[1];
}

function compareView(a, b) {
  result.replaceChildren();
  const section = card(result, 'Scenario comparison');
  table(section, ['Metric', a.name, b.name], [
    ['Service model', a.recommendation.service, b.recommendation.service],
    ['Deployment model', a.recommendation.deployment, b.recommendation.deployment],
    ['Users', a.workload.users, b.workload.users],
    ['Peak requests/sec', Math.max(...a.workload.traffic), Math.max(...b.workload.traffic)],
    ['Storage GB', a.workload.storage, b.workload.storage],
    ['Data out GB', a.workload.transfer, b.workload.transfer],
    ...a.costs.map((row, i) => [row.name, rupees.format(row.total), rupees.format(b.costs[i].total)]),
    ['Mixed IaaS', rupees.format(a.mixed.total), rupees.format(b.mixed.total)],
    ['PaaS SLA breach hours', a.simulations.PaaS.breaches.length, b.simulations.PaaS.breaches.length],
    ['PaaS scaling savings', rupees.format(a.simulations.PaaS.savings), rupees.format(b.simulations.PaaS.savings)],
    ['On-premise break-even', a.breakEven.month ?? 'Never', b.breakEven.month ?? 'Never'],
  ]);
  for (const report of [a, b]) {
    const link = el('a', 'Open ' + report.name, el('p', undefined, section));
    link.href = '/scenario/' + report.id;
  }
}

enterTraffic(templates.erp);
$('#template').addEventListener('change', event => {
  if (templates[event.target.value]) enterTraffic(templates[event.target.value]);
});
form.addEventListener('submit', event => {
  event.preventDefault();
  void action(event, 'Calculating estimate…', async () => {
    render(await api('/api/estimate', readWorkload()));
  });
});
$('#compare-form').addEventListener('submit', event => {
  event.preventDefault();
  void action(event, 'Loading scenarios…', async () => {
    const ids = ['left', 'right'].map(name => scenarioId(event.currentTarget?.elements[name].value ??
      $('#compare-form').elements[name].value));
    const reports = await Promise.all(ids.map(id => api('/api/scenarios/' + id)));
    compareView(...reports);
  });
});

const path = location.pathname.replace(/\/$/, '') || '/';
if (path !== '/') $('#builder').hidden = true;
if (path === '/compare') $('#compare').hidden = false;
if (path === '/how-we-decide') {
  $('#method').hidden = false;
  void action(null, 'Loading decision rules…', async () => {
    const { rules } = await api('/api/rules');
    rules.forEach(rule => el('li', rule, $('#rules')));
  });
}
if (path.startsWith('/scenario/')) {
  void action(null, 'Loading scenario…', async () => render(await api('/api/scenarios/' + scenarioId(path))));
}