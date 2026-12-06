# "Waking up" page (cold start on Render)

## Why it exists

`render.yaml` sets `plan: free` for the `zerlay` web service. On Render's free plan a web service is put to sleep after about 15 minutes without traffic. The next visit waits while the service starts again (often 30–60 seconds; this repository has not measured it). During that time Render, not ZERLAY, decides what the visitor sees.

The plan in `render.yaml` is only what the blueprint asked for. The plan that actually runs is the one shown in the Render dashboard (service → Settings → Instance type). Check it there.

## What the page can and cannot do

- A sleeping service cannot serve anything, so this page **cannot** live on the same Render web service. It has to be hosted somewhere that does not sleep, for example a Render **Static Site**, GitHub Pages or Cloudflare Pages.
- Links you share (social media, QR codes, emails) can point to the wake page instead of the app: `https://<static-host>/?to=/demo/tour&lang=ru`.
- The page pings `https://zerlay.onrender.com/api/health` every 3 seconds (`fetch` with `mode: "no-cors"`, 20-second timeout). Any HTTP response, even an error status, means the server is up, and the page then redirects to `to`.
- `to` must be a relative path inside the app (`/`, `/demo/tour`, `/ru`). Anything else falls back to `/`, so the page cannot be used as an open redirect.
- Language: `?lang=az|ru|en`, otherwise the browser language, otherwise English.
- After 90 seconds it says the start is taking longer than usual and keeps the direct link visible.
- It makes no other requests and sets no cookies.

Known limitation: while the service is starting, Render may answer some requests itself (its own loading page). In that case the redirect happens early and the visitor sees Render's page for the rest of the start. This has not been tested against a real cold start.

## Hosting it (needs the owner's decision; nothing here is deployed)

Option A, Render Static Site (free, does not sleep). This adds a service to the blueprint, so it is a production change. Add it only after explicit approval:

```yaml
  - type: web
    name: zerlay-wake
    runtime: static
    buildCommand: "true"
    staticPublishPath: wake
```

Option B, GitHub Pages or Cloudflare Pages: publish the `wake/` folder as it is.

## Paid plan

A paid Render instance does not sleep, so this page would not be needed. Choosing and paying for a plan is a contract with Render: it must be done by a parent or guardian, or by an adult registered as the business representative, from their own Render account and payment method.
