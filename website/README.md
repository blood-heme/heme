# HEME website

The build context is this directory. Node generates HTML from the home page and seven guides in `docs/`. Nginx serves the output as an unprivileged user on port 8080. The static site has no external runtime dependencies or secrets.

## Preview from the repository root

```sh
bash website/prepare.sh
docker build -t heme-site:alpha website
docker run --rm -d -p 127.0.0.1:18736:8080 heme-site:alpha
node website/test.mjs
```

Visit http://127.0.0.1:18736/. Check the demo using a WebGPU and JSPI capable browser. For static output without Docker run `node website/generate.mjs` and serve `website/dist/` from the root of a host.

## Refresh the demos

Run `bash website/prepare.sh` from the repository root before a local build or deployment. It builds and tests Stillwater, Ion Wake and Night Ferry and copies the generated modules to `website/public/`. Git ignores those exports. The homepage and /demo/stillwater/ share the Stillwater export. Browsers without WebGPU or JSPI see the stillwater.jpg preview.

Ion Wake uses one export for both renderers. Open /demo/?renderer=cpu to force software rendering. Keep the gameplay clip, poster and editor screenshot in `public/` in sync with the featured release. Review the exported game before publishing. It includes its playable content.

## Production

[heme.jameslandrum.com](https://heme.jameslandrum.com/) runs as the Fly app
`heme-jameslandrum` in the personal organization. Fly starts one small machine
on demand in IAD and stops it when idle. Cloudflare serves a DNS-only CNAME for
`heme` pointing to `pzgkxj6.heme-jameslandrum.fly.dev`. Fly terminates TLS.
Keep that target tied to this app and check `fly certs setup heme.jameslandrum.com`
if the app is ever recreated.

Run these commands from this directory to deploy an update and check it.

```sh
fly config validate
fly deploy --ha=false
fly status
fly certs check heme.jameslandrum.com
node test.mjs https://heme.jameslandrum.com/
```

A Git push alone does not deploy this service.
