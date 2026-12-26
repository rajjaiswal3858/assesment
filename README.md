# CloudWise

## Project overview

- Student name — [enter your name]
- University roll number — [enter your roll number]
- Problem 2 — CloudWise
- Summary — Compare cloud pricing, simulate 24-hour elasticity, and share workload scenarios.

## System parameters

All page 1 parameters live in `config.js`. The sizing formula is `max(1, ceil(RPS / (capacity × 0.70)))`. Scale-up takes one hour and PaaS adds at most one instance per hour. Monthly estimates use 30 days and 720 hours.

| Option | Rate | Capacity |
| --- | --- | --- |
| Small IaaS VM, 2 vCPU / 4 GB | ₹4/h | 100 req/s |
| Medium IaaS VM, 4 vCPU / 8 GB | ₹8/h | 200 req/s |
| Large IaaS VM, 8 vCPU / 16 GB | ₹16/h | 400 req/s |
| Reserved IaaS | 40% discount, billed for all 720 hours | Same as on demand |
| PaaS app instance | ₹6/h | 150 req/s |
| SaaS subscription | ₹150/user/month | Unlimited |
| On-premise server | ₹240,000 over 36 months plus ₹3,000/month per server | 400 req/s |
| Storage | ₹2/GB-month | |
| Outbound transfer | ₹5/GB | |

The cost table prices ideal hourly provisioning. The simulator exposes the separate cost and service impact of delayed provisioning. An SLA breach means actual demand exceeds raw serving capacity. Fixed waste uses target instance-hour demand as its baseline. The day starts at the midnight demand, and lowering capacity takes effect immediately. The same daily shape repeats for the monthly estimate. All comparisons apply the fictional storage and transfer rates consistently. The cash break-even chart uses the hardware purchase up front and the cheapest modeled cloud alternative as the comparison. Price estimates cover every model so users can review costs together with each option’s feasibility.

## Technical architecture

![CloudWise architecture](docs/architecture.png)

| Layer | Provider | Service model |
| --- | --- | --- |
| Frontend | Netlify | PaaS static hosting manages publishing and delivery of HTML, CSS, and JavaScript. |
| Backend | Render | PaaS runs the Node.js API and manages the application runtime. |
| Database | MongoDB Atlas | Managed database PaaS stores scenario inputs in one collection and operates the database infrastructure. |
| Object storage | None required | Scenarios are small JSON documents stored in MongoDB. |
| Source control | GitHub | SaaS hosts the public repository and commit history. |

The browser requests pages from Netlify. Netlify rewrites API requests to Render. The backend runs pure calculations for estimates and uses the MongoDB driver only to save and retrieve scenarios. The same application can serve the frontend from Render for local testing and for a Render-only deployment if the organizer approves it.

## Proof of zero cost

Use Netlify Free, Render Free, MongoDB Atlas M0, and a free public GitHub repository. An unlisted video can be hosted on YouTube or Drive under the event rules.

Submission confirmation — [After verifying your account choices, confirm here that no card was entered and no paid plan was started.]

## Scaling to 800 users

Netlify serves static assets independently of the API. The first bottleneck is expected to be the free Render instance during a cold start or a burst of requests. Most estimates do bounded computation on 24 values and do zero database I/O. A simultaneous burst of scenario saves or views could instead queue on the MongoDB connection pool or hit Atlas free-tier limits. These are capacity estimates to validate with a load test. Stateless estimates could run in serverless functions or behind several instances. Shared MongoDB persistence lets all instances serve saved links. An expanded deployment would cap per-instance pools to protect the database and monitor response latency, errors, and database saturation.

## Setup and API

1. Use Node.js 22 LTS and run `npm ci`.
2. Copy `.env.example` to `.env`. Set `MONGODB_URI` to a local or Atlas connection string, `ROLL_NO` to your roll number, and optionally `MONGODB_DB` (defaults to `cloudwise`) and `PORT` (defaults to `3000`). A local run without MongoDB supports estimates and the rules page.
3. Run `npm test` and `npm start`. Open http://localhost:3000.
4. Push the project from your own GitHub account within the event window. Create the Render Free web service from `render.yaml`. Set `MONGODB_URI` and `ROLL_NO` in its environment. Allow the Render outbound addresses in Atlas and grant the database user access to the CloudWise database.
5. Connect the same repo to Netlify. Set `RENDER_API_URL` to the HTTPS Render service origin and deploy. `npm run build` copies the static site and generates its API and navigation rewrites. Render supplies `RENDER_GIT_COMMIT` automatically for the health response.
6. Verify the frontend and backend URLs, check that the reported commit is in the public repo, and save a scenario. Open its link after a service restart and compare it with a second saved scenario.

| Method | Path | Behavior |
| --- | --- | --- |
| GET | `/health` | Returns `roll_no`, `problem`, and `commit`. |
| GET | `/api/rules` | Returns decision rules and the rate-card configuration. |
| POST | `/api/estimate` | Validates a workload and returns recommendation, monthly line items, simulation rows and bonus results. |
| POST | `/api/scenarios` | Accepts a workload plus optional `name`. Saves it and returns `id`, `name`, and `url` with status 201. |
| GET | `/api/scenarios/:id` | Returns a saved scenario and its current estimate. Returns 404 for an unknown ID. |

Example JSON payload for estimating or saving a scenario.

```json
{
  "name": "College ERP",
  "users": 120,
  "traffic": [5,5,5,5,5,10,25,70,130,180,210,210,160,185,200,180,130,95,55,35,25,15,10,5],
  "storage": 40,
  "transfer": 80,
  "osControl": false,
  "campusData": true
}
```

Malformed inputs return 400 and unavailable storage returns 503. Saved scenarios are intentionally viewable by anyone with the link. Evaluators can use the app without a test login.

## Important links

- Live demo — [Netlify URL]
- Backend health — [Render URL]/health
- Public repository — [GitHub URL]
- Demo video — [unlisted YouTube or shared Drive URL]

## Declaration

AI disclosure — OpenAI Codex assisted with implementing CloudWise, preparing tests, and drafting documentation. The student should complete the individual-work and event-window declaration based on their own contribution and verification.